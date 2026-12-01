// ONE POLLER PER KEY (Alex 2026-11-30: "remove that looping call... we need to be efficient with the api and workers"). One
// purchase request mounts TWO order cards (part 'progress' and part 'invoice'), and each polled GET /purchase-requests/{id} on
// its own every 4 s: the API saw 0.5-2 s between calls for one checkout (PR 671, 23:46 UTC, on the 512 MB box that kept
// restarting). Now the cards share one poller per id, counted by the cards that hold it: the last one to let go stops it.
//  - BACKOFF: 4 s, then 8 s, then 15 s while the answer does not change; a changed answer (a store moved on) goes back to 4 s.
//  - HIDDEN TAB: no timer runs while document.hidden; coming back fetches once at once and carries on.
//  - The caller decides whether another poll is wanted (`more(value, state)`); errors back off the same way, 5 in a row stop it.
// Framework-free (timers, visibility and fetch are injected) so the test drives it with a fake clock.

export const POLL_DELAYS_MS: readonly number[] = Object.freeze([4000, 8000, 15000])
export const POLL_MAX_ERRORS = 5

export type PollState = { polls: number, errors: number }
export type PollSnapshot<T> = { value: T | null, error: boolean, state: PollState }
type Listener<T> = (s: PollSnapshot<T>) => void

export type PollRegistryDeps<T> = {
  fetch: (key: string | number) => Promise<T>
  /** Another poll after this answer? (the order card: while stores run, then a little longer for the invoice). */
  more: (value: T | null, state: PollState, key: string) => boolean
  /** Two answers equal → the poller slows down. Default: JSON equality. */
  same?: (a: T | null, b: T | null) => boolean
  setTimeout?: (fn: () => void, ms: number) => any
  clearTimeout?: (t: any) => void
  isHidden?: () => boolean
  /** Subscribe to visibility changes; returns the unsubscribe. */
  onVisible?: (fn: () => void) => () => void
  delays?: readonly number[]
}

type Entry<T> = {
  listeners: Set<Listener<T>>
  value: T | null
  error: boolean
  state: PollState
  step: number
  timer: any
  inFlight: boolean
  waitingVisible: boolean
  stopped: boolean
  offVisible: (() => void) | null
}

export function createPollRegistry<T>(deps: PollRegistryDeps<T>) {
  const delays = deps.delays ?? POLL_DELAYS_MS
  const setT = deps.setTimeout ?? ((fn, ms) => setTimeout(fn, ms))
  const clearT = deps.clearTimeout ?? ((t) => clearTimeout(t))
  const hidden = deps.isHidden ?? (() => typeof document !== 'undefined' && document.hidden === true)
  const onVisible = deps.onVisible ?? ((fn: () => void) => {
    if (typeof document === 'undefined') return () => {}
    const h = () => { if (!document.hidden) fn() }
    document.addEventListener('visibilitychange', h)
    return () => document.removeEventListener('visibilitychange', h)
  })
  const same = deps.same ?? ((a, b) => { try { return JSON.stringify(a) === JSON.stringify(b) } catch { return false } })
  const entries = new Map<string, Entry<T>>()

  const snapshot = (e: Entry<T>): PollSnapshot<T> => ({ value: e.value, error: e.error, state: { ...e.state } })
  const notify = (e: Entry<T>) => { for (const l of [...e.listeners]) { try { l(snapshot(e)) } catch { /* one card's error never stops the others */ } } }

  function schedule(key: string, e: Entry<T>) {
    if (e.stopped || e.timer || e.inFlight) return
    if (!deps.more(e.value, e.state, key) || e.state.errors >= POLL_MAX_ERRORS) return
    if (hidden()) { e.waitingVisible = true; return }
    e.timer = setT(() => { e.timer = null; void tick(key, e) }, delays[Math.min(e.step, delays.length - 1)])
  }

  async function tick(key: string, e: Entry<T>) {
    if (e.stopped || e.inFlight) return
    if (hidden()) { e.waitingVisible = true; return }
    e.inFlight = true
    try {
      const v = await deps.fetch(key)
      if (e.stopped) return
      const changed = !same(e.value, v)
      e.value = v
      e.error = false
      e.state.errors = 0
      e.step = changed ? 0 : e.step + 1
    } catch {
      if (e.stopped) return
      e.state.errors++
      e.error = e.value == null
      e.step++
    } finally {
      e.inFlight = false
    }
    e.state.polls++
    notify(e)
    schedule(key, e)
  }

  return {
    /** Start (or join) the poller for `key`; `listener` gets every answer (and the current one at once, if any). Returns release(). */
    subscribe(key: string | number, listener: Listener<T>): () => void {
      const k = String(key)
      let e = entries.get(k)
      if (!e) {
        e = { listeners: new Set(), value: null, error: false, state: { polls: 0, errors: 0 }, step: 0, timer: null, inFlight: false, waitingVisible: false, stopped: false, offVisible: null }
        entries.set(k, e)
        const entry = e
        entry.offVisible = onVisible(() => {
          // back on the tab: ONE fetch now (whatever was pending), then the schedule carries on from the start of the backoff
          if (entry.stopped || entry.inFlight) return
          if (!entry.waitingVisible && !entry.timer) return
          if (entry.timer) { clearT(entry.timer); entry.timer = null }
          entry.waitingVisible = false
          entry.step = 0
          void tick(k, entry)
        })
        e.listeners.add(listener)
        void tick(k, e)
      } else {
        e.listeners.add(listener)
        // the current answer, a microtask later: the joining card is still in its setup (its own state not declared yet)
        if (e.state.polls > 0) { const entry = e; queueMicrotask(() => { if (entry.listeners.has(listener)) { try { listener(snapshot(entry)) } catch {} } }) }
      }
      const entry = e
      let released = false
      return () => {
        if (released) return
        released = true
        entry.listeners.delete(listener)
        if (entry.listeners.size) return
        entry.stopped = true
        if (entry.timer) { clearT(entry.timer); entry.timer = null }
        entry.offVisible?.()
        entries.delete(k)
      }
    },
    /** A card learned something changed (e.g. Pagar clicked): fetch now, back to the fastest step. */
    refresh(key: string | number) {
      const e = entries.get(String(key))
      if (!e || e.stopped) return
      if (e.timer) { clearT(e.timer); e.timer = null }
      e.step = 0
      void tick(String(key), e)
    },
    /** Pollers alive (the test, and a debug read). */
    size: () => entries.size,
  }
}

/** A setInterval that does not run while the tab is hidden, and runs once on coming back (the admin wall, the map screen). */
export function visibleInterval(fn: () => void, ms: number, deps: {
  setInterval?: (fn: () => void, ms: number) => any
  clearInterval?: (t: any) => void
  isHidden?: () => boolean
  onVisible?: (fn: () => void) => () => void
} = {}): () => void {
  const setI = deps.setInterval ?? ((f, m) => setInterval(f, m))
  const clearI = deps.clearInterval ?? ((t) => clearInterval(t))
  const hidden = deps.isHidden ?? (() => typeof document !== 'undefined' && document.hidden === true)
  const onVisible = deps.onVisible ?? ((f: () => void) => {
    if (typeof document === 'undefined') return () => {}
    const h = () => { if (!document.hidden) f() }
    document.addEventListener('visibilitychange', h)
    return () => document.removeEventListener('visibilitychange', h)
  })
  let missed = false
  const t = setI(() => { if (hidden()) { missed = true; return } fn() }, ms)
  const off = onVisible(() => { if (missed) { missed = false; fn() } })
  return () => { clearI(t); off() }
}
