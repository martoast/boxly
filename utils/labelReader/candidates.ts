// 1:1 port of the candidate extraction used by boxly-reader/reader_core.read_label():
// ocr_b2._make_ocr_line, _is_warehouse_anchor, _is_non_name, _starts_with_boxly_or_fgm,
// _from_block_indices, extract_tiered_candidates; matcher.strip_accents, osa_distance,
// is_fuzzy_boxly_prefix, clean_label_name.

import type { Quad } from "./geom.js";

export interface OcrLine {
  text: string; score: number; poly: Quad;
  cx: number; cy: number; height: number; width: number;
  ux: [number, number]; uy: [number, number];
}
export interface Candidate { text: string; source: string; score: number; }

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1];

export function stripAccents(s: string): string {
  return s.normalize("NFKD").replace(/\p{M}/gu, "");
}

export function osaDistance(a: string, b: string): number {
  const A = [...a], B = [...b], la = A.length, lb = B.length;
  if (a === b) return 0;
  if (!la) return lb;
  if (!lb) return la;
  const d: number[][] = Array.from({ length: la + 1 }, (_, i) => Array.from({ length: lb + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= la; i++) for (let j = 1; j <= lb; j++) {
    const cost = A[i - 1] === B[j - 1] ? 0 : 1;
    let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    if (i > 1 && j > 1 && A[i - 1] === B[j - 2] && A[i - 2] === B[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
    d[i][j] = v;
  }
  return d[la][lb];
}

const FUZZY_EXACT = new Set(["boxly", "boky", "body", "boxiy", "boxy", "bexly", "boxl", "boxlv", "buxly", "boxty"]);
const FUZZY_GUARD = new Set(["berta", "beto", "boris", "bryan", "bella", "benja"]);
export function isFuzzyBoxlyPrefix(token: string): boolean {
  const t = stripAccents(token).toLowerCase().replace(/0/g, "o").replace(/1/g, "l");
  if (FUZZY_EXACT.has(t)) return true;
  const n = [...t].length;
  if (t.startsWith("b") && n >= 4 && n <= 6 && osaDistance(t, "boxly") <= 2) return !FUZZY_GUARD.has(t);
  return false;
}

export function cleanLabelName(raw: string): string {
  let s = (raw || "").trim();
  if (!s) return "";
  s = s.replace(/^\s*(?:ship\s*to|deliver\s*to|to|attn|att|consignee|recipient|c\/o)\s*[:.\-]?\s*/i, "");
  s = s.replace(/\b(?:tel|ph|phone)\s*[:.]?\s*[\d\-\s()]{7,}$/i, "");
  const toks = s.trim().split(/[\s/|]+/);
  while (toks.length >= 3) {
    const w = toks[0].replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
    const wl = stripAccents(w).toLowerCase();
    if (["boxly", "fgm", "to", "attn", "att"].includes(wl) || isFuzzyBoxlyPrefix(wl)) toks.shift();
    else break;
  }
  if (toks.length) {
    const m = /^(?:boxly|boky|body|boxiy|fgm)[\-_:/]+(.+)$/i.exec(toks[0]);
    if (m) toks[0] = m[1];
  }
  return toks.filter((t) => t).join(" ").trim();
}

const WAREHOUSE_ANCHOR_PATTERNS = [
  /\b157\s+[vw]irg[ilmn]{1,3}n?[ia]\b/i,
  /\b[vw]irg[ilmn]{1,3}n?[ia]\s+ave\b/i,
  /\b(?:ste|suite|unit|apt|#)\s*835\b/i,
  /\b482\s+w\.?\s+san\s+[ym]sidro\b/i,
  /\bsan\s+[ym]s[il]dr[o0]\b/i,
  /\b92173(?:-\d{4})?\b/,
  /\bsan\s+diego\s*,?\s*ca\s+92173\b/i,
];
const NON_NAME_PATTERNS = [
  /\b(?:157\s+[vw]irg|[vw]irg[ilmn]{1,3}a\s+ave|482\s+w|san\s+[ym]sidro|san\s+diego|92173)\b/i,
  /\b(?:ste|suite|unit|apt)\s*#?\s*\d+\b/i,
  /^\s*(?:us|usa|united\s+states|california|ca)\s*$/i,
  /^\s*(?:ship\s*to|deliver\s*to|to|from|ship\s*from|return\s*to)\s*:?\s*$/i,
  /\b(?:usps|ups\s+ground|ups\s+surepost|fedex|ontrac|lasership|dashlink|priority\s+mail|ground\s+advantage|first[-\s]class|tracking\s*#|trk\s*#|weight|lbs?|oz|ref\s*#|order\s*#|inv\s*#|dept\s*#|po\s*#|billing|postage|paid|meter|express|standard|ground\s+saver|last\s+mile|fulfillment|returns?\s+center|distribution)\b/i,
  /^\s*[\d\s\-().+#/:]{5,}\s*$/,
  // NOT in the port (2026-12-30, the first guided pickup): words printed on the label that were taken for the name. "Home" of "FedEx
  // Home", Amazon's station "SAN3" read as SANS, a loose "DRIVE" of an address. Alone only.
  /^\W*(?:home(?:\s+delivery)?|san[s5]\d?|drive|avenue|street|cycle\s*\d*|signature|residential)\W*$/i,
];

export function isWarehouseAnchor(text: string): boolean {
  const plain = stripAccents(text);
  return WAREHOUSE_ANCHOR_PATTERNS.some((p) => p.test(plain));
}

export function isNonName(text: string): boolean {
  const plain = stripAccents(text).trim();
  if (!plain) return true;
  if (NON_NAME_PATTERNS.some((p) => p.test(plain))) return true;
  let letters = 0, digits = 0;
  for (const ch of plain) { if (/\p{L}/u.test(ch)) letters++; else if (/\p{Nd}/u.test(ch)) digits++; }
  return letters < 4 || digits > letters;
}

export function startsWithBoxlyOrFgm(text: string): boolean {
  const toks = stripAccents(text).trim().split(/[\s:/\-]+/).filter((t) => t);
  if (toks.length < 2) return false;
  const first = toks[0].toLowerCase();
  if (first === "boxly" || first === "fgm" || isFuzzyBoxlyPrefix(first)) return true;
  if (toks.length >= 3 && ["to", "ship", "attn"].includes(first)) {
    const s = toks[1].toLowerCase();
    if (s === "boxly" || s === "fgm" || isFuzzyBoxlyPrefix(toks[1])) return true;
  }
  return false;
}

export function makeOcrLine(text: string, score: number, poly: Quad): OcrLine {
  const [p0, p1, , p3] = poly;
  let vx: [number, number] = [p1[0] - p0[0], p1[1] - p0[1]];
  let vy: [number, number] = [p3[0] - p0[0], p3[1] - p0[1]];
  let w = Math.hypot(vx[0], vx[1]) || 1;
  let h = Math.hypot(vy[0], vy[1]) || 1;
  if (h > 1.3 * w && text.trim().length >= 3) {
    const nvx: [number, number] = vy, nvy: [number, number] = [-vx[0], -vx[1]];
    vx = nvx; vy = nvy; [w, h] = [h, w];
  }
  const ux: [number, number] = [vx[0] / w, vx[1] / w], uy: [number, number] = [vy[0] / h, vy[1] / h];
  const cx = (poly[0][0] + poly[1][0] + poly[2][0] + poly[3][0]) / 4;
  const cy = (poly[0][1] + poly[1][1] + poly[2][1] + poly[3][1]) / 4;
  return { text: text.trim(), score, poly, cx, cy, height: h, width: w, ux, uy };
}

const minAlong = (poly: Quad, u: readonly number[]) => Math.min(...poly.map((p) => dot(p, u)));
const maxAlong = (poly: Quad, u: readonly number[]) => Math.max(...poly.map((p) => dot(p, u)));

export function fromBlockIndices(lines: OcrLine[]): Set<number> {
  const bad = new Set<number>();
  lines.forEach((ln, idx) => {
    const plain = stripAccents(ln.text).trim();
    if (!/^\s*(?:from|ship\s*from|return\s*to)\b/i.test(plain)) return;
    bad.add(idx);
    const { ux, uy } = ln, h = Math.max(ln.height, 14.0);
    const ry = dot([ln.cx, ln.cy], uy), rl = minAlong(ln.poly, ux), rr = maxAlong(ln.poly, ux);
    lines.forEach((cand, j) => {
      if (j === idx || isWarehouseAnchor(cand.text) || startsWithBoxlyOrFgm(cand.text)) return;
      if (Math.abs(dot(cand.ux, ux)) < 0.85) return;
      const dy = dot([cand.cx, cand.cy], uy) - ry;
      const cl = minAlong(cand.poly, ux), cr = maxAlong(cand.poly, ux);
      if (0.2 * h <= dy && dy <= 3.2 * h && cr >= rl - 2 * h && cl <= rr + 6 * h) bad.add(j);
    });
  });
  return bad;
}

/** extract_tiered_candidates -> [priority (to_anchor + prefix_line), full_label]. */
export function extractTieredCandidates(lines: OcrLine[]): [Candidate[], Candidate[]] {
  const priority: Candidate[] = [], fullLabel: Candidate[] = [];
  const seen = new Set<string>();
  const add = (bucket: Candidate[], txt: string, source: string, score: number) => {
    const cleaned = cleanLabelName(txt);
    const key = stripAccents(cleaned).toLowerCase();
    if (!cleaned || seen.has(key) || isNonName(cleaned)) return;
    seen.add(key);
    bucket.push({ text: cleaned, source, score });
  };

  // Tier 2a: warehouse-address TO-block anchor
  const anchors = lines.filter((ln) => isWarehouseAnchor(ln.text));
  if (anchors.length) {
    const street = anchors.filter((a) => /157\s+[vw]irg|[vw]irg[ilmn]{1,3}a|482\s+w/i.test(stripAccents(a.text)));
    const ref = street.length ? street[0] : anchors[0];
    const { ux, uy } = ref;
    const refY = dot([ref.cx, ref.cy], uy), refL = minAlong(ref.poly, ux), refR = maxAlong(ref.poly, ux);
    const h = Math.max(ref.height, 14.0);
    const above: [number, OcrLine][] = [];
    for (const ln of lines) {
      if (ln === ref || isWarehouseAnchor(ln.text)) continue;
      if (Math.abs(dot(ln.ux, ux)) < 0.8) continue;
      const dy = dot([ln.cx, ln.cy], uy) - refY;
      if (!(-7.0 * h <= dy && dy <= -0.2 * h)) continue;
      const l = minAlong(ln.poly, ux), r = maxAlong(ln.poly, ux);
      if (r < refL - 3.0 * h || l > refR + 5.0 * h) continue;
      above.push([dy, ln]);
    }
    above.sort((a, b) => b[0] - a[0]); // python: sort(key=-dy), stable
    const filtered: OcrLine[] = [];
    for (const [, ln] of above) {
      const plain = stripAccents(ln.text);
      if (/^\s*(?:from|ship\s*from|return\s*to)\b/i.test(plain)) break;
      if (!isNonName(ln.text)) filtered.push(ln);
      if (/^\s*(?:ship\s*to|deliver\s*to|to)\s*:?\s*$/i.test(plain)) break;
      if (filtered.length >= 4) break;
    }
    const nameLines = filtered.length ? filtered : above.filter(([, ln]) => !isNonName(ln.text)).map(([, ln]) => ln).slice(0, 4);
    for (const ln of nameLines) if (startsWithBoxlyOrFgm(ln.text)) add(priority, ln.text, "to_anchor", ln.score);
    for (const ln of nameLines) add(priority, ln.text, "to_anchor", ln.score);
    if (nameLines.length >= 2) {
      const topDown = nameLines.slice(0, 4).reverse();
      for (let i = 0; i < topDown.length - 1; i++) {
        add(priority, `${topDown[i].text} ${topDown[i + 1].text}`, "to_anchor", Math.min(topDown[i].score, topDown[i + 1].score));
      }
    }
  }

  // Tier 2b: BOXLY / FGM / SHIP TO lines anywhere
  lines.forEach((ln, idx) => {
    if (startsWithBoxlyOrFgm(ln.text)) {
      add(priority, ln.text, "prefix_line", ln.score);
      const nx = lines[idx + 1];
      if (nx && !isWarehouseAnchor(nx.text) && !isNonName(nx.text)) {
        add(priority, `${ln.text} ${nx.text}`, "prefix_line", Math.min(ln.score, nx.score));
      }
    }
    const plain = stripAccents(ln.text).trim();
    const m = /^(?:ship\s*to|deliver\s*to|to)\s*[:.\-]\s*(.+)$/i.exec(plain);
    if (m && !isNonName(m[1])) add(priority, m[1], "prefix_line", ln.score);
    else if (/^(?:ship\s*to|deliver\s*to|to)\s*:?$/i.test(plain) && idx + 1 < lines.length) {
      const nx = lines[idx + 1];
      if (!isNonName(nx.text)) add(priority, nx.text, "prefix_line", nx.score);
    }
  });

  // Tier 3: all remaining non-FROM lines + adjacent 2-line joins
  const fromIdx = fromBlockIndices(lines);
  const valid = lines.map((_, i) => i).filter((i) => !fromIdx.has(i) && !isWarehouseAnchor(lines[i].text) && !isNonName(lines[i].text));
  for (const i of valid) add(fullLabel, lines[i].text, "full_label", lines[i].score);
  for (let p = 0; p < valid.length - 1; p++) {
    const i = valid[p], j = valid[p + 1];
    if (j !== i + 1) continue;
    const a = lines[i], b = lines[j];
    if (dot(a.ux, b.ux) > 0.85) {
      const dy = Math.abs(dot([b.cx - a.cx, b.cy - a.cy], a.uy));
      if (dy <= 2.5 * Math.max(a.height, b.height)) add(fullLabel, `${a.text} ${b.text}`, "full_label", Math.min(a.score, b.score));
    }
  }
  return [priority, fullLabel];
}

/** early_stop_sim.boxly_line: BOXLY/FGM (or a fuzzy BOXLY) as token 0, or after only T/A/TO/ATTN/SHIP tokens (first 3 tokens). */
export function boxlyLine(text: string): boolean {
  const toks = stripAccents(text).split(/[\s:/\-.,]+/).filter((t) => t);
  const lead = new Set(["t", "a", "to", "attn", "ship"]);
  for (let i = 0; i < Math.min(3, toks.length); i++) {
    const tl = toks[i].toLowerCase();
    if (tl === "boxly" || tl === "fgm" || isFuzzyBoxlyPrefix(tl)) {
      if (i === 0 || toks.slice(0, i).every((x) => lead.has(x.toLowerCase()))) return true;
    }
  }
  return false;
}
