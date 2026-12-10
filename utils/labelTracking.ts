/**
 * Shipping-label barcodes → tracking numbers, and which one belongs to which label.
 *
 * Why barcodes: on real warehouse photos the vision model misread 5 of 9 printed
 * tracking numbers (dropped digits, V read as U); the barcodes decoded exactly
 * every time. So the barcode gives the digits, and the model only says which
 * barcode is the tracking number (by what it saw printed) and reads the name.
 *
 * Used by the label-scan page: the phone decodes, picks the tracking and reads the name itself (no server read).
 */

export type Tracking = { tracking: string; carrier: string; name?: string | null }

const GS = '\u001d'

/** One decoded barcode → its tracking number, or null for routing codes, SSCC carton labels and store junk. */
export function trackingFrom(raw: string): Tracking | null {
  const s = String(raw || '').replace(/<GS>/g, GS).trim()
  if (!s) return null
  if (s.startsWith('[)>\u001e')) return mh10(s)
  if (s.includes('|')) { // LaserShip/OnTrac 2D code: tracking|…|recipient name|…
    const parts = s.split('|')
    const t = trackingFrom(parts[0])
    if (!t) return null
    const name = parts.find((p, i) => i > 3 && /^[A-Za-z][A-Za-z .'-]+ [A-Za-z]/.test(p) && !/\b(AVE|ST|BLVD|RD|DR|SAN YSIDRO|CA)\b/i.test(p))
    return { ...t, name: name || null }
  }
  // USPS IMpb: "420" + ZIP (5 or 9 digits), with or without a GS separator, + the tracking number
  const impb = /^420(?:\d{5}|\d{9})\u001d(9\d{19,25})$/.exec(s)
    || /^420\d{5}(9[2-5]\d{20,24})$/.exec(s)
    || /^420\d{9}(9[2-5]\d{20,24})$/.exec(s)
  if (impb) return { tracking: impb[1], carrier: 'usps' }
  if (/^420\d{5}(\d{4})?$/.test(s)) return null // ZIP routing barcode
  if (/^00\d{18}$/.test(s)) return null // SSCC carton label
  if (/^1Z[0-9A-Z]{16}$/i.test(s)) return { tracking: s.toUpperCase(), carrier: 'ups' }
  if (/^9[2-5]\d{20,24}$/.test(s)) return { tracking: s, carrier: 'usps' }
  if (/^96\d{32}$/.test(s)) return { tracking: s.slice(-12), carrier: 'fedex' } // FedEx Ground barcode ends with the 12-digit number
  if (/^\d{12}$|^\d{15}$/.test(s)) return { tracking: s, carrier: 'fedex' }
  if (/^1LS[0-9A-Z]{9,}$/i.test(s)) return { tracking: s.toUpperCase(), carrier: 'lasership' }
  if (/^BTS_[0-9A-Z]+$/i.test(s)) return { tracking: s, carrier: 'better_trucks' }
  if (/^TBA\d{9,}$/i.test(s)) return { tracking: s.toUpperCase(), carrier: 'amazon' }
  if (/^TF\d{5}(\d{13})$/.test(s)) return { tracking: s.slice(-13), carrier: 'tforce' } // the label prints only the last 13 digits
  if (/^[A-Z]\d{14}$/.test(s)) return { tracking: s, carrier: 'ontrac' }
  // seen on real labels 2026-12-08 (70 scans had the barcode and lost the number to an unknown format)
  if (/^1\d{33}$/.test(s)) return { tracking: s.slice(-12), carrier: 'fedex' } // FedEx Express 34-digit: ends with the TRK# (12 digits)
  if (/^(?=.*[a-f])(?=.*\d)[0-9a-f]{17}$/i.test(s)) return { tracking: s.toLowerCase(), carrier: 'veho' } // printed lowercase, as is
  if (/^DD[0-9A-Z]{15}$/.test(s)) return { tracking: s, carrier: 'dashlink' } // DFYNE / Radial labels, last mile DashLink
  if (/^GFUS\d{14}$/.test(s)) return { tracking: s, carrier: 'gofo' }
  if (/^JT\d{13,16}$/.test(s)) return { tracking: s, carrier: 'jt' } // J&T
  if (/^JJD\d{16,20}$/.test(s)) return { tracking: s, carrier: 'dhl' } // DHL piece number (the waybill wins: trackingsFrom)
  if (/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(s)) return { tracking: s, carrier: 'intl_post' } // UPU S10: LT147748213SG (Singapore Post)
  if (/^MI\d{18}$/.test(s)) return { tracking: s, carrier: 'ups_mi' } // UPS Mail Innovations
  if (/^SWX\d{18}$/.test(s)) return { tracking: s, carrier: 'swiftx' }
  if (/^SPX[A-Z]{3}\d{10,14}$/.test(s)) return { tracking: s, carrier: 'speedx' } // SPXSAN138403709665 (Darc Sport, 2026-12-10)
  return null
}

/**
 * The 2D code on FedEx / OnTrac labels (ANSI MH10.8.3: "[)>" RS "01" GS "02"+ZIP GS country GS service GS TRACKING GS SCAC …):
 * the tracking number AND the recipient exactly as printed — FedEx after the state field, OnTrac as "11Z…" in the "06" part
 * ("BOXLY Hector Irigoyen", which the vision model read "Inigoyen"; 44 such codes in 1,258 scans, 2026-12-08).
 */
function mh10(s: string): Tracking | null {
  const parts = s.replace(/[\u001e\u0004]+$/, '').split('\u001e')
  const head = (parts.find((p) => p.startsWith('01\u001d')) || '').split('\u001d')
  const scac = (head[5] || '').toUpperCase()
  let tracking = (head[4] || '').trim()
  if (scac.startsWith('FDE') && /^\d{16}$/.test(tracking)) tracking = tracking.slice(0, 12) // FedEx Express: TRK# + 4-digit form code
  if (!/^[0-9A-Z]{10,34}$/.test(tracking)) return null
  const carrier = scac.startsWith('FDE') ? 'fedex' : scac === 'EMSY' || /^[CD]\d{14}$/.test(tracking) ? 'ontrac' : trackingFrom(tracking)?.carrier || ''
  const state = head.findIndex((f, i) => i > 5 && /^[A-Z]{2}$/.test(f))
  const extra = (parts.find((p) => p.startsWith('06\u001d')) || '').split('\u001d')
  const name = (state > 0 && head[state + 1]) || extra.find((f) => f.startsWith('11Z'))?.slice(3) || ''
  return { tracking, carrier, name: /[A-Za-z]{2}/.test(name) ? name.replace(/\s+/g, ' ').trim() : null }
}

/**
 * A carrier we have no pattern for yet: the decoded barcode that IS the number the model read printed under it (a near
 * read, its typos forgiven) — so the exact barcode is kept instead of the model's guess. Never a ZIP / SSCC / short code.
 */
export function barcodeForPrinted(printed: string | null | undefined, raws: string[]): Tracking | null {
  let best: { s: string; d: number } | null = null
  for (const raw of raws) {
    const s = String(raw || '').replace(/<GS>/g, GS).trim()
    if (!/^[0-9A-Za-z_-]{10,40}$/.test(s) || /^00\d{18}$/.test(s) || /^420\d{5}/.test(s)) continue
    const d = readDistance(printed, s)
    if (d < 0.35 && (!best || d < best.d)) best = { s, d }
  }
  return best ? { tracking: best.s, carrier: '' } : null
}

/** Every distinct tracking number among a photo's decoded barcodes (a name from a 2D code is kept). */
export function trackingsFrom(raws: string[]): Tracking[] {
  // DHL Express: next to the JJD piece barcode, the 10-digit barcode is the waybill — the number the label prints and DHL tracks.
  // (10 digits alone mean nothing: FedEx labels carry such codes too.)
  const waybill = raws.some((r) => /^JJD\d/.test(String(r))) ? raws.find((r) => /^\d{10}$/.test(String(r).trim())) : undefined
  if (waybill) raws = [waybill.trim(), ...raws.filter((r) => !/^JJD\d/.test(String(r)))]
  const found = new Map<string, Tracking>()
  for (const raw of raws) {
    const t = raw === waybill?.trim() ? { tracking: raw, carrier: 'dhl' } : trackingFrom(raw)
    if (!t) continue
    const had = found.get(t.tracking)
    found.set(t.tracking, { ...had, ...t, name: t.name || had?.name || null })
  }
  return [...found.values()]
}

/** Edit distance over the longer string's length: 0 = same, 1 = nothing alike. Spaces and case ignored. */
export function readDistance(printed: string | null | undefined, tracking: string): number {
  const a = String(printed || '').replace(/\s/g, '').toUpperCase()
  const b = tracking.toUpperCase()
  if (!a) return 1
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
  }
  return d[a.length][b.length] / Math.max(a.length, b.length)
}

/**
 * Give each label read by the model its exact tracking number from the barcodes.
 * - closest barcode to what the model saw printed wins (under half the characters different);
 * - a lone label takes UPS over USPS (a SurePost label carries both; the model may read either), else the first;
 * - each barcode goes to one label only: with two boxes in one photo, the second never inherits the first's number.
 * Returns, per label (same order), the picked tracking (or null) and the other numbers left on its label.
 */
export function assignTracking(printed: (string | null)[], codes: Tracking[]): { pick: Tracking | null; others: Tracking[] }[] {
  const used = new Set<string>()
  const best = (p: string | null) => Math.min(1, ...codes.map((c) => readDistance(p, c.tracking)))
  const order = printed.map((_, k) => k).sort((a, b) => best(printed[a]) - best(printed[b]))
  const out: { pick: Tracking | null; others: Tracking[] }[] = printed.map(() => ({ pick: null, others: [] }))
  for (const k of order) {
    const ranked = codes.filter((c) => !used.has(c.tracking))
      .map((c) => ({ c, d: readDistance(printed[k], c.tracking) }))
      .sort((x, y) => x.d - y.d)
    let pick: Tracking | null = null
    if (ranked.length && ranked[0].d < 0.5) pick = ranked[0].c
    else if (ranked.length && printed.length === 1) pick = (ranked.find((r) => r.c.carrier === 'ups') || ranked[0]).c
    // UPS SurePost labels print both numbers; the UPS one is the shipment's own number
    if (pick?.carrier === 'usps' && printed.length === 1) pick = ranked.find((r) => r.c.carrier === 'ups')?.c || pick
    if (pick) used.add(pick.tracking)
    out[k].pick = pick
  }
  if (printed.length === 1) out[0].others = codes.filter((c) => c.tracking !== out[0].pick?.tracking)
  return out
}
