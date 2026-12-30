import { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { trackingsFrom } from './labelTracking'
import { hardPasses } from './labelBarcodePasses'

/**
 * Browser side of label scans: one phone photo → its barcodes (decoded here, exact) + a
 * 1600 px JPEG for the name read and storage. Client only (canvas + wasm).
 *
 * Measured on the first 11 warehouse photos (2026-10-07): decoding at the photo's own size
 * finds the tracking barcode on 10/11; shrinking first loses them (1600 px: 5/11). The rest
 * need a 1.5× pass (small label in a whole-box shot). A label whose only number is USPS also
 * gets the 1.5× pass: UPS SurePost labels carry a UPS number that the first pass can miss.
 */

let prepared = false
function prepare() {
  if (prepared) return
  prepared = true
  // serve the wasm from our own build, not the library's default CDN
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } })
}

// iOS Safari refuses canvases over ~16.7 MP; stay under it.
const MAX_PIXELS = 16_000_000

function pixels(bmp: ImageBitmap, scale: number): ImageData {
  const s = Math.min(scale, Math.sqrt(MAX_PIXELS / (bmp.width * bmp.height)))
  const w = Math.round(bmp.width * s)
  const h = Math.round(bmp.height * s)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h)
  canvas.width = canvas.height = 0 // free the backing store now (Safari holds it otherwise)
  return data
}

// no tracking yet, or only USPS (a UPS SurePost label also carries the UPS number)
const needsMore = (raw: string[]) => { const c = trackingsFrom(raw); return !c.length || (c.some((x) => x.carrier === 'usps') && !c.some((x) => x.carrier === 'ups')) }

// WHICH WAY THE LABEL IS TURNED (2026-12-14, a faster read on the phone): a shipping label's barcode is printed level, so the
// rotation zxing reports for it (clockwise degrees) says how the label lies in the photo. Quarter turns clockwise, 0..3; null when no
// barcode was found. The tracking barcode decides; else the first one decoded.
const quarterTurns = (deg: number) => ((Math.round(deg / 90) % 4) + 4) % 4

// a hard label takes a second or two of the main thread: taps and the screen get a turn in between
const breath = () => new Promise<void>((r) => setTimeout(r))

async function decode(bmp: ImageBitmap): Promise<{ raw: string[]; turn: number | null }> {
  prepare()
  const opts = { tryHarder: true, textMode: 'Plain', maxNumberOfSymbols: 20 } as const
  let raw: string[] = []
  let turn: number | null = null // photos are prepared 6 at once: each decode keeps its own
  for (const scale of [1, 1.5]) {
    const found = await readBarcodes(pixels(bmp, scale), opts)
    const main = found.find((r) => trackingsFrom([r.text]).length) || found[0]
    if (turn === null && main && Number.isFinite(main.rotation)) turn = quarterTurns(main.rotation)
    raw = [...new Set([...raw, ...found.map((r) => r.text)])]
    if (trackingsFrom(raw).some((c) => c.carrier !== 'usps')) break
  }
  // a hard photo (faded thermal print, small label): CLAHE, then 1.5× + unsharp, on the 1600 px image (utils/labelBarcodePasses —
  // on the 185 gold labels 137 → 143 trackings right, 3 → 2 wrong, starting from the phone's real decodes)
  if (needsMore(raw)) {
    await breath()
    for (const p of hardPasses(pixels(bmp, Math.min(1, 1600 / Math.max(bmp.width, bmp.height))))) {
      const found = await readBarcodes(new ImageData(p.data, p.width, p.height), opts)
      raw = [...new Set([...raw, ...found.map((r) => r.text)])]
      if (!needsMore(raw)) break
      await breath()
    }
  }
  return { raw, turn }
}

/** Live camera: decode one video frame (already drawn to a canvas). Fast settings: this runs several times a second. */
export async function decodeFrame(data: ImageData): Promise<string[]> {
  prepare()
  const found = await readBarcodes(data, { tryHarder: true, textMode: 'Plain', maxNumberOfSymbols: 8 })
  return found.map((r) => r.text)
}

/** The barcodes in view right now, one fast pass at the video's own size: is it another label? */
export async function peekFrame(video: HTMLVideoElement): Promise<string[]> {
  const bmp = await createImageBitmap(video)
  try { return await decodeFrame(pixels(bmp, 1)) } finally { bmp.close() }
}

/** Live camera capture: the full-resolution frame → its barcodes (one more careful pass) + the 1600 px JPEG. */
export async function captureFrame(video: HTMLVideoElement): Promise<{ barcodes: string[]; image: Blob; turn: number | null }> {
  const bmp = await createImageBitmap(video)
  try {
    const { raw: barcodes, turn } = await decode(bmp).catch(() => ({ raw: [] as string[], turn: null }))
    return { barcodes, image: await jpeg(bmp, 1600, 0.7, true), turn }
  } finally {
    bmp.close()
  }
}

// 1600 px stays (the name read needs it), but quality 0.70, not 0.85: a third of the bytes (376 → 123 KB on real labels) with the
// same name reads (25/40 both, 2026-12-08). The warehouse uplink is the slow part: ~10 s → ~3 s per read on a weak signal.
// `now` (the live camera, somebody is waiting): Chrome leaves canvas.toBlob for when the page is idle, and with a camera on it seldom is: up to
// 0.85 s for 20 ms of work (2026-12-29). toDataURL does it at once, the same bytes.
function jpeg(bmp: ImageBitmap, longSide = 1600, quality = 0.7, now = false): Promise<Blob> {
  const s = Math.min(1, longSide / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * s)
  canvas.height = Math.round(bmp.height * s)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  if (now) {
    const url = canvas.toDataURL('image/jpeg', quality), head = 'data:image/jpeg;base64,'
    if (url.startsWith(head)) {
      canvas.width = canvas.height = 0
      return Promise.resolve(new Blob([Uint8Array.from(atob(url.slice(head.length)), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }))
    }
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => {
    canvas.width = canvas.height = 0
    if (b) resolve(b); else reject(new Error('jpeg_failed'))
  }, 'image/jpeg', quality))
}

/**
 * The copy of a label photo that is UPLOADED (2026-12-13, weak warehouse signal): the name is read on the phone from the
 * 1600 px image, so the stored photo is only a record for people — 1200 px at 0.6 is ~66 KB instead of ~240 KB (12 real
 * labels). The reader never sees this copy.
 */
export async function uploadCopy(image: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(image)
  try { return await jpeg(bmp, 1200, 0.6) } finally { bmp.close() }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

/** One picked photo → raw barcode texts + the small JPEG. Barcode failure never blocks the upload. */
export async function prepareLabelPhoto(file: File): Promise<{ barcodes: string[]; image: Blob; turn: number | null }> {
  const bmp = await createImageBitmap(file) // applies the photo's EXIF rotation
  try {
    const { raw: barcodes, turn } = await decode(bmp).catch(() => ({ raw: [] as string[], turn: null }))
    return { barcodes, image: await jpeg(bmp), turn }
  } finally {
    bmp.close()
  }
}
