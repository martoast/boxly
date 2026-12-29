/**
 * THE SCAN STEP OF A PICKUP, one package at a time (Alex 2026-12-29: "one at a time, not keep going until it's good, so he doesn't
 * create a backlog; it needs to be fast"). Pure: `next(state, event)` gives the new state and what the phone must do; the screen
 * (components/pickup/PickupScan.vue) only draws the state and feeds it events. No Vue, no clock of its own: every event carries `now`.
 *
 *   aim ──shot──▶ reading ──read──▶ saving ──saved──▶ aim (✓ name)            sure: no tap
 *    ▲               │                 │ └──────────▶ ask ──pick / unknown / other──▶ aim
 *    │  no number:   │   3 s without   │
 *    └─"Move closer"─┘   an answer:    └─▶ aim (✓ Saved), kept in `later`; if it then needs a person it is asked at the end
 *
 *   aim at the target ─▶ questions (one by one, only for kept scans) ─▶ end
 *
 * The camera may only shoot in `aim`: the next label is accepted once this one is settled.
 */

export type Customer = { id: number, name: string, city?: string | null }
/** One package on the phone. `key` is what makes it the same package: its number, or its own id when it has none. */
export type Item = { id: string, key: string, tracking: string | null, name: string | null, at: number, retried?: boolean,
  scanId?: number, candidates?: Customer[] | null, photo?: string | null }
export type Kept = Item & { state: 'sending' | 'ask' }
/** What a person said about a saved package; stays here until the API has it. */
export type Answer = { scanId: number, body: Record<string, unknown> }
export type Note = { kind: 'got' | 'saved' | 'again' | 'thanks', name?: string | null, until: number }
export type State = {
  visit: number, target: number,
  seen: string[] // the packages this phone counted, by key
  base: number // and those only the API knows of: another person in the same visit, another phone
  phase: 'aim' | 'reading' | 'saving' | 'ask' | 'questions' | 'wrap' | 'end'
  now: Item | null, since: number
  note: Note | null
  unread: number | null // since when a label has been in view without its number being readable
  lost: number | null // since when that label is out of view (a flicker must not reset the wait)
  last: { key: string, at: number, back?: boolean } | null // back: it left the view and came again
  later: Kept[], answers: Answer[]
  leaving: boolean // "I can't find them": finish with fewer than the target
}
export type Row = { id: number, tracking_number?: string | null, recipient_name?: string | null, match_status?: string | null, duplicate?: boolean,
  visit_id?: number | null, user_id?: number | null, customer?: Customer | null, candidates?: Customer[] | null, image_url?: string | null }
/** A label of this person nobody has said whose it is (the API's `to_ask`), for a phone that does not remember it. */
export type Asked = { id: number, recipient_name: string | null, tracking_number?: string | null, candidates: Customer[] }
export type Event = { now: number } & (
  | { type: 'look', view: 'none' | 'far' | 'good' } // what the finder sees, several times a second
  | { type: 'shot', id: string, took?: number } // took: ms the photo and its barcodes needed, he has been waiting that long already
  | { type: 'read', id: string, tracking: string | null, name: string | null, anyway?: boolean, fresh?: boolean } // anyway: the person asked for this photo; fresh: the label before it had left the view
  | { type: 'read-failed', id: string }
  | { type: 'saved', id: string, row: Row, scanned?: number, added?: number } // scanned: packages the API has in this visit now; added 0: one it had by another number
  | { type: 'dropped', id: string } // the network lost it; it is sent again by itself
  | { type: 'candidates', scanId: number, list: Customer[] }
  | { type: 'pick', customer: Customer, tracking?: string }
  | { type: 'unknown', tracking?: string }
  | { type: 'other', reason: 'return' | 'staff' | 'not_customer', tracking?: string }
  | { type: 'answered', scanId: number }
  | { type: 'sync', scanned: number, target?: number | null, asks?: Asked[] } // what the API has for this visit (two people in it, a reload)
  | { type: 'finish' }
  | { type: 'tick' })
export type Effect =
  | { do: 'save', item: Item } // send the reading
  | { do: 'ask', item: Item } // its likely customers did not come with the answer
  | { do: 'answer', answer: Answer }
  | { do: 'again' } // shoot this label again
  | { do: 'signal', kind: 'ok' | 'ask' | 'again' } // vibration and sound
  | { do: 'end', result: 'complete' | 'left', left: number }

