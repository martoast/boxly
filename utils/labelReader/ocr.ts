// Port of the RapidOCR 3.10.1 pipeline as configured by Boxly's build_ocr_engine():
// Det ch_PP-OCRv5_det_mobile (limit_type max, 1280, mean/std 0.5) -> DB post-process -> sorted boxes
// -> rotated crops (cubic, replicate) -> Cls ch_ppocr_mobile_v2.0 (48x192, middle crop, 180 if >0.9)
// -> Rec latin_PP-OCRv5_mobile (h48, batches of 6 sorted by aspect, CTC greedy) -> drop empty / score<0.5.

import { dbPostprocess, roundHalfEven, sortedBoxes, type Quad } from "./geom.js";
import { type Img, invert3, newImg, perspectiveTransform, resizeBilinear, rot90, warpPerspectiveInv } from "./image.js";

export interface Tensorish { data: Float32Array; dims: readonly number[]; }
/** Backend-agnostic session (onnxruntime-web or onnxruntime-node behind it). */
export interface RunSession { run(input: Float32Array, dims: number[]): Promise<Tensorish>; }

export interface OcrModels { det: RunSession; cls: RunSession | null; rec: RunSession; chars: string[]; }
export interface OcrBox { box: Quad; text: string; score: number; }
export interface OcrTimings { det: number; cls: number; rec: number; }

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export const OCR_CFG = {
  detLimitSide: 1280,
  maxSide: 2000,
  minSide: 30,
  textScore: 0.5,
  clsThresh: 0.9,
  clsShape: [3, 48, 192] as const,
  recShape: [3, 48, 320] as const,
  batch: 6,
};

function toCHW(img: Img, scale: (v: number) => number, padW?: number): Float32Array {
  const W = padW ?? img.w, HW = img.h * W;
  const out = new Float32Array(3 * HW); // zero padding (== grey after normalisation, as numpy zeros)
  const d = img.data;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const p = (y * img.w + x) * 3, o = y * W + x;
    out[o] = scale(d[p]); out[HW + o] = scale(d[p + 1]); out[2 * HW + o] = scale(d[p + 2]);
  }
  return out;
}
const norm = (v: number) => (v / 255 - 0.5) / 0.5;

function cropRect(img: Img, box: Quad): Img {
  const n = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const w = Math.trunc(Math.max(n(box[0], box[1]), n(box[2], box[3])));
  const h = Math.trunc(Math.max(n(box[0], box[3]), n(box[1], box[2])));
  if (w <= 0 || h <= 0) return newImg(1, 1);
  const dst = [[0, 0], [w, 0], [w, h], [0, h]];
  const Minv = invert3(perspectiveTransform(box as unknown as number[][], dst)); // cv2: getPerspectiveTransform(src->dst), then invert
  let c = warpPerspectiveInv(img, Minv, w, h);
  if (c.h / c.w >= 1.5) c = rot90(c, 1);
  return c;
}

function stableArgsort(v: number[]): number[] {
  return v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((p) => p[1]);
}

async function detect(m: OcrModels, img: Img, limitSide?: number): Promise<Quad[]> {
  const { w, h } = img;
  const L = limitSide ?? OCR_CFG.detLimitSide;
  const ratio = Math.max(w, h) > L ? L / (h > w ? h : w) : 1;
  const rh = roundHalfEven(Math.trunc(h * ratio) / 32) * 32, rw = roundHalfEven(Math.trunc(w * ratio) / 32) * 32;
  if (rw <= 0 || rh <= 0) return [];
  const inp = toCHW(resizeBilinear(img, rw, rh), norm);
  const out = await m.det.run(inp, [1, 3, rh, rw]);
  const H = out.dims[2], W = out.dims[3];
  const { boxes } = dbPostprocess(out.data.subarray(0, H * W), W, H, w, h);
  return sortedBoxes(boxes).map((i) => boxes[i]);
}

async function classify(m: OcrModels, crops: Img[]): Promise<Img[]> {
  if (!m.cls) return crops;
  const [, ch, cw] = OCR_CFG.clsShape;
  const order = stableArgsort(crops.map((c) => c.w / c.h));
  const res = crops.slice();
  for (let b = 0; b < order.length; b += OCR_CFG.batch) {
    const ids = order.slice(b, b + OCR_CFG.batch);
    const buf = new Float32Array(ids.length * 3 * ch * cw);
    ids.forEach((id, k) => {
      let img = crops[id];
      const keepW = Math.ceil((img.h * cw) / ch);
      if (img.w > keepW) { // middle crop of long lines (v2.0 classifier)
        const left = Math.floor((img.w - keepW) / 2);
        const c = newImg(keepW, img.h);
        for (let y = 0; y < img.h; y++) c.data.set(img.data.subarray((y * img.w + left) * 3, (y * img.w + left + keepW) * 3), y * keepW * 3);
        img = c;
      }
      const r = img.w / img.h;
      const rw = Math.ceil(ch * r) > cw ? cw : Math.ceil(ch * r);
      buf.set(toCHW(resizeBilinear(img, Math.max(1, rw), ch), norm, cw), k * 3 * ch * cw);
    });
    const out = await m.cls.run(buf, [ids.length, 3, ch, cw]);
    ids.forEach((id, k) => {
      const p0 = out.data[k * 2], p1 = out.data[k * 2 + 1];
      if (p1 > p0 && p1 > OCR_CFG.clsThresh) res[id] = rot90(crops[id], 2);
    });
  }
  return res;
}

