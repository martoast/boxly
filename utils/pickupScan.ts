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
 * The camera may only shoot in `aim`: the next label is accepted once this one is settled. What he chose by hand can be taken back (`reopen`)
 * until then, and a pickup that ended can go on (`more`) until the API is told.
 */

export type Customer = { id: number, name: string, city?: string | null }
/** One package on the phone. `key` is what makes it the same package: its number, or its own id when it has none. */
export type Item = { id: string, key: string, tracking: string | null, name: string | null, at: number, retried?: boolean,
  scanId?: number, candidates?: Customer[] | null, photo?: string | null }
/** The package just done was saved without a number, and its label may still be in front of the camera. */
export type Bare = { id: string, scanId?: number, name: string | null, check: boolean }
export type Kept = Item & { state: 'sending' | 'ask' }
/** What a person said about a saved package; stays here until the API has it. */
export type Answer = { scanId: number, body: Record<string, unknown>, remove?: boolean } // remove: the photo showed nothing
export type Note = { kind: 'got' | 'saved' | 'again' | 'thanks', name?: string | null, at: number, until: number, item?: Item } // item: chosen by hand, a tap asks again
/** A package of this visit the API has. `who`: the customer it is for, when somebody or the label said; `open`: nobody has. */
export type Had = { item: Item, who: string | null, open: boolean }
export type State = {
  visit: number, target: number,
  seen: string[] // the packages this phone counted, by key
  base: number // and those only the API knows of: another person in the same visit, another phone
  phase: 'aim' | 'reading' | 'saving' | 'ask' | 'questions' | 'wrap' | 'end'
  now: Item | null, since: number
  note: Note | null
  unread: number | null // since when a label has been in view without its number being readable
  lost: number | null // since when that label is out of view (a flicker must not reset the wait)
  far: boolean // …because it is far; else it fills the view and moving closer does not help
  last: { key: string, at: number, back?: boolean, bare?: Bare } | null // back: it left the view and came again
  later: Kept[], answers: Answer[]
  told: number[] // the packages he has answered about: not asked again by itself
  had: Had[] // what is known of each package, for when he shows it again
  leaving: boolean // "I can't find them": finish with fewer than the target
}
export type Row = { id: number, tracking_number?: string | null, recipient_name?: string | null, match_status?: string | null, duplicate?: boolean,
  visit_id?: number | null, user_id?: number | null, customer?: Customer | null, candidates?: Customer[] | null, image_url?: string | null }
/** A label of this person nobody has said whose it is (the API's `to_ask`), for a phone that does not remember it. */
export type Asked = { id: number, recipient_name: string | null, tracking_number?: string | null, candidates: Customer[], image_url?: string | null }
export type Event = { now: number } & (
  | { type: 'look', view: 'none' | 'far' | 'blur' | 'good' } // what the finder sees, several times a second
  | { type: 'shot', id: string, took?: number } // took: ms the photo and its barcodes needed, he has been waiting that long already
  | { type: 'read', id: string, tracking: string | null, name: string | null, anyway?: boolean, fresh?: boolean } // anyway: the person asked for this photo; fresh: the label before it had left the view
  | { type: 'read-failed', id: string }
  | { type: 'saved', id: string, row: Row, scanned?: number, added?: number } // scanned: packages the API has in this visit now; added 0: one it had by another number
  | { type: 'dropped', id: string } // the network lost it; it is sent again by itself
  | { type: 'candidates', scanId: number, list: Customer[] }
  | { type: 'pick', customer: Customer, tracking?: string }
  | { type: 'unknown', tracking?: string }
  | { type: 'other', reason: 'return' | 'staff' | 'not_customer', tracking?: string }
  | { type: 'retake' } // that photo showed no package: it is thrown away
  | { type: 'reopen' } // the wrong customer: ask again
  | { type: 'answered', scanId: number, body?: Answer['body'] }
  | { type: 'sync', scanned: number, target?: number | null, asks?: Asked[] } // what the API has for this visit (two people in it, a reload)
  | { type: 'finish' }
  | { type: 'more', add: number } // it had ended: he has one more than he said (1), or found one after all (0)
  | { type: 'tick' })
export type Effect =
  | { do: 'save', item: Item } // send the reading
  | { do: 'ask', item: Item } // its likely customers did not come with the answer
  | { do: 'answer', answer: Answer }
  | { do: 'drop', id: string } // forget its photo
  | { do: 'again' } // shoot this label again
  | { do: 'signal', kind: 'ok' | 'ask' | 'again' } // vibration and sound
  | { do: 'end', result: 'complete' | 'left', left: number }