export const KEEP_AFTER_MS = 3000 // no answer by then: kept on the phone, he goes on
export const ANYWAY_MS = 4000 // "Take the photo anyway"
export const CLOSER_MS = 500 // a label far away for less than this is only on its way
export const LOST_MS = 1200
export const READ_MAX_MS = 15000 // a read that never came back (the phone slept in the middle): take it again
export const GOT_MS = 1500
export const LAST_MS = 900 // the last ✓ is seen before the end screen
export const WRAP_MS = 3000 // at the end, a last moment for what is still being sent
export const LINGER_MS = 6000 // the package just done still in front of the camera is not news
export const BACK_MS = 2000 // put down and shown again is, but not while he is still putting it down

export const start = (visit: number, target: number, now: number): State => ({
  visit, target, seen: [], base: 0, phase: 'aim', now: null, since: now, note: null, unread: null, lost: null, last: null, later: [], answers: [], leaving: false,
})

export const done = (s: State) => s.seen.length + s.base
export const left = (s: State) => Math.max(0, s.target - done(s))
/** May the camera take a photo now? */
export const canShoot = (s: State) => s.phase === 'aim' && done(s) < s.target && !s.leaving
// it goes on trying by itself, so the message stays while each new photo is read
const trying = (s: State) => s.phase === 'aim' || s.phase === 'reading'
export const closer = (s: State, now: number) => trying(s) && s.unread != null && now - s.unread >= CLOSER_MS
export const offerAnyway = (s: State, now: number) => trying(s) && s.unread != null && now - s.unread >= ANYWAY_MS
export const questions = (s: State) => s.later.filter((x) => x.state === 'ask').length
/** Everything on this phone has reached the API: only then may the visit be finished there (else it would look like packages are missing). */
export const drained = (s: State) => !s.later.some((x) => x.state === 'sending') && !s.answers.length

const SURE = ['matched', 'manual', 'staff', 'return', 'not_customer']
/** Same rule as today's scanner (AdminLabelScans needsOwner): no sure customer, or no number, needs a person. */
export const sure = (r: Row) => SURE.includes(r.match_status || '') && !!r.tracking_number
export const keyOf = (r: { id: number, tracking_number?: string | null }) => r.tracking_number || `id:${r.id}`

const add = (seen: string[], key: string) => (seen.includes(key) ? seen : [...seen, key])
const drop = (seen: string[], key: string) => seen.filter((k) => k !== key)

