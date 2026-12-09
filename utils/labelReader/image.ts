// Minimal BGR uint8 image ops mirroring the OpenCV calls RapidOCR uses (no OpenCV.js).

export interface Img {
  w: number;
  h: number;
  /** BGR, 3 channels, row-major */
  data: Uint8Array;
}

export function newImg(w: number, h: number): Img {
  return { w, h, data: new Uint8Array(w * h * 3) };
}

/** RGBA (ImageData / canvas) -> BGR, which is what the Python pipeline feeds (cv2.imread). */
export function fromRGBA(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number): Img {
  const out = newImg(w, h);
  const d = out.data;
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    d[i * 3] = rgba[j + 2];
    d[i * 3 + 1] = rgba[j + 1];
    d[i * 3 + 2] = rgba[j];
  }
  return out;
}

const clamp8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** cv2.resize INTER_LINEAR for 8UC3, bit-exact with OpenCV's SIMD fixed-point path
 *  (11-bit coefficients; vertical pass ((b0*(r0>>4))>>16 + (b1*(r1>>4))>>16 + 2) >> 2). */
function linCoefs(ssize: number, dsize: number): [Int32Array, Int32Array] {
  const sx = new Int32Array(dsize), al = new Int32Array(dsize);
  const scale = ssize / dsize;
  for (let d = 0; d < dsize; d++) {
    let fx = Math.fround((d + 0.5) * scale - 0.5);
    let ix = Math.floor(fx);
    fx = Math.fround(fx - ix);
    if (ix < 0) { fx = 0; ix = 0; }
    if (ix >= ssize - 1) { fx = 0; ix = ssize - 1; }
    sx[d] = ix; al[d] = cvRound(fx * 2048);
  }
  return [sx, al];
}
export function cvRound(v: number): number { // lrint: round half to even
  const r = Math.round(v);
  return Math.abs(v % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}
export function resizeBilinear(src: Img, dw: number, dh: number): Img {
  if (dw === src.w && dh === src.h) return { w: src.w, h: src.h, data: src.data.slice() };
  const out = newImg(dw, dh);
  const [xs, ax] = linCoefs(src.w, dw), [ys, ay] = linCoefs(src.h, dh);
  const s = src.data, d = out.data, W = src.w, H = src.h;
  // horizontal pass per needed source row (cached)
  const rowCache = new Map<number, Int32Array>();
  const hrow = (y: number) => {
    let r = rowCache.get(y);
    if (r) return r;
    r = new Int32Array(dw * 3);
    const base = y * W * 3;
    for (let x = 0; x < dw; x++) {
      const p0 = base + xs[x] * 3, p1 = base + Math.min(xs[x] + 1, W - 1) * 3, a1 = ax[x], a0 = 2048 - a1;
      r[x * 3] = s[p0] * a0 + s[p1] * a1;
      r[x * 3 + 1] = s[p0 + 1] * a0 + s[p1 + 1] * a1;
      r[x * 3 + 2] = s[p0 + 2] * a0 + s[p1 + 2] * a1;
    }
    if (rowCache.size > 4) rowCache.delete(rowCache.keys().next().value as number);
    rowCache.set(y, r);
    return r;
  };
  for (let y = 0; y < dh; y++) {
    const r0 = hrow(ys[y]), r1 = hrow(Math.min(ys[y] + 1, H - 1));
    const b1 = ay[y], b0 = 2048 - b1, o = y * dw * 3;
    for (let i = 0; i < dw * 3; i++) {
      const v = (Math.floor((b0 * (r0[i] >> 4)) / 65536) + Math.floor((b1 * (r1[i] >> 4)) / 65536) + 2) >> 2;
      d[o + i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  return out;
}

/** np.rot90(img, k): rotate counter-clockwise k * 90 degrees. */
export function rot90(src: Img, k: number): Img {
  k = ((k % 4) + 4) % 4;
  if (k === 0) return src;
  const { w, h } = src;
  const nw = k === 2 ? w : h, nh = k === 2 ? h : w;
  const out = newImg(nw, nh);
  const s = src.data, d = out.data;
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let sx: number, sy: number;
      if (k === 1) { sx = w - 1 - y; sy = x; }       // new[i][j] = old[j][W-1-i]
      else if (k === 2) { sx = w - 1 - x; sy = h - 1 - y; }
      else { sx = y; sy = h - 1 - x; }               // k=3: new[i][j] = old[H-1-j][i]
      const o = (y * nw + x) * 3, p = (sy * w + sx) * 3;
      d[o] = s[p]; d[o + 1] = s[p + 1]; d[o + 2] = s[p + 2];
    }
  }
  return out;
}

/** Solve the 3x3 homography mapping src[i] -> dst[i] (cv2.getPerspectiveTransform). */
export function perspectiveTransform(src: number[][], dst: number[][]): number[] {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -x * u, -y * u]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -x * v, -y * v]); b.push(v);
  }
  const n = 8;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]]; [b[c], b[piv]] = [b[piv], b[c]];
    const p = A[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / p;
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const m = b.map((v, i) => v / A[i][i]);
  return [...m, 1];
}