export const KEEP_AFTER_MS = 3000 // no answer by then: kept on the phone, he goes on
export const ANYWAY_MS = 4000 // "Take the photo anyway"
export const CLOSER_MS = 500 // a label far away for less than this is only on its way
export const LOST_MS = 1200
export const READ_MAX_MS = 15000 // a read that never came back (the phone slept in the middle): take it again
export const GOT_MS = 1500
export const CHOSEN_MS = 8000 // a customer he chose stays that long, or until the next label: a tap on it asks again
export const CHOSEN_LAST_MS = 2500 // the same for the last package, before the end screen
export const NEXT_ASK_MS = 700 // between two questions the first answer is seen
export const TAP_MS = 400 // a tap that soon was meant for the screen before
export const LAST_MS = 900 // the last ✓ is seen before the end screen
export const WRAP_MS = 3000 // at the end, a last moment for what is still being sent
export const LINGER_MS = 6000 // the package just done still in front of the camera is not news
export const BACK_MS = 2000 // put down and shown again is, but not while he is still putting it down

export const start = (visit: number, target: number, now: number): State => ({
  visit, target, seen: [], base: 0, phase: 'aim', now: null, since: now, note: null, unread: null, lost: null, far: false, last: null, later: [], answers: [], told: [], had: [], leaving: false,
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
const words = (name: string | null) => (name || '').toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2 && w !== 'boxly')
/** Two labels with no word of their names in common are two packages. A name nobody read says nothing. */
const otherName = (a: string | null, b: string | null) => { const x = words(a), y = words(b); return !!x.length && !!y.length && !x.some((w) => y.includes(w)) }

export function next(s: State, e: Event): { state: State, effects: Effect[] } {
  const effects: Effect[] = []
  const { now } = e
  const to = (patch: Partial<State>) => { s = { ...s, ...patch } }
  const aim = (patch: Partial<State> = {}) => to({ phase: 'aim', now: null, since: now, unread: null, lost: null, ...patch })
  const note = (kind: Note['kind'], name: string | null = null, ms = GOT_MS) => ({ note: { kind, name, at: now, until: now + ms } as Note })
  const signal = (kind: 'ok' | 'ask' | 'again') => effects.push({ do: 'signal', kind })
  const know = (item: Item, who: string | null, open: boolean) => to({ had: [...s.had.filter((h) => h.item.scanId !== item.scanId && h.item.key !== item.key), { item, who, open }] })
  /** Same package twice: never counted. Nobody has said whose it is: he is asked now (Alex 2026-12-30: "it should give you the option to
   *  clarify whose that was"). Else its customer is said, and a tap changes it. The one just done, still in view, is not said at all. */
  const again = (key: string, fresh = false, name: string | null = null) => {
    const last = s.last?.key === key ? s.last : null, back = !!last && (fresh || !!last.back)
    const lingering = !!last && now - last.at < (back ? BACK_MS : LINGER_MS)
    if (lingering) return aim({ last: back ? { ...last!, back } : { key, at: now } })
    const h = s.had.find((x) => x.item.key === key)
    if (!h) aim({ ...note('again', name), last: { key, at: now } })
    else if (h.open) {
      to({ phase: 'ask', now: h.item, since: now, note: null, unread: null, lost: null, last: { key, at: now }, later: s.later.filter((x) => x.scanId !== h.item.scanId) })
      if (!h.item.candidates) effects.push({ do: 'ask', item: h.item })
      return signal('ask')
    } else aim({ note: { ...note('again', h.who, CHOSEN_MS).note, item: h.item }, last: { key, at: now } })
    signal('again')
  }
  const keep = () => {
    const item = s.now!
    aim({ seen: add(s.seen, item.key), later: [...s.later, { ...item, retried: true, state: 'sending' }], last: { key: item.key, at: now, ...(item.tracking ? {} : { bare: { id: item.id, name: item.name, check: true } }) }, ...note('saved') })
    signal('ok')
  }
  const tooSoon = () => now - s.since < TAP_MS
  const answer = (body: Record<string, unknown>, tracking: string | undefined, name: string | null) => {
    const was = s.now
    if (!was?.scanId || !['ask', 'questions'].includes(s.phase) || tooSoon()) return
    const typed = tracking?.trim() || (s.answers.find((a) => a.scanId === was.scanId)?.body.tracking_number as string) || null
    const full: Answer['body'] = { ...body, ...(typed ? { tracking_number: typed } : {}) }
    // chosen and with a number: a person checked it. Without one the team still has to find the number
    if (full.user_id && (was.tracking || typed)) full.needs_check = false
    if (full.needs_check && s.told.includes(was.scanId)) full.user_id = null // the customer he had chosen is taken off
    const a = { scanId: was.scanId, body: full }
    const item: Item = { ...was, key: typed || was.key, tracking: was.tracking || typed }
    settle(a, s.seen.includes(was.key) ? add(drop(s.seen, was.key), item.key) : s.seen)
    know(item, name, !!full.needs_check)
    signal('ok')
    const said = (ms: number) => (name ? note('got', name, ms) : note('saved', null, ms))
    if (s.phase === 'questions') return to({ later: s.later.filter((x) => x.id !== was.id), now: null, since: now, ...said(NEXT_ASK_MS) })
    const bare = item.tracking ? {} : { bare: { id: item.id, scanId: item.scanId, name: item.name, check: !!full.needs_check } }
    const { note: seen } = said(CHOSEN_MS)
    aim({ last: { key: item.key, at: now, ...bare }, note: { ...seen, item } })
  }
  /** One answer per package: a new one replaces one that was not sent yet. */
  const settle = (a: Answer, seen: string[]) => {
    to({ answers: [...s.answers.filter((x) => x.scanId !== a.scanId), a], told: s.told.includes(a.scanId) ? s.told : [...s.told, a.scanId], seen })
    effects.push({ do: 'answer', answer: a })
  }
  /** Is it over? Only from a settled moment: never while a package is in hand. */
  const advance = () => {
    if (!['aim', 'questions', 'wrap'].includes(s.phase)) return
    if (s.phase === 'questions' && (s.now || (s.note && now < s.note.until))) return // a question is open, or its answer is being seen
    if (!s.leaving && done(s) < s.target) { if (s.phase !== 'aim') aim(); return }
    if (s.phase === 'aim' && !s.leaving && s.note && now < s.note.at + (s.note.item ? CHOSEN_LAST_MS : LAST_MS)) return // let the last ✓ be seen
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
  /** Is it a package of this visit that this phone brought? A repeated one is only when its first answer was lost. added 0: the other number of a box he had. */
  const ours = (row: Row, item: Item, added?: number) => (row.duplicate ? !!item.retried && row.visit_id === s.visit : added !== 0)
  /** The API's count, less what this phone counted itself: the rest is somebody else's. What is still being sent is not in it yet. */
  const rebase = (scanned: number | undefined) => {
    if (scanned == null) return
    const unsent = s.later.filter((x) => x.state === 'sending' && s.seen.includes(x.key)).length
    const thrown = s.answers.filter((a) => a.remove).length // thrown away here, still there
    to({ base: Math.max(0, scanned - thrown - (s.seen.length - unsent)) })
  }

  switch (e.type) {
    case 'look': {
      if (s.phase !== 'aim') break
      if (s.last?.bare) { // the package just done, still there: nothing to say about it. Once it has left, the next label is another one
        if (e.view === 'none') to({ last: { ...s.last, bare: undefined } })
        break
      }
      if (e.view === 'far' || e.view === 'blur') to({ unread: s.unread ?? now, lost: null, far: e.view === 'far' })
      else if (e.view === 'none' && s.unread != null) {
        if (s.lost == null) to({ lost: now })
        else if (now - s.lost > LOST_MS) to({ unread: null, lost: null })
      }
      break
    }
    case 'shot':
      if (!canShoot(s)) break
      to({ phase: 'reading', far: false, since: now - (e.took || 0), now: { id: e.id, key: `#${e.id}`, tracking: null, name: null, at: now } })
      break
    case 'read-failed':
      if (s.phase === 'reading' && s.now?.id === e.id) { aim({ unread: s.unread ?? s.since }); effects.push({ do: 'again' }) }
      break
    case 'read': {
      if (s.phase !== 'reading' || s.now?.id !== e.id) break
      const bare = s.last?.bare
      if (bare && !e.anyway && !otherName(e.name, bare.name)) { // the package saved without a number has not left: this is its number, never one more
        if (!e.tracking || !bare.scanId) { aim({ note: s.note }); break }
        if (s.seen.includes(e.tracking)) { again(e.tracking, e.fresh); break }
        const before = s.answers.find((a) => a.scanId === bare.scanId)?.body
        settle({ scanId: bare.scanId, body: { needs_check: bare.check, ...before, tracking_number: e.tracking, ...(before?.user_id ? { needs_check: false } : {}) } }, add(drop(s.seen, s.last!.key), e.tracking))
        const h = s.had.find((x) => x.item.scanId === bare.scanId)
        if (h) know({ ...h.item, key: e.tracking, tracking: e.tracking }, h.who, h.open)
        aim({ last: { key: e.tracking, at: now }, ...note('saved') })
        break
      }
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
          if (row.visit_id === s.visit && !s.had.some((h) => h.item.key === item.key)) know(item, row.customer?.name || null, !sure(row)) // scanned by the other person, or before this phone forgot
          again(item.key, false, row.customer?.name || null)
          rebase(e.scanned)
          break
        }
        know(item, row.customer?.name || null, !sure(row))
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
      // asked about already, or going to be (the API named it after a reload): one question for one package
      const known = s.told.includes(row.id) || s.now?.scanId === row.id || s.later.some((x) => x.id !== e.id && x.scanId === row.id)
      if (s.last?.bare?.id === e.id) to({ last: { ...s.last, key: item.key, bare: { ...s.last.bare, scanId: row.id, name: item.name } } })
      to({ seen: mine ? add(drop(s.seen, kept.key), item.key) : drop(s.seen, kept.key) }) // it was an old package after all: not counted
      if (mine && !known) know(item, row.customer?.name || null, !sure(row))
      if (!mine || known || sure(row)) to({ later: s.later.filter((x) => x.id !== e.id) })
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
    case 'retake':
      if (!s.now?.scanId || s.now.tracking || !['ask', 'questions'].includes(s.phase) || tooSoon()) break
      settle({ scanId: s.now.scanId, body: {}, remove: true }, drop(s.seen, s.now.key))
      effects.push({ do: 'drop', id: s.now.id })
      aim({ later: s.later.filter((x) => x.id !== s.now!.id), last: null, note: null })
      break
    case 'reopen':
      if (s.phase === 'aim' && s.note?.item && !s.leaving) to({ phase: 'ask', now: s.note.item, since: now, note: null, unread: null, lost: null })
      break
    case 'answered': to({ answers: s.answers.filter((a) => a.scanId !== e.scanId || (!!e.body && a.body !== e.body)) }); break // another answer since: that one is still to be sent
    case 'sync': {
      to({ target: e.target ?? s.target })
      const known = new Set([s.now?.scanId, ...s.later.map((x) => x.scanId), ...s.told])
      const photoOf = new Map((e.asks || []).map((a) => [a.id, a.image_url ?? null]))
      to({ later: s.later.map((x) => (x.scanId && !x.photo && photoOf.get(x.scanId) ? { ...x, photo: photoOf.get(x.scanId) } : x)) })
      if (s.now?.scanId && !s.now.photo && photoOf.get(s.now.scanId)) to({ now: { ...s.now, photo: photoOf.get(s.now.scanId) } })
      const asks = (e.asks || []).filter((a) => !known.has(a.id)).map((a): Kept => ({ id: `id:${a.id}`, key: `id:${a.id}`, tracking: a.tracking_number ?? null, name: a.recipient_name, at: now, scanId: a.id, candidates: a.candidates, photo: a.image_url ?? null, state: 'ask' }))
      if (asks.length) to({ later: [...s.later, ...asks] })
      rebase(e.scanned)
      break
    }
    case 'finish':
      if (s.phase === 'aim') { to({ leaving: true, note: null }); advance() }
      break
    case 'more':
      if (s.phase === 'end') aim({ leaving: false, note: null, target: e.add ? Math.max(s.target, done(s)) + e.add : s.target })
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

/** The number on the screen: a package being asked about for the first time is not done yet. One asked about again already was. */
export const shown = (s: State) => (s.phase === 'ask' && s.now && s.seen.includes(s.now.key) && !s.told.includes(s.now.scanId!) ? done(s) - 1 : done(s))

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
  s = { ...s, base: s.base || 0, told: s.told || [], had: s.had || [], far: false, note: null, unread: null, lost: null, since: now }
  if (s.phase === 'reading') s = { ...s, phase: 'aim', now: null }
  if (s.phase === 'saving' && s.now) s = { ...s, phase: 'aim', later: [...s.later, { ...s.now, retried: true, state: 'sending' }], seen: add(s.seen, s.now.key), now: null }
  if (s.phase === 'wrap' || (s.phase === 'questions' && !s.now)) s = { ...s, phase: 'aim' }
  return s
}

/** Kept scans whose copy is no longer on the phone were sent from another screen: nothing left to wait for. */
export const settleSent = (s: State, onPhone: Set<string>): State => ({ ...s, later: s.later.filter((x) => x.state === 'ask' || onPhone.has(x.id)) })
