import { uploadCopy } from './labelPhoto'
import { createLimiter, withRetry, UPLOAD_PARALLEL } from './labelUploadOutbox'

/** A read label on its way to the API. rows: the ids it was saved as, once it was (from there only the photo is left). */
export type PackedLabel = { image: Blob, packages: any[], batch: string, location: string | null, timing?: Record<string, number> | null, rows?: number[] | null, visit?: number | null, key?: string }
// key: this upload's own id (the outbox's): a pickup's label sent again under it is the same package, not a repeated one

/** What the outbox keeps: PLAIN copies (IndexedDB cannot store Vue's reactive proxies: every put failed silently until 2026-12-02). */
export const labelOutboxEntry = (ns: string, key: string, image: Blob, batch: string, location: string | null, { packages = null, barcodes = null, rows = null, timing = null, visit = null }: any = {}): any => ({
  key, image, batch, location: location || null, ns, at: Date.now(),
  packages: packages ? JSON.parse(JSON.stringify(packages)) : null, barcodes: barcodes ? JSON.parse(JSON.stringify(barcodes)) : null,
  rows: rows ? [...rows] : null, timing: timing ? { ...timing } : null, ...(visit ? { visit } : {}),
})

/** The two requests of a label, each sent again when the network drops it: the reading first (~3 KB, saved and matched), then the photo. */
// `alive` (the pickup, one label at a time): how to wait between tries. Then a label waiting to be tried again does not hold a place (two of them
// held both, and every next label waited 3 s for nothing), and a request that hangs is given up and sent again.
export function createLabelUploader(fetcher: (path: string, opts?: any) => Promise<any>, ns: () => string, alive?: { sleep: (ms: number) => Promise<unknown> }) {
  const uploadLimit = createLimiter(UPLOAD_PARALLEL)
  const photoLimit = createLimiter(1) // the photo never holds the next label
  const send = <T>(limit: <R>(task: () => Promise<R>) => Promise<R>, request: () => Promise<T>, onRetry?: OnRetry) =>
    (alive ? withRetry(() => limit(request), { onRetry, sleep: alive.sleep }) : limit(() => withRetry(request, { onRetry })))
  type OnRetry = (attempt: number, e: any) => void

  const saveReading = async (p: PackedLabel, onRetry?: OnRetry) => {
    const t0 = performance.now()
    const res = await send(uploadLimit, () => fetcher(`${ns()}/label-scans`, {
      method: 'POST',
      body: { batch: p.batch, packages: p.packages, ...(p.location ? { location: p.location } : {}), ...(p.visit ? { visit_id: p.visit, scan_key: p.key } : {}), timing: p.timing || {} },
      ...(alive ? { timeout: 20_000 } : {}),
    }), onRetry)
    p.timing = { ...(p.timing || {}), data_ms: Math.round(performance.now() - t0) }
    return res
  }

  /** `extra`: more numbers for label_scans.timing, known only now. */
  const sendPhoto = async (p: PackedLabel, onRetry?: OnRetry, extra: Record<string, number> = {}) => {
    const small = await uploadCopy(p.image)
    const t1 = performance.now()
    const res = await send(photoLimit, () => {
      const form = new FormData()
      form.append('image', small, 'label.jpg')
      p.rows!.forEach((id) => form.append('ids[]', String(id)))
      form.append('timing[photo_bytes]', String(small.size))
      if (p.timing?.data_ms != null) form.append('timing[data_ms]', String(p.timing.data_ms))
      for (const [k, v] of Object.entries(extra)) form.append(`timing[${k}]`, String(v))
      return fetcher(`${ns()}/label-scans/photo`, { method: 'POST', body: form, ...(alive ? { timeout: 90_000 } : {}) })
    }, onRetry)
    const photoMs = Math.round(performance.now() - t1)
    if (photoMs) console.debug('[label-scan] photo', small.size, 'B in', photoMs, 'ms')
    return res
  }
  return { saveReading, sendPhoto }
}
