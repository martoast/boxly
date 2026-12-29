import { labelReader } from './labelReaderClient'
import { trackingsFrom, trackingFrom, assignTracking } from './labelTracking'
import { createLimiter } from './labelUploadOutbox'

// ---- THE LABEL IS READ ON THE PHONE (Alex 2026-12-08: no OpenAI) ----
// The barcodes give the exact tracking (labelTracking); the phone's own reader (utils/labelReaderClient: the model fine-tuned on
// our labels, 87/156 customers and 0 wrong on the 185 gold labels) reads the name lines of every rotation it looked at, and the
// API matches them to a customer (sure → assigned; likely / two possible / nobody → the "¿De quién es?" card). A reader failure
// never blocks a scan: it is saved with what the barcodes give and the card asks.
// the phone, as numbers (label_scans.timing only takes numbers): cores, whether the page is cross-origin isolated (the reader
// can use several threads only then), and iPhone (1) / Android (2) / other (0)
export const deviceInfo = () => {
  const ua = navigator.userAgent || ''
  return { cores: navigator.hardwareConcurrency || 0, isolated: globalThis.crossOriginIsolated ? 1 : 0, os: /iPhone|iPad|iPod/.test(ua) ? 1 : /Android/.test(ua) ? 2 : 0 }
}

/** One reader for a screen. `ns()` = '/admin' | '/employee'; `fetcher` = the app's API client ($customFetch). Used by the label scanner and by the pickup. */
export function createLabelReading(fetcher: (path: string, opts?: any) => Promise<any>, ns: () => string) {
  const readerGet = (path: string) => fetcher(path, { responseType: 'arrayBuffer' })
  const readOne = createLimiter(1) // one onnxruntime session: one read at a time (photos are prepared 6 at once)
  const warmReader = () => labelReader(ns(), readerGet).then((r) => r.ready()).catch(() => {})
  const readLocally = async (barcodes: string[], image: Blob, turn: number | null = null, stats: Record<string, any> = {}): Promise<any[]> => {
    const codes = trackingsFrom(barcodes)
    const [{ pick, others }] = assignTracking([null], codes) // UPS first on a SurePost label, else the first tracking
    const name2d = codes.map((c) => c.name).filter(Boolean)
    let passes: any[] | null = null
    let printed: any = null // the number read off the print, only when no barcode gave one
    try {
      const reader = await labelReader(ns(), readerGet)
      const r: any = await readOne(async () => {
        const bmp = await createImageBitmap(image)
        // An UPRIGHT barcode (turn 0) whose first read already found a name candidate stops there: the other 3 rotations of an
        // upright label read sideways text (2026-12-18: 5 of 18 live reads ran all 4, ~2.5 s instead of ~0.8). Any other turn is only
        // recorded (timing.turn): reading it first changes which pass names the label.
        try { return await reader.readLabel(bmp, { tracking: pick?.tracking ?? null, carrier: pick?.carrier ?? null, name2d, raw: barcodes }, { firstTurn: turn === 0 ? 0 : null }) } finally { bmp.close() }
      })
      // where the phone's read time goes (label_scans.timing): model parts, how many rotations it took
      if (!('error' in r)) Object.assign(stats, { det_ms: r.ms?.det, cls_ms: r.ms?.cls, rec_ms: r.ms?.rec, passes: r.passes_run, first_priority: r.first_priority, turn: turn ?? -1 })
      if ('error' in r) console.error('[label-reader]', r.error, r.detail || '')
      else {
        passes = r.passes.slice(0, 4).map((p: any) => ({ rotation: p.rotation, name: p.name ? p.name.slice(0, 255) : null, name_lines: p.name_lines.slice(0, 40).map((l: any) => ({ text: l.text.slice(0, 255), score: l.score, source: l.source })) }))
        // No barcode tracking: an OCR'd number that IS a decoded barcode (1 edit) is that exact barcode; else a printed number that
        // passes its carrier's check. USPS / FedEx check digits caught every one-digit misread on the gold numbers (0/688, 1/270);
        // UPS's lets ~1 in 5 through (3↔8 at even positions) and OnTrac / LaserShip have none — those are saved FLAGGED for a person.
        // A carrier with no pattern yet (SpeedX, 2026-12-10: both codes decoded, the number was thrown away and the camera asked for
        // a retake forever): the barcode the print matches is still the exact number — saved, flagged so a person checks it.
        const raw = !pick && r.printed_matches_barcode ? r.printed_matches_barcode.replace(/[\x00-\x1f\s]+/g, '') : null
        const exact = raw ? trackingFrom(raw) : null
        if (exact) printed = { tracking: exact.tracking, carrier: exact.carrier, trusted: true }
        else if (raw) printed = { tracking: raw, carrier: null, trusted: false }
        else if (!pick && r.printed_tracking) printed = { tracking: r.printed_tracking, carrier: r.printed_carrier, trusted: r.printed_why === 'check_digit' && ['usps', 'fedex'].includes(r.printed_carrier) }
      }
    } catch (e) {
      console.error('[label-reader]', e)
    }
    const track = pick || printed
    return [{
      tracking_number: track?.tracking ?? null,
      carrier: track?.carrier ?? null,
      other_tracking: others.map((c) => `${c.carrier}:${c.tracking}`),
      recipient_name: passes?.find((p) => p.name)?.name || name2d[0] || null,
      barcodes,
      ...(passes?.length ? { passes } : {}),
      needs_check: !pick && !printed?.trusted, // no barcode number and no trusted printed one: a person checks it
    }]
  }
  return { warmReader, readLocally }
}