export function next(s: State, e: Event): { state: State, effects: Effect[] } {
  const effects: Effect[] = []
  const { now } = e
  const to = (patch: Partial<State>) => { s = { ...s, ...patch } }
  const aim = (patch: Partial<State> = {}) => to({ phase: 'aim', now: null, since: now, unread: null, lost: null, ...patch })
  const note = (kind: Note['kind'], name: string | null = null, ms = GOT_MS) => ({ note: { kind, name, until: now + ms } })
  const signal = (kind: 'ok' | 'ask' | 'again') => effects.push({ do: 'signal', kind })
  /** Same package twice: said once, never counted. The one just done, still in view, is not said at all. */
  const again = (key: string, fresh = false) => {
    const last = s.last?.key === key ? s.last : null, back = !!last && (fresh || !!last.back)
    const lingering = !!last && now - last.at < (back ? BACK_MS : LINGER_MS)
    aim(lingering ? { last: back ? { ...last!, back } : { key, at: now } } : { ...note('again'), last: { key, at: now } })
    if (!lingering) signal('again')
  }
  const keep = () => {
    const item = s.now!
    aim({ seen: add(s.seen, item.key), later: [...s.later, { ...item, retried: true, state: 'sending' }], last: { key: item.key, at: now }, ...note('saved') })
    signal('ok')
  }
  const answer = (body: Record<string, unknown>, tracking: string | undefined, name: string | null) => {
    if (!s.now?.scanId) return
    const typed = tracking?.trim() || null
    const full = { ...body, ...(typed ? { tracking_number: typed } : {}) }
    // chosen and with a number: a person checked it. Without one the team still has to find the number
    if (full.user_id && (s.now.tracking || typed)) full.needs_check = false
    const a = { scanId: s.now.scanId, body: full }
    const key = typed || s.now.key
    to({ answers: [...s.answers, a], seen: s.seen.includes(s.now.key) ? add(drop(s.seen, s.now.key), key) : s.seen })
    effects.push({ do: 'answer', answer: a })
    if (s.phase === 'questions') { to({ later: s.later.filter((x) => x.id !== s.now!.id) }); return advance(true) }
    aim({ last: { key, at: now }, ...(name ? note('got', name) : note('saved')) })
    signal('ok')
  }
  /** Is it over? Only from a settled moment: never while a package is in hand. */
  const advance = (at_once = false) => {
    if (!['aim', 'questions', 'wrap'].includes(s.phase)) return
    if (s.phase === 'questions' && !at_once) return // a question is open
    if (!s.leaving && done(s) < s.target) { if (s.phase !== 'aim') aim(); return }
    if (s.phase === 'aim' && !s.leaving && s.note && now < s.note.until - GOT_MS + LAST_MS) return // let the last ✓ be seen
    const q = s.later.find((x) => x.state === 'ask')
    if (q) {
      to({ phase: 'questions', now: q, since: now, note: null })
      if (!q.candidates) effects.push({ do: 'ask', item: q })
      return
    }
    if (s.later.some((x) => x.state === 'sending')) {
      if (s.phase !== 'wrap') return to({ phase: 'wrap', now: null, since: now })
      if (now - s.since < WRAP_MS) return
    }
    to({ phase: 'end', now: null, since: now, note: null })
    effects.push({ do: 'end', result: s.leaving && left(s) > 0 ? 'left' : 'complete', left: left(s) })
  }
  /** Is it a package of this visit that this phone brought? A repeated one is only when its first answer was lost. */
  const ours = (row: Row, item: Item, added?: number) => (row.duplicate ? !!item.retried && row.visit_id === s.visit : added !== 0 || !!item.retried)
  /** The API's count, less what this phone counted itself: the rest is somebody else's. What is still being sent is not in it yet. */
  const rebase = (scanned: number | undefined) => {
    if (scanned == null) return
    const unsent = s.later.filter((x) => x.state === 'sending' && s.seen.includes(x.key)).length
    to({ base: Math.max(0, scanned - (s.seen.length - unsent)) })
  }

  switch (e.type) {
    case 'look': {
      if (s.phase !== 'aim') break
      if (e.view === 'far') to({ unread: s.unread ?? now, lost: null })
      else if (e.view === 'none' && s.unread != null) {
        if (s.lost == null) to({ lost: now })
        else if (now - s.lost > LOST_MS) to({ unread: null, lost: null })
      }
      break
    }
    case 'shot':
      if (!canShoot(s)) break
      to({ phase: 'reading', since: now - (e.took || 0), now: { id: e.id, key: `#${e.id}`, tracking: null, name: null, at: now } })
      break
    case 'read-failed':
      if (s.phase === 'reading' && s.now?.id === e.id) { aim({ unread: s.unread ?? s.since }); effects.push({ do: 'again' }) }
      break
    case 'read': {
      if (s.phase !== 'reading' || s.now?.id !== e.id) break
      if (!e.tracking && !e.anyway) { // the camera fired before the number could be read: same label again, nothing saved
        aim({ unread: s.unread ?? s.since, note: null })
        effects.push({ do: 'again' })
        break
      }
      const key = e.tracking || s.now.key
      if (s.seen.includes(key)) { again(key, e.fresh); break }
      const item = { ...s.now, key, tracking: e.tracking, name: e.name }
      to({ phase: 'saving', since: now, now: item, note: null, unread: null, lost: null })
      effects.push({ do: 'save', item })
      break
    }
    case 'dropped':
      if (s.phase === 'saving' && s.now?.id === e.id) keep()
      break
    case 'saved': {
      const { row } = e
      const patch = (item: Item): Item => ({ ...item, scanId: row.id, name: row.recipient_name ?? item.name, candidates: row.candidates ?? null, photo: row.image_url ?? null,
        tracking: row.tracking_number ?? item.tracking, key: keyOf(row) })
      if (s.phase === 'saving' && s.now?.id === e.id) {
        const item = patch(s.now)
        if (!ours(row, s.now, e.added)) { // the warehouse has it already: never counted twice (one the other person scanned is in `scanned`)
          again(item.key)
          rebase(e.scanned)
          break
        }
        if (sure(row)) {
          aim({ seen: add(s.seen, item.key), last: { key: item.key, at: now }, ...note('got', row.customer?.name || item.name) })
          rebase(e.scanned)
          signal('ok')
          break
        }
        to({ phase: 'ask', now: item, since: now, seen: add(s.seen, item.key) })
        rebase(e.scanned)
        if (!item.candidates) effects.push({ do: 'ask', item })
        signal('ask')
        break
      }
      const kept = s.later.find((x) => x.id === e.id)
      if (!kept) break
      const item = patch(kept)
      const mine = ours(row, kept, e.added)
      to({ seen: mine ? add(drop(s.seen, kept.key), item.key) : drop(s.seen, kept.key) }) // it was an old package after all: not counted
      if (!mine || sure(row)) to({ later: s.later.filter((x) => x.id !== e.id) })
      else to({ later: s.later.map((x) => (x.id === e.id ? { ...item, state: 'ask' as const } : x)) })
      rebase(e.scanned)
      break
    }
    case 'candidates':
      if (s.now?.scanId === e.scanId) to({ now: { ...s.now, candidates: e.list } })
      to({ later: s.later.map((x) => (x.scanId === e.scanId ? { ...x, candidates: e.list } : x)) })
      break
    case 'pick': answer({ user_id: e.customer.id }, e.tracking, e.customer.name); break
    case 'unknown': answer({ needs_check: true }, e.tracking, null); break // the team's list "to check"
    case 'other': answer({ dismiss: e.reason }, e.tracking, null); break
    case 'answered': to({ answers: s.answers.filter((a) => a.scanId !== e.scanId) }); break
    case 'sync': {
      to({ target: e.target ?? s.target })
      const known = new Set([s.now?.scanId, ...s.later.map((x) => x.scanId), ...s.answers.map((a) => a.scanId)])
      const asks = (e.asks || []).filter((a) => !known.has(a.id)).map((a): Kept => ({ id: `id:${a.id}`, key: `id:${a.id}`, tracking: a.tracking_number ?? null, name: a.recipient_name, at: now, scanId: a.id, candidates: a.candidates, state: 'ask' }))
      if (asks.length) to({ later: [...s.later, ...asks] })
      rebase(e.scanned)
      break
    }
    case 'finish':
      if (s.phase === 'aim') { to({ leaving: true, note: null }); advance() }
      break
    case 'tick':
      if (s.phase === 'saving' && now - s.since >= KEEP_AFTER_MS) keep()
      else if (s.phase === 'reading' && now - s.since >= READ_MAX_MS) { aim(); effects.push({ do: 'again' }) }
      if (s.note && now >= s.note.until && s.phase === 'aim' && done(s) < s.target) to({ note: null })
      break
  }
  advance()
  return { state: s, effects }
}

