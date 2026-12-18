// Backend-agnostic read: same semantics as boxly-reader/reader_core.read_label(), with lazy rotations.

import { boxlyLine, type Candidate, cleanLabelName, extractTieredCandidates, makeOcrLine } from "./candidates.js";
import { type Img, resizeBilinear, rot90 } from "./image.js";
import { type OcrModels, type OcrTimings, runOcr } from "./ocr.js";
import { findPrinted } from "./printed.js";

export interface ParsedBarcodes {
  tracking?: string | null;
  carrier?: string | null;
  /** recipient names carried by 2D codes (FedEx/OnTrac MH10, LaserShip '|'), from labelTracking.ts */
  name2d?: string[];
  /** the phone's raw barcode decodes (for printed_matches_barcode and the DHL waybill rule) */
  raw?: string[];
}

export interface NameLine { text: string; score: number; source: string; }
export interface PassResult { rotation: number; name: string | null; name_lines: NameLine[]; }
export interface ReadResult {
  name: string | null;
  /** pass 0's lines, top 8 (back-compat) */
  name_lines: NameLine[];
  /** every pass read, in order (0, 90, 270, 180): ALL candidates, tier12 then full_label, no cap */
  passes: PassResult[];
  /** rotation of the last pass read */
  rotation: number;
  tracking: string | null;
  carrier: string | null;
  tracking_source: "barcode" | null;
  model: string;
  ms: { det: number; cls: number; rec: number; total: number };
  passes_run: number;
  /** name candidates the FIRST rotation read found (how often reading on would change the name: label_scans.timing.first_priority) */
  first_priority: number;
  /** printed tracking from OCR text (check-digit valid, or carrier named on the label); apply only when
   *  the barcodes gave no tracking. null when OCR didn't run (2D fast path). */
  printed_tracking: string | null;
  printed_carrier: string | null;
  printed_why: string | null;
  /** a raw barcode an OCR'd number matches within 1 edit: use that exact decode */
  printed_matches_barcode: string | null;
}

export interface ReadOpts {
  /** max long side before det (iPhone memory); default 1600, same as the photos the eval used */
  maxSide?: number;
  /** run rotated passes at all (default true) */
  rotations?: boolean;
  /** when to stop rotating: 'boxly' (default) = after the first pass with a BOXLY/FGM line;
   *  'anchor' = after the first pass with a TO-anchor/prefix candidate; 'all' = read all 4 */
  stopRule?: "boxly" | "anchor" | "all";
  /** det long-side limit (default 1280, what the gold eval used; 960 is faster) */
  detLimitSide?: number;
  /** run OCR even when a 2D barcode already gives the name (default false: 2D fast path) */
  forceOcr?: boolean;
  /** how the label lies in the photo, from its barcode: quarter turns CLOCKWISE (0..3). That rotation is undone first, and
   *  when its read already has a BOXLY line or a name candidate the other rotations are skipped (2026-12-14: a label read
   *  up to 4 times took 4.5-6.5 s on the phone). Undefined / null: the B2 order, as before. */
  firstTurn?: number | null;
}

/** B2 order: 0, 90 CCW, 90 CW, 180 (np.rot90 k = 0, 1, 3, 2). */
export const ROTATIONS: [number, number][] = [[0, 0], [90, 1], [270, 3], [180, 2]];

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export async function readLabelCore(models: OcrModels, src: Img, parsed: ParsedBarcodes, model: string, opts: ReadOpts = {}): Promise<ReadResult> {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const maxSide = opts.maxSide ?? 1600;
  let img = src;
  if (Math.max(img.w, img.h) > maxSide) {
    const r = maxSide / Math.max(img.w, img.h);
    img = resizeBilinear(img, Math.max(1, Math.round(img.w * r)), Math.max(1, Math.round(img.h * r)));
  }
  const twoD: Candidate[] = (parsed.name2d ?? []).map((n) => ({ text: cleanLabelName(n), source: "barcode_2d", score: 1.0 }));
  const t: OcrTimings = { det: 0, cls: 0, rec: 0 };
  const tracking0 = parsed.tracking || null;
  const toLines = (cs: Candidate[]): NameLine[] => cs.map((x) => ({ text: x.text, score: r3(x.score), source: x.source }));
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const passes: PassResult[] = [];
  let firstPriority = 0;
  const ocrTexts: string[] = [];
  if (twoD.length && !opts.forceOcr) { // 2D fast path: the barcode names the recipient exactly, skip OCR
    passes.push({ rotation: 0, name: twoD[0].text, name_lines: toLines(twoD) });
  } else {
    const rule = opts.stopRule ?? "boxly";
    // a barcode turned k quarter turns clockwise is undone by np.rot90 k (counter-clockwise): read that rotation first
    const hint = opts.firstTurn == null ? null : ((opts.firstTurn % 4) + 4) % 4;
    const order = hint === null ? ROTATIONS : [...ROTATIONS.filter(([, k]) => k === hint), ...ROTATIONS.filter(([, k]) => k !== hint)];
    for (const [deg, k] of order) {
      if (k !== 0 && opts.rotations === false) break;
      const im = k === 0 ? img : rot90(img, k);
      const boxes = await runOcr(models, im, t, opts.detLimitSide);
      const lines = boxes.map((b) => makeOcrLine(b.text, b.score, b.box));
      for (const l of lines) ocrTexts.push(l.text);
      const [priority, full] = extractTieredCandidates(lines);
      if (!passes.length) firstPriority = priority.length;
      const nl = toLines([...twoD, ...priority, ...full]);
      passes.push({ rotation: deg, name: nl.length ? nl[0].text : null, name_lines: nl });
      if (rule === "boxly" && lines.some((l) => boxlyLine(l.text))) break;
      if (hint !== null && k === hint && opts.rotations !== false && rule !== "all" && priority.length) break; // the barcode's way up named someone
      if (rule === "anchor" && priority.length) break;
    }
  }
  const p0 = passes[0];
  const pr = ocrTexts.length ? findPrinted(ocrTexts, parsed.raw ?? []) : { printed_tracking: null, printed_carrier: null, printed_why: null, printed_matches_barcode: null };
  return {
    name: p0.name,
    name_lines: p0.name_lines.slice(0, 8),
    passes,
    rotation: passes[passes.length - 1].rotation,
    tracking: tracking0,
    carrier: tracking0 ? parsed.carrier || null : null,
    tracking_source: tracking0 ? "barcode" : null,
    model,
    ms: { det: Math.round(t.det), cls: Math.round(t.cls), rec: Math.round(t.rec), total: Math.round(now() - t0) },
    passes_run: twoD.length && !opts.forceOcr ? 0 : passes.length,
    first_priority: firstPriority,
    ...pr,
  };
}
