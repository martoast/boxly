/**
 * Extra barcode passes for a hard label photo (2026-12-08, the local reader's tracking gate: the server eval found 156 trackings
 * with these passes, the phone's single decode 150 of 182 gold labels). Pure pixel functions, so they run the same in the browser
 * and in a Node test:
 *   pass 2: grayscale + CLAHE (clip 2.5, 8×8 tiles) — faded / low-contrast thermal print;
 *   pass 3: that image 1.5× (bicubic) + unsharp (1.5·img − 0.5·gaussian σ1) — a small label in a whole-box shot.
 * Run only when the first decode found no tracking, or only USPS (a UPS SurePost label carries a UPS number too).
 */

export type Pixels = { data: Uint8ClampedArray; width: number; height: number }

export function toGray(p: Pixels): Uint8Array {
  const g = new Uint8Array(p.width * p.height)
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (p.data[i] * 299 + p.data[i + 1] * 587 + p.data[i + 2] * 114) / 1000
  return g
}

export function fromGray(g: Uint8Array, width: number, height: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0, j = 0; j < g.length; i += 4, j++) { data[i] = data[i + 1] = data[i + 2] = g[j]; data[i + 3] = 255 }
  return { data, width, height }
}

/** Contrast-limited adaptive histogram equalization (OpenCV's: per-tile clipped histogram, bilinear between tiles). */
export function clahe(g: Uint8Array, w: number, h: number, clip = 2.5, tiles = 8): Uint8Array {
  const tw = Math.ceil(w / tiles), th = Math.ceil(h / tiles)
  const maps: Uint8Array[] = []
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const hist = new Float64Array(256)
      const x0 = tx * tw, y0 = ty * th, x1 = Math.min(w, x0 + tw), y1 = Math.min(h, y0 + th)
      const area = Math.max(1, (x1 - x0) * (y1 - y0))
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) hist[g[y * w + x]]++
      const limit = Math.max(1, (clip * area) / 256)
      let excess = 0
      for (let i = 0; i < 256; i++) if (hist[i] > limit) { excess += hist[i] - limit; hist[i] = limit }
      const add = excess / 256
      const map = new Uint8Array(256)
      let sum = 0
      for (let i = 0; i < 256; i++) { sum += hist[i] + add; map[i] = Math.min(255, Math.round((sum * 255) / area)) }
      maps.push(map)
    }
  }
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const fy = Math.min(tiles - 1, Math.max(0, (y - th / 2) / th)), y0 = Math.floor(fy), y1 = Math.min(tiles - 1, y0 + 1), dy = fy - y0
    for (let x = 0; x < w; x++) {
      const fx = Math.min(tiles - 1, Math.max(0, (x - tw / 2) / tw)), x0 = Math.floor(fx), x1 = Math.min(tiles - 1, x0 + 1), dx = fx - x0
      const v = g[y * w + x]
      const a = maps[y0 * tiles + x0][v], b = maps[y0 * tiles + x1][v], c = maps[y1 * tiles + x0][v], d = maps[y1 * tiles + x1][v]
      out[y * w + x] = Math.round((a * (1 - dx) + b * dx) * (1 - dy) + (c * (1 - dx) + d * dx) * dy)
    }
  }
  return out
}

/** Bicubic resize of a gray image by `s`. */
export function upscale(g: Uint8Array, w: number, h: number, s: number): { g: Uint8Array; w: number; h: number } {
  const W = Math.round(w * s), H = Math.round(h * s)
  const out = new Uint8Array(W * H)
  const k = (t: number) => { t = Math.abs(t); return t <= 1 ? 1.5 * t ** 3 - 2.5 * t ** 2 + 1 : t < 2 ? -0.5 * t ** 3 + 2.5 * t ** 2 - 4 * t + 2 : 0 }
  for (let Y = 0; Y < H; Y++) {
    const sy = (Y + 0.5) / s - 0.5, iy = Math.floor(sy)
    for (let X = 0; X < W; X++) {
      const sx = (X + 0.5) / s - 0.5, ix = Math.floor(sx)
      let acc = 0, wsum = 0
      for (let m = -1; m <= 2; m++) {
        const yy = Math.min(h - 1, Math.max(0, iy + m)), wy = k(sy - (iy + m))
        for (let n = -1; n <= 2; n++) {
          const xx = Math.min(w - 1, Math.max(0, ix + n)), wgt = wy * k(sx - (ix + n))
          acc += g[yy * w + xx] * wgt; wsum += wgt
        }
      }
      out[Y * W + X] = Math.min(255, Math.max(0, Math.round(acc / wsum)))
    }
  }
  return { g: out, w: W, h: H }
}

/** 1.5·img − 0.5·gaussian(σ = 1): sharpens bar edges a blurry upscale softened. */
export function unsharp(g: Uint8Array, w: number, h: number): Uint8Array {
  const ker = [-3, -2, -1, 0, 1, 2, 3].map((x) => Math.exp(-(x * x) / 2))
  const ks = ker.reduce((a, b) => a + b, 0)
  const tmp = new Float32Array(w * h), blur = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0
    for (let i = -3; i <= 3; i++) a += g[y * w + Math.min(w - 1, Math.max(0, x + i))] * ker[i + 3]
    tmp[y * w + x] = a / ks
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0
    for (let i = -3; i <= 3; i++) a += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * ker[i + 3]
    blur[y * w + x] = a / ks
  }
  const out = new Uint8Array(w * h)
  for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.max(0, Math.round(1.5 * g[i] - 0.5 * blur[i])))
  return out
}

/** The pass-2 and pass-3 images for one photo (pass 3 only when the photo is small enough to upscale: max side ≤ 1800). */
export function hardPasses(p: Pixels): Pixels[] {
  const g = clahe(toGray(p), p.width, p.height)
  const out = [fromGray(g, p.width, p.height)]
  if (Math.max(p.width, p.height) <= 1800) {
    const u = upscale(g, p.width, p.height, 1.5)
    out.push(fromGray(unsharp(u.g, u.w, u.h), u.w, u.h))
  }
  return out
}