/** The number on the screen: a package still being asked about is not done yet. */
export const shown = (s: State) => (s.phase === 'ask' && s.now && s.seen.includes(s.now.key) ? done(s) - 1 : done(s))

// ---- a reload, a locked phone, a call ------------------------------------------------------------
export const pack = (s: State) => JSON.stringify(s)

/**
 * The same step and count as before. A photo that was still being read is gone: the box is in his hand, he scans it again. One that was
 * being saved is counted and kept (the outbox sends it). A question that was open is open again.
 */
export function unpack(text: string | null, visit: number, now: number): State | null {
  let s: State
  try { s = JSON.parse(text || '') } catch { return null }
  if (!s || s.visit !== visit || !Array.isArray(s.seen) || !Array.isArray(s.later) || !Array.isArray(s.answers)) return null
  s = { ...s, base: s.base || 0, note: null, unread: null, lost: null, since: now }
  if (s.phase === 'reading') s = { ...s, phase: 'aim', now: null }
  if (s.phase === 'saving' && s.now) s = { ...s, phase: 'aim', later: [...s.later, { ...s.now, retried: true, state: 'sending' }], seen: add(s.seen, s.now.key), now: null }
  if (s.phase === 'wrap') s = { ...s, phase: 'aim' }
  return s
}

/** Kept scans whose copy is no longer on the phone were sent from another screen: nothing left to wait for. */
export const settleSent = (s: State, onPhone: Set<string>): State => ({ ...s, later: s.later.filter((x) => x.state === 'ask' || onPhone.has(x.id)) })
