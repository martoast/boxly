// DB post-processing port of rapidocr/ch_ppocr_det/utils.py (DBPostProcess) + TextDetector.sorted_boxes.
// Contours are approximated by 8-connected components (outer boundary only; RETR_LIST holes are not
// emitted — they almost never survive box_thresh on text maps).

export type Pt = [number, number];
export type Quad = [Pt, Pt, Pt, Pt];

/** numpy-style round half to even. */
export function roundHalfEven(v: number): number {
  const r = Math.round(v);
  return Math.abs(v % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

export function convexHull(pts: Pt[]): Pt[] {
  if (pts.length <= 2) return pts.slice();
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const lower: Pt[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}

/** cv2.minAreaRect + boxPoints: returns 4 corners and the short side. */
export function minAreaRect(points: Pt[]): { corners: Pt[]; w: number; h: number } {
  const hull = convexHull(points);
  if (hull.length === 0) return { corners: [[0, 0], [0, 0], [0, 0], [0, 0]], w: 0, h: 0 };
  if (hull.length === 1) { const q = hull[0]; return { corners: [q, q, q, q], w: 0, h: 0 }; }
  let best: { area: number; corners: Pt[]; w: number; h: number } | null = null;
  const n = hull.length;
  for (let i = 0; i < n; i++) {
    const a = hull[i], b = hull[(i + 1) % n];
    let ex = b[0] - a[0], ey = b[1] - a[1];
    const len = Math.hypot(ex, ey);
    if (len === 0) continue;
    ex /= len; ey /= len;
    const nx = -ey, ny = ex;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const q of hull) {
      const u = q[0] * ex + q[1] * ey, v = q[0] * nx + q[1] * ny;
      if (u < minU) minU = u; if (u > maxU) maxU = u;
      if (v < minV) minV = v; if (v > maxV) maxV = v;
    }
    const w = maxU - minU, h = maxV - minV, area = w * h;
    if (!best || area < best.area - 1e-9) {
      const c = (u: number, v: number): Pt => [u * ex + v * nx, u * ey + v * ny];
      best = { area, w, h, corners: [c(minU, minV), c(maxU, minV), c(maxU, maxV), c(minU, maxV)] };
    }
  }
  return best ?? { corners: [hull[0], hull[0], hull[0], hull[0]], w: 0, h: 0 };
}

/** DBPostProcess.get_mini_boxes ordering. */
export function getMiniBoxes(points: Pt[]): { box: Quad; sside: number } {
  const r = minAreaRect(points);
  const p = r.corners.slice().sort((a, b) => a[0] - b[0]);
  let i1: number, i2: number, i3: number, i4: number;
  if (p[1][1] > p[0][1]) { i1 = 0; i4 = 1; } else { i1 = 1; i4 = 0; }
  if (p[3][1] > p[2][1]) { i2 = 2; i3 = 3; } else { i2 = 3; i3 = 2; }
  return { box: [p[i1], p[i2], p[i3], p[i4]], sside: Math.min(r.w, r.h) };
}

function polyArea(q: Pt[]): number {
  let a = 0;
  for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}
function polyLen(q: Pt[]): number {
  let l = 0;
  for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; l += Math.hypot(x2 - x1, y2 - y1); }
  return l;
}

/** Shapely distance + pyclipper (Clipper 6) JT_ROUND offset of the int-truncated path:
 *  per vertex the two edge-normal points plus Clipper's arc steps (ArcTolerance 0.25), Clipper rounding. */
const clipRound = (v: number) => (v < 0 ? Math.trunc(v - 0.5) : Math.trunc(v + 0.5));
export function unclip(box: Quad, ratio: number): Pt[] {
  const delta = (polyArea(box) * ratio) / (polyLen(box) || 1);
  let src = box.map(([x, y]) => [Math.trunc(x), Math.trunc(y)] as Pt);
  src = src.filter((p, i) => i === 0 || p[0] !== src[i - 1][0] || p[1] !== src[i - 1][1]);
  if (src.length > 1 && src[0][0] === src[src.length - 1][0] && src[0][1] === src[src.length - 1][1]) src.pop();
  // Clipper::Area (Y-down shoelace as Clipper computes it); outer paths must have Area >= 0
  let a = 0;
  for (let i = 0, j = src.length - 1; i < src.length; j = i++) a += (src[j][0] + src[i][0]) * (src[j][1] - src[i][1]);
  if (-a * 0.5 < 0) src.reverse();
  const len = src.length;
  if (len === 0) return [];
  const TWO_PI = Math.PI * 2;
  const ad = Math.abs(delta);
  const y = ad * 0.25 < 0.25 ? ad * 0.25 : 0.25;
  let steps = Math.PI / Math.acos(1 - y / ad);
  if (steps > ad * Math.PI) steps = ad * Math.PI;
  const sin = Math.sin(TWO_PI / steps), cos = Math.cos(TWO_PI / steps), stepsPerRad = steps / TWO_PI;
  const normals: Pt[] = src.map((p, i) => {
    const q = src[(i + 1) % len]; const dx = q[0] - p[0], dy = q[1] - p[1];
    if (dx === 0 && dy === 0) return [0, 0];
    const f = 1 / Math.sqrt(dx * dx + dy * dy); return [dy * f, -dx * f];
  });
  const out: Pt[] = [];
  const push = (x: number, yy: number) => out.push([clipRound(x), clipRound(yy)]);
  let k = len - 1;
  for (let j = 0; j < len; j++) {
    const nk = normals[k], nj = normals[j], p = src[j];
    let sinA = nk[0] * nj[1] - nj[0] * nk[1];
    if (Math.abs(sinA * delta) < 1.0) {
      const cosA = nk[0] * nj[0] + nj[1] * nk[1];
      if (cosA > 0) { push(p[0] + nk[0] * delta, p[1] + nk[1] * delta); k = j; continue; }
    } else if (sinA > 1.0) sinA = 1.0; else if (sinA < -1.0) sinA = -1.0;
    if (sinA * delta < 0) {
      push(p[0] + nk[0] * delta, p[1] + nk[1] * delta); out.push([p[0], p[1]]); push(p[0] + nj[0] * delta, p[1] + nj[1] * delta);
    } else {
      const ang = Math.atan2(sinA, nk[0] * nj[0] + nk[1] * nj[1]);
      const st = Math.max(clipRound(stepsPerRad * Math.abs(ang)), 1);
      let X = nk[0], Y = nk[1];
      for (let i = 0; i < st; i++) {
        push(p[0] + X * delta, p[1] + Y * delta);
        const X2 = X; X = X * cos - sin * Y; Y = X2 * sin + Y * cos;
      }
      push(p[0] + nj[0] * delta, p[1] + nj[1] * delta);
    }
    k = j;
  }
  return out;
}

/** box_score_fast: mean of pred inside the (int-cast) polygon over its bbox. */
export function boxScoreFast(pred: Float32Array, W: number, H: number, box: Quad): number {
  const xs = box.map((p) => p[0]), ys = box.map((p) => p[1]);
  const cl = (v: number, hi: number) => Math.min(Math.max(v, 0), hi);
  const xmin = cl(Math.floor(Math.min(...xs)), W - 1), xmax = cl(Math.ceil(Math.max(...xs)), W - 1);
  const ymin = cl(Math.floor(Math.min(...ys)), H - 1), ymax = cl(Math.ceil(Math.max(...ys)), H - 1);
  const q = box.map(([x, y]) => [Math.trunc(x - xmin), Math.trunc(y - ymin)] as Pt);
  // orientation-independent inside test, edges included (fillPoly draws the outline too)
  const area2 = q.reduce((a, p, i) => { const n = q[(i + 1) % 4]; return a + p[0] * n[1] - n[0] * p[1]; }, 0);
  const sgn = area2 >= 0 ? 1 : -1;
  let sum = 0, cnt = 0;
  for (let y = 0; y <= ymax - ymin; y++) {
    for (let x = 0; x <= xmax - xmin; x++) {
      let inside = true;
      for (let i = 0; i < 4 && inside; i++) {
        const a = q[i], b = q[(i + 1) % 4];
        const ex = b[0] - a[0], ey = b[1] - a[1];
        const len = Math.hypot(ex, ey) || 1;
        const c = (sgn * (ex * (y - a[1]) - ey * (x - a[0]))) / len;
        if (c < -0.5) inside = false;
      }
      if (inside) { sum += pred[(y + ymin) * W + (x + xmin)]; cnt++; }
    }
  }
  return cnt ? sum / cnt : 0;
}

export interface DBParams { thresh: number; boxThresh: number; maxCandidates: number; unclipRatio: number; }
export const DB_DEFAULTS: DBParams = { thresh: 0.3, boxThresh: 0.5, maxCandidates: 1000, unclipRatio: 1.6 };

/** pred: probability map HxW. Returns quads in dest (source image) coords + scores. */
export function dbPostprocess(pred: Float32Array, W: number, H: number, destW: number, destH: number, prm = DB_DEFAULTS): { boxes: Quad[]; scores: number[] } {
  // threshold + 2x2 dilation (anchor centre: offsets -1..0)
  const seg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) seg[i] = pred[i] > prm.thresh ? 1 : 0;
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    mask[i] = seg[i] | (x > 0 ? seg[i - 1] : 0) | (y > 0 ? seg[i - W] : 0) | (x > 0 && y > 0 ? seg[i - W - 1] : 0);
  }
  // 8-connected components; keep per-row extremes (enough for the convex hull)
  const label = new Int32Array(W * H);
  const comps: Pt[][] = [];
  const stack: number[] = [];
  for (let start = 0; start < W * H; start++) {
    if (!mask[start] || label[start]) continue;
    const id = comps.length + 1;
    const rowMin = new Map<number, number>(), rowMax = new Map<number, number>();
    label[start] = id; stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W, y = (i - x) / W;
      const mn = rowMin.get(y); if (mn === undefined || x < mn) rowMin.set(y, x);
      const mx = rowMax.get(y); if (mx === undefined || x > mx) rowMax.set(y, x);
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= W) continue;
          const j = yy * W + xx;
          if (mask[j] && !label[j]) { label[j] = id; stack.push(j); }
        }
      }
    }
    const pts: Pt[] = [];
    for (const [y, x0] of rowMin) { pts.push([x0, y]); const x1 = rowMax.get(y)!; if (x1 !== x0) pts.push([x1, y]); }
    comps.push(pts);
  }
  const boxes: Quad[] = [], scores: number[] = [];
  const n = Math.min(comps.length, prm.maxCandidates);
  for (let c = 0; c < n; c++) {
    const { box: pts, sside } = getMiniBoxes(comps[c]);
    if (sside < 3) continue;
    const score = boxScoreFast(pred, W, H, pts);
    if (prm.boxThresh > score) continue;
    const { box, sside: s2 } = getMiniBoxes(unclip(pts, prm.unclipRatio));
    if (s2 < 3 + 2) continue;
    const q = box.map(([x, y]) => [
      Math.min(Math.max(roundHalfEven((x / W) * destW), 0), destW),
      Math.min(Math.max(roundHalfEven((y / H) * destH), 0), destH),
    ] as Pt) as Quad;
    boxes.push(q); scores.push(score);
  }
  // filter_det_res
  const fb: Quad[] = [], fs: number[] = [];
  for (let i = 0; i < boxes.length; i++) {
    const b = orderPointsClockwise(boxes[i]).map(([x, y]) => [
      Math.trunc(Math.min(Math.max(x, 0), destW - 1)), Math.trunc(Math.min(Math.max(y, 0), destH - 1)),
    ] as Pt) as Quad;
    const rw = Math.trunc(Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]));
    const rh = Math.trunc(Math.hypot(b[0][0] - b[3][0], b[0][1] - b[3][1]));
    if (rw <= 3 || rh <= 3) continue;
    fb.push(b); fs.push(scores[i]);
  }
  return { boxes: fb, scores: fs };
}

export function orderPointsClockwise(pts: Quad): Quad {
  const xs = pts.slice().sort((a, b) => a[0] - b[0]);
  const left = xs.slice(0, 2).sort((a, b) => a[1] - b[1]);
  const right = xs.slice(2).sort((a, b) => a[1] - b[1]);
  return [left[0], right[0], right[1], left[1]];
}

/** TextDetector.sorted_boxes: stable by y, line ids at dy >= 10, then (line, x). */
export function sortedBoxes(boxes: Quad[]): number[] {
  const idx = boxes.map((_, i) => i).sort((a, b) => boxes[a][0][1] - boxes[b][0][1]);
  const line = new Map<number, number>();
  let cur = 0;
  for (let k = 0; k < idx.length; k++) {
    if (k > 0 && boxes[idx[k]][0][1] - boxes[idx[k - 1]][0][1] >= 10) cur++;
    line.set(idx[k], cur);
  }
  return idx
    .map((i, pos) => ({ i, pos }))
    .sort((a, b) => line.get(a.i)! - line.get(b.i)! || boxes[a.i][0][0] - boxes[b.i][0][0] || a.pos - b.pos)
    .map((o) => o.i);
}
