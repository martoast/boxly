// Printed tracking from OCR text, used only when the barcodes gave nothing (Boxly applies it).
// Accept a number only with a carrier check digit, or (OnTrac/LaserShip, which have none) when the
// carrier's name is also printed on the label. Plus: an OCR'd number within 1 edit of a decoded raw
// barcode returns that raw barcode, so Boxly can use the exact decode (barcodeForPrinted).

export interface PrintedTracking {
  tracking: string;
  carrier: string;
  /** 'check_digit' | 'carrier_named' | 'dhl_waybill' */
  why: string;
}

const digitsOnly = (s: string) => /^\d+$/.test(s);

/** UPS 1Z: 18 chars, check char at index 17 over chars 2..16 (letters A=2.. mod 10). */
export function ups1zValid(s: string): boolean {
  if (!/^1Z[0-9A-Z]{16}$/.test(s) || !/\d/.test(s[17])) return false;
  const v = [...s.slice(2, 17)].map((ch) => (/\d/.test(ch) ? +ch : (ch.charCodeAt(0) - 65 + 2) % 10));
  let odd = 0, even = 0;
  v.forEach((x, i) => (i % 2 === 0 ? (odd += x) : (even += x)));
  return (10 - ((odd + 2 * even) % 10)) % 10 === +s[17];
}

/** Mod-10 with weights 3,1 from the rightmost body digit (USPS IMpb 9[2-5]…, FedEx Ground 15/20/22). */
export function mod10w31(s: string): boolean {
  if (!digitsOnly(s) || s.length < 2) return false;
  const body = s.slice(0, -1);
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += +body[body.length - 1 - i] * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === +s[s.length - 1];
}

/** FedEx Express 12-digit: first 11 digits weighted 1,3,7 repeating from the right; sum mod 11 (10 -> 0). */
export function fedex12Valid(s: string): boolean {
  if (!/^\d{12}$/.test(s)) return false;
  const w = [1, 3, 7];
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += +s[10 - i] * w[i % 3];
  return (sum % 11) % 10 === +s[11];
}

export function validPrinted(c: string, labelText: string): PrintedTracking | null {
  if (ups1zValid(c)) return { tracking: c, carrier: "ups", why: "check_digit" };
  if (/^9[2-5]\d{20,24}$/.test(c) && mod10w31(c)) return { tracking: c, carrier: "usps", why: "check_digit" };
  if (/^\d{12}$/.test(c) && fedex12Valid(c)) return { tracking: c, carrier: "fedex", why: "check_digit" };
  if (/^\d{15}$/.test(c) && mod10w31(c)) return { tracking: c, carrier: "fedex", why: "check_digit" };
  const lt = labelText.toUpperCase();
  if (/^[CD]\d{14}$/.test(c) && /ONTRAC/.test(lt)) return { tracking: c, carrier: "ontrac", why: "carrier_named" };
  if (/^1LS[0-9A-Z]{9,}$/.test(c) && /LASER\s*SHIP|LSO\b/.test(lt)) return { tracking: c, carrier: "lasership", why: "carrier_named" };
  if (/^SPX[A-Z]{3}\d{10,14}$/.test(c) && /SPEED\s*X/.test(lt)) return { tracking: c, carrier: "speedx", why: "carrier_named" };
  return null;
}

/** Candidate tokens from OCR lines: spaces/dashes removed, [A-Z0-9]{10,36} with 4+ digits (as the Python reader). */
export function printedCandidates(lines: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const ln of lines) {
    const compact = ln.replace(/[\s-]+/g, "").toUpperCase();
    for (const m of compact.matchAll(/[A-Z0-9_]{10,36}/g)) {
      const tok = m[0];
      if ((tok.match(/\d/g) ?? []).length >= 4 && !seen.has(tok)) { seen.add(tok); out.push(tok); }
    }
  }
  return out;
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

export interface PrintedResult {
  printed_tracking: string | null;
  printed_carrier: string | null;
  printed_why: string | null;
  /** a decoded raw barcode that an OCR'd number matches within 1 edit (use the exact decode) */
  printed_matches_barcode: string | null;
}

export function findPrinted(ocrLines: string[], rawBarcodes: string[]): PrintedResult {
  const cands = printedCandidates(ocrLines);
  const label = ocrLines.join("\n");
  let matchRaw: string | null = null;
  const raws = rawBarcodes.map((r) => ({ r, c: r.replace(/[\x00-\x1f\s]+/g, "").toUpperCase() }))
    .filter((x) => /^[0-9A-Z_-]{10,40}$/.test(x.c) && !/^00\d{18}$/.test(x.c) && !/^420\d{5}/.test(x.c));
  outer: for (const c of cands)
    for (const x of raws)
      if (Math.abs(x.c.length - c.length) <= 1 && lev(c, x.c) <= 1) { matchRaw = x.r; break outer; }
  // DHL Express: a 10-digit waybill printed near WAYBILL/WB when a JJD piece barcode was decoded
  if (rawBarcodes.some((r) => /^JJD\d{16,20}$/.test(r.replace(/\s+/g, "")))) {
    const m = label.match(/(?:waybill|wb|awb)[^\d]{0,12}(\d[\d\s-]{8,13}\d)/i);
    const d = m ? m[1].replace(/\D/g, "") : "";
    if (d.length === 10) return { printed_tracking: d, printed_carrier: "dhl", printed_why: "dhl_waybill", printed_matches_barcode: matchRaw };
  }
  for (const c of cands) {
    const v = validPrinted(c, label);
    if (v) return { printed_tracking: v.tracking, printed_carrier: v.carrier, printed_why: v.why, printed_matches_barcode: matchRaw };
  }
  return { printed_tracking: null, printed_carrier: null, printed_why: null, printed_matches_barcode: matchRaw };
}