// cv2 INTER_CUBIC remap tables: 32 sub-pixel steps, Q15 coefficients with OpenCV's sum correction.
const TAB = 32;
let CUBIC_TAB: Int16Array | null = null;
function cubic1d(x: number): number[] {
  const A = -0.75;
  const c0 = Math.fround(((A * (x + 1) - 5 * A) * (x + 1) + 8 * A) * (x + 1) - 4 * A);
  const c1 = Math.fround(((A + 2) * x - (A + 3)) * x * x + 1);
  const c2 = Math.fround(((A + 2) * (1 - x) - (A + 3)) * (1 - x) * (1 - x) + 1);
  return [c0, c1, c2, Math.fround(1 - c0 - c1 - c2)];
}
function cubicTab(): Int16Array {
  if (CUBIC_TAB) return CUBIC_TAB;
  const t = new Int16Array(TAB * TAB * 16);
  const one = Array.from({ length: TAB }, (_, i) => cubic1d(Math.fround(i / TAB)));
  for (let i = 0; i < TAB; i++) for (let j = 0; j < TAB; j++) {
    const vy = one[i], vx = one[j], base = (i * TAB + j) * 16;
    let isum = 0;
    for (let k1 = 0; k1 < 4; k1++) for (let k2 = 0; k2 < 4; k2++) {
      const v = Math.max(-32768, Math.min(32767, cvRound(Math.fround(vy[k1] * vx[k2]) * 32768))); // saturate_cast<short>
      t[base + k1 * 4 + k2] = v; isum += v;
    }
    if (isum !== 32768) {
      const diff = isum - 32768;
      let mk1 = 1, mk2 = 1, Mk1 = 1, Mk2 = 1;
      for (let k1 = 1; k1 < 3; k1++) for (let k2 = 1; k2 < 3; k2++) {
        const v = t[base + k1 * 4 + k2];
        if (v < t[base + mk1 * 4 + mk2]) { mk1 = k1; mk2 = k2; }
        else if (v > t[base + Mk1 * 4 + Mk2]) { Mk1 = k1; Mk2 = k2; }
      }
      const sat = (v: number) => Math.max(-32768, Math.min(32767, v));
      if (diff < 0) t[base + Mk1 * 4 + Mk2] = sat(t[base + Mk1 * 4 + Mk2] - diff); else t[base + mk1 * 4 + mk2] = sat(t[base + mk1 * 4 + mk2] - diff);
    }
  }
  return (CUBIC_TAB = t);
}

/** 3x3 inverse (LU-equivalent closed form). */
export function invert3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}

/** cv2.warpPerspective(INTER_CUBIC, BORDER_REPLICATE) given the dst->src homography.
 *  Matches OpenCV 5.x (float coordinates + float cubic weights, cvRound): 99.9-100% bit-exact.
 *  (OpenCV 4.x used 1/32 fixed-point tables: set fixedPoint=true for that.) */
export function warpPerspectiveInv(src: Img, M: number[], dw: number, dh: number, fixedPoint = false): Img {
  if (fixedPoint) return warpPerspectiveInvQ(src, M, dw, dh);
  const out = newImg(dw, dh);
  const s = src.data, d = out.data, W = src.w, H = src.h;
  const cx = (v: number) => (v < 0 ? 0 : v >= W ? W - 1 : v);
  const cy = (v: number) => (v < 0 ? 0 : v >= H ? H - 1 : v);
  const wt = new Float32Array(16);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const w = M[6] * x + M[7] * y + M[8];
      const X = (M[0] * x + M[1] * y + M[2]) / w, Y = (M[3] * x + M[4] * y + M[5]) / w;
      const ix = Math.floor(X), iy = Math.floor(Y);
      const vx = cubic1d(X - ix), vy = cubic1d(Y - iy);
      for (let k1 = 0; k1 < 4; k1++) for (let k2 = 0; k2 < 4; k2++) wt[k1 * 4 + k2] = vy[k1] * vx[k2];
      const o = (y * dw + x) * 3;
      for (let c = 0; c < 3; c++) {
        let acc = 0;
        for (let k1 = 0; k1 < 4; k1++) {
          const row = cy(iy - 1 + k1) * W;
          for (let k2 = 0; k2 < 4; k2++) acc += s[(row + cx(ix - 1 + k2)) * 3 + c] * wt[k1 * 4 + k2];
        }
        const v = cvRound(acc);
        d[o + c] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
  return out;
}

function warpPerspectiveInvQ(src: Img, M: number[], dw: number, dh: number): Img {  const out = newImg(dw, dh);
  const s = src.data, d = out.data, W = src.w, H = src.h;
  const tab = cubicTab();
  const cx = (v: number) => (v < 0 ? 0 : v >= W ? W - 1 : v);
  const cy = (v: number) => (v < 0 ? 0 : v >= H ? H - 1 : v);
  for (let y = 0; y < dh; y++) {
    const X0 = M[1] * y + M[2], Y0 = M[4] * y + M[5], W0 = M[7] * y + M[8];
    for (let x = 0; x < dw; x++) {
      let w = W0 + M[6] * x;
      w = w ? TAB / w : 0;
      const X = cvRound(Math.max(-2147483648, Math.min(2147483647, (X0 + M[0] * x) * w)));
      const Y = cvRound(Math.max(-2147483648, Math.min(2147483647, (Y0 + M[3] * x) * w)));
      const ix = (X >> 5) - 1, iy = (Y >> 5) - 1;
      const tb = (((Y & 31) * TAB) + (X & 31)) * 16;
      const o = (y * dw + x) * 3;
      for (let c = 0; c < 3; c++) {
        let acc = 0;
        for (let k1 = 0; k1 < 4; k1++) {
          const row = cy(iy + k1) * W;
          for (let k2 = 0; k2 < 4; k2++) acc += s[(row + cx(ix + k2)) * 3 + c] * tab[tb + k1 * 4 + k2];
        }
        const v = (acc + (1 << 14)) >> 15;
        d[o + c] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
  return out;
}
