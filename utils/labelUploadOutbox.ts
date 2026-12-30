// LABEL UPLOADS THAT SURVIVE A SLOW WAREHOUSE CONNECTION (Alex 2026-12-02: Erick scanning fast in San Diego on a weak signal —
// 16 of 24 shots failed with "[POST] …/admin/label-scans: <no response>" and never reached the API, and nothing tried them
// again: those packages were simply missing). Three parts:
//  - createLimiter: at most N uploads at once (6 parallel uploads on one weak uplink starved each other into time-outs; reading
//    the labels stays parallel, only the POSTs queue).
//  - withRetry: an upload the network dropped (no response), or a 5xx / 408 / 429, is sent again after 3 s, 10 s, 30 s, then every
//    minute for ~10 more (each wait ±25% so parallel uploads never retry in lockstep). A real refusal (422 …) is not. Safe: the API answers a box this warehouse already has with its existing row (duplicate).
//  - the OUTBOX (IndexedDB): a read label is kept on the phone until the API has it, so a closed / reloaded / killed tab loses
//    nothing — the page sends what is left when it opens again or the connection comes back.

export const UPLOAD_PARALLEL = 2
// 3 s, 10 s, 30 s, then every minute: ~12 minutes of a bad signal before it waits for "Reintentar", the connection or a reload
export const RETRY_DELAYS_MS: readonly number[] = Object.freeze([3000, 10000, 30000, ...Array(10).fill(60000)])

/** At most `n` tasks run at once; the rest wait their turn (first come, first served). */
export function createLimiter(n: number) {
  let active = 0
  const waiting: Array<() => void> = []
  return async function limit<T>(task: () => Promise<T>): Promise<T> {
    if (active >= n) await new Promise<void>((r) => waiting.push(r))
    active++
    try { return await task() } finally { active--; waiting.shift()?.() }
  }
}

/** A failure worth sending again: the network dropped it (no response at all), the server or the edge failed, or a rate limit. */
export function retryable(e: any): boolean {
  const status = e?.response?.status ?? e?.statusCode ?? e?.status
  if (status == null) return true
  return status >= 500 || status === 408 || status === 429
}

/** `send` until it works, waiting RETRY_DELAYS_MS between tries; a non-retryable error, or the last try's, is thrown. */
export async function withRetry<T>(send: () => Promise<T>, { delays = RETRY_DELAYS_MS, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), onRetry }: {
  delays?: readonly number[], sleep?: (ms: number) => Promise<unknown>, onRetry?: (attempt: number, e: any) => void
} = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await send() } catch (e) {
      if (attempt >= delays.length || !retryable(e)) throw e
      onRetry?.(attempt + 1, e)
      await sleep(Math.round(delays[attempt] * (0.75 + Math.random() * 0.5)))
    }
  }
}

/** Waits that can be cut short: the signal is back, so what was going to be tried in a minute is tried now (withRetry's `sleep`). */
export function createNap() {
  const asleep = new Set<() => void>()
  return {
    sleep: (ms: number) => new Promise<void>((resolve) => {
      const up = () => { clearTimeout(timer); asleep.delete(up); resolve() }
      const timer = setTimeout(up, ms)
      asleep.add(up)
    }),
    wake: () => { for (const up of [...asleep]) up() },
  }
}

// ---- the outbox: IndexedDB, one store, key → { image (Blob), batch, packages, location, ns, at } ----
export type OutboxEntry = { key: string, image: Blob, batch: string, packages: any[], location: string | null, ns: string, at: number }
const DB = 'boxly-label-outbox', STORE = 'uploads'
function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'key' }) }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch { resolve(null) } // private mode / blocked storage: uploads still run, only without the safety copy
  })
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
  const db = await open()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const t = db.transaction(STORE, mode)
      const req = fn(t.objectStore(STORE))
      t.oncomplete = () => { db.close(); resolve(req ? (req as IDBRequest<T>).result : null) }
      t.onerror = t.onabort = () => { db.close(); resolve(null) }
    } catch { db.close(); resolve(null) }
  })
}
export const outboxPut = (e: OutboxEntry) => tx('readwrite', (s) => { s.put(e) })
export const outboxDelete = (key: string) => tx('readwrite', (s) => { s.delete(key) })
export const outboxList = async (): Promise<OutboxEntry[]> => ((await tx<OutboxEntry[]>('readonly', (s) => s.getAll())) || []).sort((a, b) => a.at - b.at)