async function recognize(m: OcrModels, crops: Img[]): Promise<{ text: string; score: number }[]> {
  const [, H, W0] = OCR_CFG.recShape;
  const ratios = crops.map((c) => c.w / c.h);
  const order = stableArgsort(ratios);
  const res: { text: string; score: number }[] = crops.map(() => ({ text: "", score: 0 }));
  for (let b = 0; b < order.length; b += OCR_CFG.batch) {
    const ids = order.slice(b, b + OCR_CFG.batch);
    let maxR = W0 / H;
    for (const id of ids) maxR = Math.max(maxR, ratios[id]);
    const imgW = Math.trunc(H * maxR);
    const buf = new Float32Array(ids.length * 3 * H * imgW);
    ids.forEach((id, k) => {
      const rw = Math.ceil(H * ratios[id]) > imgW ? imgW : Math.ceil(H * ratios[id]);
      buf.set(toCHW(resizeBilinear(crops[id], Math.max(1, rw), H), norm, imgW), k * 3 * H * imgW);
    });
    const out = await m.rec.run(buf, [ids.length, 3, H, imgW]);
    const [, T, C] = out.dims;
    ids.forEach((id, k) => {
      let prev = -1, text = "", sum = 0, cnt = 0;
      for (let t = 0; t < T; t++) {
        const base = (k * T + t) * C;
        let bi = 0, bv = -Infinity;
        for (let c = 0; c < C; c++) { const v = out.data[base + c]; if (v > bv) { bv = v; bi = c; } }
        if (bi !== prev && bi !== 0) { text += m.chars[bi] ?? ""; sum += Math.round(bv * 1e5) / 1e5; cnt++; }
        prev = bi;
      }
      res[id] = { text, score: cnt ? Math.round((sum / cnt) * 1e5) / 1e5 : 0 };
    });
  }
  return res;
}

/** RapidOCR __call__ on a BGR image. */
export async function runOcr(m: OcrModels, src: Img, t?: OcrTimings, detLimitSide?: number): Promise<OcrBox[]> {
  let img = src, rH = 1, rW = 1;
  if (Math.max(img.w, img.h) > OCR_CFG.maxSide) { // resize_image_within_bounds (photos are <= 1600 so normally a no-op)
    const r = OCR_CFG.maxSide / Math.max(img.w, img.h);
    const nh = roundHalfEven(Math.trunc(img.h * r) / 32) * 32, nw = roundHalfEven(Math.trunc(img.w * r) / 32) * 32;
    img = resizeBilinear(img, nw, nh); rH = src.h / nh; rW = src.w / nw;
  }
  let t0 = now();
  const boxes = await detect(m, img, detLimitSide);
  if (t) t.det += now() - t0;
  if (!boxes.length) return [];
  t0 = now();
  const crops = boxes.map((b) => cropRect(img, b));
  const clsCrops = await classify(m, crops);
  if (t) t.cls += now() - t0;
  t0 = now();
  const rec = await recognize(m, clsCrops);
  if (t) t.rec += now() - t0;
  const out: OcrBox[] = [];
  boxes.forEach((b, i) => {
    const { text, score } = rec[i];
    if (!text.trim() || score < OCR_CFG.textScore) return;
    const box = b.map(([x, y]) => [Math.min(Math.max(x * rW, 0), src.w), Math.min(Math.max(y * rH, 0), src.h)]) as unknown as Quad;
    out.push({ box, text, score });
  });
  return out;
}

/** CTC dictionary: blank + dict lines + space (CTCLabelDecode.get_character). */
export function charsFromDict(dictText: string): string[] {
  const lines = dictText.replace(/\r\n/g, "\n").split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  return ["blank", ...lines, " "];
}

/** Diagnostics: run cls+rec on given boxes (skips det). */
export async function recognizeBoxes(m: OcrModels, img: Img, boxes: Quad[]): Promise<{ text: string; score: number }[]> {
  const crops = boxes.map((b) => cropRect(img, b));
  return recognize(m, await classify(m, crops));
}
/** Diagnostics: det only. */
export async function detectOnly(m: OcrModels, img: Img): Promise<Quad[]> { return detect(m, img); }
