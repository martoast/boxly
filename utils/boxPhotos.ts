// BOX PHOTOS (Alex 2026-12-29): what went into each customer's box, per box, taken while packing. Pure logic of the packing
// screen, the order page and the small "Sin fotos" marks; the upload queue is utils/boxPhotoQueue.ts.
//  - A photo belongs to an ORDER and a BOX NUMBER (1..N), or to no box yet (number null).
//  - An order with ONE box is never asked which box. An order not billed yet has no boxes: its photos wait without one.
//  - A box is DONE when a person said "sí, es todo" of the photos of its things AND there is one of it packed. A photo alone never is.
//  - Photos still on the phone count as taken (the packing is done) and are always told apart as "por enviar".
//  - The words never promise more than the photo shows: what was put in the box, before closing it.

export type Lang = 'es' | 'en'
/** "Revisar: puede que no se pueda enviar". `waiting`: still on this phone. */
export type Hold = { id: number | string, box_number: number | null, reason: string, note: string | null, photo_ids: (number | string)[], by: string | null, created_at: string | null, resolved_at: string | null, resolved_by: string | null, resolution: string | null, resolution_note: string | null, waiting?: boolean }
export type DayBox = { number: number, label: string | null, ref?: string | null, box_id?: number | null, photos: number, visible: number, thumb: string | null, told_at: string | null, packed: number, confirmed: boolean }
export type DayOrder = { order_id: number, order_number: string, customer: string, boxes: DayBox[], unassigned: number, unassigned_thumb?: string | null, needs_check: number, holds: Hold[], last_photo_at: string | null, notify_at: string | null, blocked: boolean, customer_visible: boolean, cancelled: boolean, gone: boolean, packages: number | null, messages_on: boolean, ready_at: string | null, no_box: { packed: number, confirmed: boolean } | null, partial?: boolean, total?: number, date?: string | null }
export type Photo = { id: number | string, kind?: 'table' | 'packed' | null, url: string | null, thumb_url: string | null, taken_at: string | null, created_at: string | null, by: string | null, note: string | null, original_url?: string | null, hidden?: boolean, on_hold?: boolean, visible?: boolean, main?: boolean, needs_check?: boolean, was_box?: string | null, local?: boolean, state?: string, client_id?: string, replaced?: { photo: number, by: string | null, at: string } | null, retake?: { of: number | null, done: boolean, kept: string | null } | null }
export type Waiting = { id: string, kind?: 'table' | 'packed' | null, replaces?: number | string | null, order_id: number, box_number: number | null, state: string, thumb: string | null, removed?: boolean, at: number }
export type WaitingHold = { id: string, order_id: number, box_number: number | null, reason: string, note: string | null, at: number, user_name?: string | null, photos: { id: string | null, photo_id: number | null }[] }
export type BoxRow = { key: string, number: number | null, label: string | null, photos: number, waiting: number, refused: number, table: number, packed: number, confirmed: boolean, done: boolean, thumb: string | null, hold: Hold | null }

export const BOX_TZ = 'America/Tijuana'
export const todayIn = (tz = BOX_TZ, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(`${s}T12:00:00Z`).toISOString().startsWith(s)
export const shiftDay = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

const loc = (lang: Lang) => (lang === 'es' ? 'es-MX' : 'en-US')
/** "Hoy, lunes 29 dic" / "Ayer, …" / "viernes 2 ene" */
export function dayTitle(ymd: string, lang: Lang, today = todayIn()): string {
  const text = new Intl.DateTimeFormat(loc(lang), { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T12:00:00Z`)).replace(/\.$/, '').replace(/ de /g, ' ').replace(',', '')
  const near = ({ 0: ['Hoy', 'Today'], [-1]: ['Ayer', 'Yesterday'], 1: ['Mañana', 'Tomorrow'] } as Record<number, string[]>)[Math.round((Date.parse(ymd) - Date.parse(today)) / 86_400_000)]
  return near ? `${near[lang === 'es' ? 0 : 1]}, ${text}` : text[0].toUpperCase() + text.slice(1)
}
/** "5:32 p.m."; with its day when it was not today. */
export function clock(iso: string | number, lang: Lang, now = new Date()): string {
  const d = new Date(iso)
  const time = new Intl.DateTimeFormat(loc(lang), { timeZone: BOX_TZ, hour: 'numeric', minute: '2-digit' }).format(d)
  return todayIn(BOX_TZ, d) === todayIn(BOX_TZ, now) ? time : `${new Intl.DateTimeFormat(loc(lang), { timeZone: BOX_TZ, day: 'numeric', month: 'short' }).format(d).replace(/ de /g, ' ')}, ${time}`
}
/** When a photo was taken, in the warehouse's time: "29 dic 2026, 10:42 a.m." The year is there: this is evidence. */
export function photoTime(p: Pick<Photo, 'taken_at' | 'created_at'>, lang: Lang): string {
  const at = p.taken_at || p.created_at
  if (!at || Number.isNaN(Date.parse(at))) return ''
  return new Intl.DateTimeFormat(loc(lang), { timeZone: BOX_TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at)).replace(/ de /g, ' ')
}

/** The same in few words, for the photo on screen: "Hoy, 2:29 p.m.". Not known when it was taken: "Recibida hoy, …", never as if it were. */
export function whenText(p: Pick<Photo, 'taken_at' | 'created_at'>, lang: Lang, now = new Date()): string {
  const at = p.taken_at || p.created_at
  if (!at || Number.isNaN(Date.parse(at))) return ''
  const text = `${todayIn(BOX_TZ, new Date(at)) === todayIn(BOX_TZ, now) ? (lang === 'es' ? 'Hoy, ' : 'Today, ') : ''}${clock(at, lang, now)}`
  return p.taken_at ? text : `${lang === 'es' ? 'Recibida' : 'Received'} ${text[0].toLowerCase()}${text.slice(1)}`
}

// ---- what the API answers --------------------------------------------------------------------
const list = (x: any): any[] => (Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : Array.isArray(x?.orders) ? x.orders : [])
const shown = (p: any) => p.visible ?? (!p.hidden && !p.needs_check && !p.on_hold)
/** Works for the day's boxes (counts) and for the order page's (the photos themselves). */
const box = (b: any): DayBox => {
  const own = Array.isArray(b.photos) ? b.photos : null
  const photos = own ? own.length : Number(b.photos) || 0
  const main = own?.find((p: any) => p.main) || own?.find(shown) || own?.[0]
  return { number: Number(b.number), label: b.label || null, ref: b.ref || null, box_id: Number(b.box_id) || null, photos, visible: own ? own.filter(shown).length : Number(b.visible ?? photos) || 0, thumb: b.thumb || b.thumb_url || main?.thumb_url || null, told_at: b.told_at || null, packed: own ? own.filter((p: any) => p.kind === 'packed').length : Number(b.packed) || 0, confirmed: !!b.confirmed_at }
}
const hold = (h: any, number: number | null = null): Hold => ({
  id: h.id, box_number: h.box_number ?? number, reason: String(h.reason || 'otro'), note: h.note || null, photo_ids: list(h.photo_ids ?? h.photos).map((p) => p?.id ?? p), by: h.by || h.created_by_name || null,
  created_at: h.created_at || null, resolved_at: h.resolved_at || null, resolved_by: h.resolved_by || null, resolution: h.resolution || null, resolution_note: h.resolution_note || null,
})
/** The boxes' own `hold` and the order's `holds` list, each once. Newest last. */
const holdsOf = (o: any): Hold[] => {
  const all = [...list(o.holds).map((h) => hold(h)), ...list(o.boxes).filter((b) => b.hold && typeof b.hold === 'object').map((b) => hold(b.hold, Number(b.number))), ...(o.hold && typeof o.hold === 'object' ? [hold(o.hold)] : [])]
  return all.filter((h, i) => all.findIndex((x) => x.id === h.id) === i)
}
const order = (o: any): DayOrder => ({
  order_id: Number(o.order_id ?? o.id), order_number: String(o.order_number || ''), customer: String(o.customer?.name ?? o.customer ?? ''),
  boxes: list(o.boxes).map(box).sort((a, b) => a.number - b.number), unassigned: Array.isArray(o.unassigned) ? o.unassigned.length : Number(o.unassigned) || 0, unassigned_thumb: o.unassigned_thumb || null,
  needs_check: Array.isArray(o.unassigned) ? o.unassigned.filter((p: any) => p.needs_check).length : Number(o.needs_check) || 0,
  holds: holdsOf(o), last_photo_at: o.last_photo_at || null, notify_at: o.notify_at || null, cancelled: o.status === 'cancelled', gone: o.order_deleted === true, blocked: o.message_blocked === true || (typeof o.message_blocked === 'string' && o.message_blocked !== 'hold'), customer_visible: o.customer_visible !== false,
  packages: Number(o.packages) || null, messages_on: o.messages_on === true, ready_at: o.ready_at || null, no_box: o.no_box ? { packed: Number(o.no_box.packed) || 0, confirmed: !!o.no_box.confirmed_at } : null,
  date: o.date || o.planned_ship_date || o.ship_date || null,
})
/** GET /orders/{order}/box-photos → the same shape as a line of the day's list. */
export const readDetail = (res: any): DayOrder => order({ ...(res?.order || {}), boxes: res?.boxes, no_box: res?.no_box, packages: res?.packages, unassigned: res?.unassigned || [], holds: res?.holds, ...(res?.message_blocked !== undefined ? { message_blocked: res.message_blocked } : {}), ...(res?.customer_visible !== undefined ? { customer_visible: res.customer_visible } : {}), ...(res?.last_photo_at ? { last_photo_at: res.last_photo_at } : {}) })
/** `pending` can be orders with their boxes or one line per box: both become orders. */
export function readOrders(rows: any): DayOrder[] {
  const out = new Map<number, DayOrder>()
  for (const r of list(rows)) {
    // a line per box brings only the boxes without photos: how many the order has is in boxes_total; without it the number is always said
    const partial = !Array.isArray(r.boxes)
    const o = order(Array.isArray(r.boxes) ? r : { ...r, boxes: r.number != null || r.box_number != null ? [{ ...r, number: r.number ?? r.box_number }] : [] })
    if (partial) { o.partial = true; o.total = Number(r.boxes_total) || 0 }
    const had = out.get(o.order_id)
    if (had) had.boxes = [...had.boxes, ...o.boxes.filter((b) => !had.boxes.some((x) => x.number === b.number))].sort((a, b) => a.number - b.number)
    else if (o.order_id) out.set(o.order_id, o)
  }
  return [...out.values()]
}
export const readDay = (res: any) => {
  // the switch can come once for the whole answer
  const all = (rows: any) => readOrders(rows).map((o) => (res?.customer_visible === false ? { ...o, customer_visible: false } : o))
  return { date: res?.date || null, orders: all(res?.orders ?? res), pending: all(res?.pending) }
}
export const openHolds = (o: Pick<DayOrder, 'holds'>) => o.holds.filter((h) => !h.resolved_at)
/** The order with the marks this phone has not sent yet, so they show (and count) at once. */
export function withHolds<T extends DayOrder>(o: T, waiting: WaitingHold[]): T {
  const mine = waiting.filter((h) => h.order_id === o.order_id)
  return mine.length ? { ...o, holds: [...o.holds, ...mine.map((h) => ({ ...hold({ ...h, photo_ids: h.photos.map((p) => p.photo_id ?? p.id) }), id: h.id, by: h.user_name || null, created_at: new Date(h.at).toISOString(), waiting: true }))] } : o
}

/** The same with "sí, es todo" said on this phone and still waiting to be sent. */
export function withConfirms<T extends DayOrder>(o: T, said: readonly { order_id: number, box_number: number | null }[]): T {
  const mine = said.filter((c) => c.order_id === o.order_id)
  if (!mine.length) return o
  return { ...o, boxes: o.boxes.map((b) => (mine.some((c) => c.box_number === b.number) ? { ...b, confirmed: true } : b)), no_box: !o.boxes.length && mine.some((c) => c.box_number == null) ? { packed: o.no_box?.packed || 0, confirmed: true } : o.no_box }
}

// ---- one order's rows: what the server has + what is still on this phone --------------------
export function boxRows(o: DayOrder, waiting: Waiting[] = []): BoxRow[] {
  const mine = waiting.filter((w) => w.order_id === o.order_id && !w.removed)
  const row = (number: number | null, label: string | null, photos: number, thumb: string | null, own: { packed: number, confirmed: boolean } | null, all = false): BoxRow => {
    const held = openHolds(o).find((h) => all || h.box_number === number || (number == null && !o.boxes.some((b) => b.number === h.box_number)))
    const here = mine.filter((w) => all || w.box_number === number)
    const ok = here.filter((w) => w.state !== 'refused')
    const packed = (own?.packed || 0) + ok.filter((w) => w.kind === 'packed' && !w.replaces).length
    const table = photos - (own?.packed || 0) + ok.filter((w) => w.kind !== 'packed' && !w.replaces).length
    const confirmed = !!own?.confirmed && table > 0
    // `own` null: photos that wait to be put in a box, there is nothing to finish
    return { key: `${o.order_id}-${number ?? 'x'}`, number, label, photos, waiting: ok.length, refused: here.length - ok.length, table, packed, confirmed, done: own ? confirmed && packed > 0 : photos + ok.length > 0, thumb: ok.at(-1)?.thumb || thumb, hold: held || null }
  }
  const rows = o.boxes.map((b) => row(b.number, b.label, b.photos, b.thumb, b))
  // photos without a box: the only row of an order that has none yet, and a leftover row (never asked for) in the others.
  // A photo waiting for a box number the order no longer has is shown here too, never hidden
  const lost = mine.filter((w) => w.box_number != null && !o.boxes.some((b) => b.number === w.box_number))
  if (!o.boxes.length) rows.push(row(null, null, o.unassigned, o.unassigned_thumb || null, o.no_box || { packed: 0, confirmed: false }, true))
  else if (o.unassigned || lost.length || mine.some((w) => w.box_number == null) || openHolds(o).some((h) => !o.boxes.some((b) => b.number === h.box_number))) {
    const r = row(null, null, o.unassigned, o.unassigned_thumb || null, null)
    r.waiting += lost.filter((w) => w.state !== 'refused').length
    r.refused += lost.filter((w) => w.state === 'refused').length
    rows.push(r)
  }
  return rows
}
/** The rows that need photos: every box; or the order itself while it has no boxes. The leftover row is not one of them. */
export const neededRows = (o: DayOrder, waiting: Waiting[] = []) => boxRows(o, waiting).filter((r) => r.number != null || !o.boxes.length)

/** How many boxes are done and how many are not. An order without boxes yet is one box to photograph. `onlyHere`: with photos the API does not have yet. `check`: photos whose box changed. */
export function progress(orders: DayOrder[], waiting: Waiting[] = []) {
  const rows = orders.flatMap((o) => neededRows(o, waiting))
  const done = rows.filter((r) => r.done).length
  return { total: rows.length, done, onlyHere: rows.filter((r) => r.waiting || r.refused).length, missing: rows.length - done, check: orders.reduce((n, o) => n + o.needs_check, 0) }
}

/** The order of a photo still on this phone. One this screen has not read is `unknown`: its boxes are asked for, never taken from another order. */
export const orderOfPhoto = (p: { order_id: number, order_number: string, customer: string }, known: DayOrder[]) => known.find((o) => o.order_id === p.order_id) || { order_id: p.order_id, order_number: p.order_number, customer: p.customer, boxes: [], holds: [], unknown: true }

/** What is missing first. Only on opening the list: afterwards every card stays where the thumb left it. */
export const missingFirst = (orders: DayOrder[]) => [...orders].sort((a, b) => Number(progress([a]).missing === 0) - Number(progress([b]).missing === 0))
/** A refresh: same places as before, new orders at the end, and pictures that already show are not loaded again (signed addresses change on every read). */
export function refreshed(before: DayOrder[], now: DayOrder[], broken: Set<string> = new Set()): DayOrder[] {
  const place = new Map(before.map((o, i) => [o.order_id, i]))
  return now
    .map((o) => {
      const old = before.find((x) => x.order_id === o.order_id)
      return { ...o, unassigned_thumb: old?.unassigned_thumb && old.unassigned === o.unassigned && !broken.has(old.unassigned_thumb) ? old.unassigned_thumb : o.unassigned_thumb, boxes: o.boxes.map((b) => { const was = old?.boxes.find((x) => x.number === b.number); return was?.thumb && b.thumb && was.photos === b.photos && !broken.has(was.thumb) ? { ...b, thumb: was.thumb } : b }) }
    })
    .map((o, i) => ({ o, at: place.get(o.order_id) ?? before.length + i })).sort((a, b) => a.at - b.at).map((x) => x.o)
}
/** The API has one more photo of this box: count it now, without waiting for the next read. */
export const countSent = (orders: DayOrder[], order_id: number, box_number: number | null, thumb: string | null, kind: string | null = null, at = new Date().toISOString()): DayOrder[] => orders.map((o) => {
  if (o.order_id !== order_id) return o
  if (box_number == null || !o.boxes.some((b) => b.number === box_number)) return { ...o, last_photo_at: at, notify_at: null, unassigned: o.unassigned + 1, no_box: o.boxes.length ? null : { packed: (o.no_box?.packed || 0) + Number(kind === 'packed'), confirmed: !!o.no_box?.confirmed }, unassigned_thumb: thumb || o.unassigned_thumb }
  return { ...o, last_photo_at: at, notify_at: null, boxes: o.boxes.map((b) => (b.number === box_number ? { ...b, photos: b.photos + 1, visible: b.visible + 1, packed: b.packed + Number(kind === 'packed'), thumb: (kind !== 'packed' && b.packed ? b.thumb : null) || thumb || b.thumb } : b)) }
})
/** Where a sent photo is NOW: a repeated send answers with the photo as it is, even moved or deleted since. null: nothing to count. */
export const sentTo = (photo: any, p: { order_id: number, box_number: number | null }) => (photo?.deleted || photo?.deleted_at ? null : { order_id: Number(photo?.order_id ?? p.order_id), box_number: photo?.box_number !== undefined ? photo.box_number : p.box_number })
/** After this box, the next one that is not done: forward first, then from the start. */
export function nextBox(rows: BoxRow[], number: number | null): BoxRow | null {
  if (number == null) return null
  const open = rows.filter((r) => r.number != null && !r.done && r.number !== number)
  return open.find((r) => r.number! > number) || open[0] || null
}

// ---- the message to the customer: Suite sends one WhatsApp per box, 30 minutes after the order's last box was finished --------
export const NOTICE_MIN = 30
export type Notice = { kind: 'hold' | 'blocked' | 'told' | 'later' | 'missing' | 'at' | 'soon' | 'late', text: string, action: 'block' | 'unblock' | null }
/** What staff read about it; null when there is nothing to say (no photos yet, or customers do not see the photos). */
export function notice(o: DayOrder, waiting: Waiting[], lang: Lang, now = Date.now()): Notice | null {
  const es = lang === 'es'
  if (!o.customer_visible || o.gone || o.cancelled) return null
  const mine = waiting.filter((w) => w.order_id === o.order_id && !w.removed && w.state !== 'refused')
  const told = o.boxes.filter((b) => b.told_at)
  if (o.boxes.length && told.length === o.boxes.length) return { kind: 'told', action: null, text: `${es ? 'Cliente avisado' : 'Customer told'}, ${clock(told.map((b) => b.told_at!).sort().at(-1)!, lang, new Date(now))}` }
  const part = told.length ? (es ? `Cliente avisado de ${told.length} de ${o.boxes.length} cajas. ` : `Customer told about ${told.length} of ${o.boxes.length} boxes. `) : ''
  if (!o.messages_on) return null // nobody is told yet: nothing about it anywhere
  if (openHolds(o).length) return { kind: 'hold', action: null, text: part + (es ? 'No se le avisa al cliente mientras se revisa' : 'The customer is not told while this is checked') }
  if (o.blocked) return { kind: 'blocked', action: 'unblock', text: part + (es ? 'No se le avisará al cliente' : 'The customer will not be told') }
  if (!mine.length && !o.unassigned && !o.boxes.some((b) => b.photos)) return null
  const say = (kind: Notice['kind'], a: string, b: string): Notice => ({ kind, action: 'block', text: part + (es ? a : b) })
  if (!o.boxes.length) return say('missing', 'Se le avisará cuando la orden tenga su caja registrada', 'The customer is told once the box is registered')
  if (neededRows(o, waiting).some((r) => !r.done)) return say('missing', o.boxes.length === 1 ? 'Se le avisará cuando la caja esté lista' : 'Se le avisará cuando todas las cajas estén listas', o.boxes.length === 1 ? 'The customer is told once the box is done' : 'The customer is told once every box is done')
  if (o.boxes.some((b) => !b.visible && !mine.some((w) => w.box_number === b.number))) return say('missing', 'Se le avisará cuando haya una foto que pueda ver', 'The customer is told once there is a photo they can see')
  if (mine.length || !(o.notify_at || o.ready_at)) return say('later', `Se le avisará ${NOTICE_MIN} min después de terminar`, `The customer is told ${NOTICE_MIN} min after it is finished`)
  const at = o.notify_at ? Date.parse(o.notify_at) : Date.parse(o.ready_at!) + NOTICE_MIN * 60_000
  if (at > now) return say('at', `Se le avisará a las ${clock(at, lang, new Date(now))}`, `The customer is told at ${clock(at, lang, new Date(now))}`)
  return now - at < 2 * 3_600_000 ? say('soon', 'Se le avisará en unos minutos', 'The customer is told in a few minutes') : say('late', 'Todavía no se le avisa al cliente', 'The customer has not been told yet')
}

// ---- "No se puede enviar": our own flag, never a verdict -------------------------------------
export const REASONS = [
  { key: 'liquidos', es: 'Líquidos o aerosoles', en: 'Liquids or aerosols' }, { key: 'baterias', es: 'Baterías', en: 'Batteries' }, { key: 'medicinas', es: 'Medicinas o suplementos', en: 'Medicine or supplements' },
  { key: 'alimentos', es: 'Alimentos o plantas', en: 'Food or plants' }, { key: 'armas', es: 'Armas o réplicas', en: 'Weapons or replicas' }, { key: 'falsificado', es: 'Falsificado', en: 'Counterfeit' }, { key: 'otro', es: 'Otro', en: 'Other' },
] as const
export const reasonText = (key: string, lang: Lang) => REASONS.find((r) => r.key === key)?.[lang] || key
export const RESOLUTIONS = [
  { key: 'enviar', es: 'Sí se envía', en: 'It ships' }, { key: 'devolver', es: 'Se devuelve', en: 'It is returned' },
  { key: 'retirado', es: 'Se retiró de la caja', en: 'Taken out of the box' },
] as const
export const resolutionText = (key: string | null, lang: Lang) => RESOLUTIONS.find((r) => r.key === key)?.[lang] || (lang === 'es' ? 'Resuelto' : 'Resolved')

// ---- words -----------------------------------------------------------------------------------
/** The box has to be named: the order has several, or this phone does not know how many. */
export const namesBox = (o: Pick<DayOrder, 'boxes' | 'partial' | 'total'>) => (o.partial ? o.total !== 1 : o.boxes.length > 1)
export const boxTotal = (o: Pick<DayOrder, 'boxes' | 'partial' | 'total'>) => (o.partial ? o.total || 0 : o.boxes.length)
/** "Caja 2 de 3". One box: just "Caja" (there is nothing to choose). No box: "Sin caja asignada". */
export function boxTitle(number: number | null, total: number, lang: Lang): string {
  if (number == null) return total ? (lang === 'es' ? 'Sin caja asignada' : 'No box assigned') : (lang === 'es' ? 'Caja sin registrar' : 'Box not registered yet')
  if (total === 1 && number === 1) return lang === 'es' ? 'Caja' : 'Box'
  return number > total ? (lang === 'es' ? `Caja ${number}` : `Box ${number}`) : lang === 'es' ? `Caja ${number} de ${total}` : `Box ${number} of ${total}`
}
/** Which of the boxes it is, by its size: "Large"; with its measures when two are called the same. */
export function sizeOf(o: Pick<DayOrder, 'boxes'>, number: number | null): string {
  const name = (label: string | null) => String(label || '').replace(/ [\d.]+x[\d.]+x[\d.]+$/, '')
  const label = o.boxes.find((b) => b.number === number)?.label || ''
  return o.boxes.some((b) => b.label !== label && name(b.label) === name(label)) ? label : name(label)
}
/** "Sandra": how the person is called while packing. */
export const firstName = (customer: string) => String(customer || '').trim().split(/\s+/)[0]
/** "Siguiente: Sandra, caja 2" */
export const nextText = (o: Pick<DayOrder, 'boxes' | 'partial' | 'total' | 'customer'>, number: number | null, lang: Lang) => `${lang === 'es' ? 'Siguiente' : 'Next'}: ${firstName(o.customer)}${namesBox(o) && number != null ? `, ${lang === 'es' ? 'caja' : 'box'} ${number}` : ''}`
/** Customers with more than one order on the list: only then its number is needed to tell them apart. */
export const withTwins = <T extends DayOrder>(orders: T[], all: DayOrder[] = orders): (T & { twin?: boolean })[] => orders.map((o) => (all.some((x) => x.order_id !== o.order_id && x.customer === o.customer) ? { ...o, twin: true } : o))
export const photosText = (n: number, lang: Lang) => (lang === 'es' ? `${n} ${n === 1 ? 'foto' : 'fotos'}` : `${n} ${n === 1 ? 'photo' : 'photos'}`)
export const progressText = (p: { missing: number }, lang: Lang) => (!p.missing ? (lang === 'es' ? 'Todas las cajas listas' : 'All boxes done') : lang === 'es' ? `${p.missing === 1 ? 'Falta' : 'Faltan'} ${p.missing} ${p.missing === 1 ? 'caja' : 'cajas'}` : `${p.missing} ${p.missing === 1 ? 'box' : 'boxes'} to go`)
/** Why nobody packs this order any more; null: it is alive. */
export const goneText = (o: DayOrder, lang: Lang) => (o.gone ? (lang === 'es' ? 'Orden borrada' : 'Order deleted') : o.cancelled ? (lang === 'es' ? 'Orden cancelada' : 'Order cancelled') : '')
/** The small mark on the shipping screens; null: nothing missing. */
export function markText(o: DayOrder, lang: Lang): string | null {
  const p = progress([o])
  if (openHolds(o).length) return lang === 'es' ? 'Revisar caja' : 'Check box'
  if (!p.missing) return null
  if (o.boxes.some((b) => b.photos) && p.total === 1) return lang === 'es' ? 'Fotos sin terminar' : 'Photos not finished'
  if (p.missing === p.total && !o.boxes.some((b) => b.photos)) return lang === 'es' ? 'Sin fotos' : 'No photos'
  return lang === 'es' ? `Faltan fotos: ${p.missing} de ${p.total}` : `Photos missing: ${p.missing} of ${p.total}`
}
/** The same for one line of the boxes list (an order_boxes row, which can be several equal boxes): only what is about that box. */
export function boxMark(o: DayOrder, boxId: number, lang: Lang): { text: string, red: boolean } | null {
  const own = o.boxes.filter((b) => b.box_id === boxId)
  if (openHolds(o).some((h) => own.some((b) => b.number === h.box_number))) return { text: lang === 'es' ? 'Revisar caja' : 'Check box', red: true }
  const text = own.length ? markText({ ...o, boxes: own, holds: [] }, lang) : null
  return text ? { text, red: false } : null
}
/** For the customer's WhatsApp. It says what the photos are: what we put in, before closing. Never that everything shows. */
export function shareMessage({ customer, order_number, number, total, photos }: { customer: string, order_number: string, number: number | null, total: number, photos: number }, lang: Lang): string {
  const name = String(customer || '').trim().split(/\s+/)[0]
  if (lang === 'es') {
    const which = number != null && total > 1 ? `tu caja ${number} de ${total}` : total > 1 ? 'tus cajas' : 'tu caja'
    return `Hola${name ? ` ${name}` : ''}, ${photos === 1 ? 'esta es la foto' : 'estas son las fotos'} de lo que pusimos en ${which} antes de cerrar${total > 1 && number == null ? 'las' : 'la'}. Orden ${order_number}. Boxly`
  }
  const which = number != null && total > 1 ? `your box ${number} of ${total}` : total > 1 ? 'your boxes' : 'your box'
  return `Hi${name ? ` ${name}` : ''}, ${photos === 1 ? 'this is the photo' : 'these are the photos'} of what we put in ${which} before closing ${total > 1 && number == null ? 'them' : 'it'}. Order ${order_number}. Boxly`
}
export const fileName = (order_number: string, number: number | null, i: number, mime = 'image/jpeg') => `boxly-${String(order_number).replace(/[^\w-]+/g, '-')}${number != null ? `-caja-${number}` : ''}-${i + 1}.${({ 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heic' } as Record<string, string>)[mime] || 'jpg'}`

/** The API's own words when it refused (they are written for people), else ours. */
export function errorText(e: any, lang: Lang): string {
  const d = e?.response?._data ?? e?.data
  const first = d?.errors && Object.values(d.errors).flat()[0]
  const said = first || d?.message
  const status = e?.response?.status ?? e?.statusCode ?? e?.status
  if (status == null) return lang === 'es' ? 'Sin conexión. Intenta de nuevo.' : 'No connection. Try again.'
  if (status < 500 && said && typeof said === 'string') return said
  return lang === 'es' ? 'No se pudo. Intenta de nuevo.' : 'It did not work. Try again.'
}

// ---- the order page and the viewer: photos of the server + this phone's, per box ------------
/** The packed box first, then its things as they were taken: the same order as the API's, for the staff and the customer. */
const inOrder = (photos: Photo[]) => [...photos.filter((p) => p.kind === 'packed'), ...photos.filter((p) => p.kind !== 'packed')]
export type Group = { number: number | null, label: string | null, photos: Photo[] }
export function photoGroups(res: any, waiting: Waiting[] = [], orderId = 0): Group[] {
  const boxes: Group[] = list(res?.boxes).map((b: any) => ({ number: Number(b.number), label: b.label || null, photos: list(b.photos) })).sort((a, b) => a.number! - b.number!)
  const mine = waiting.filter((w) => w.order_id === orderId && !w.removed)
  const asPhoto = (w: Waiting): Photo => ({ id: w.id, client_id: w.id, kind: w.kind || null, url: w.thumb, thumb_url: w.thumb, taken_at: (w as any).taken_at || new Date(w.at).toISOString(), created_at: null, by: (w as any).user_name || null, note: null, local: true, state: w.state })
  // one taken again shows in the place of the old one, which the API keeps until it has the new one
  const withMine = (photos: Photo[], here: Waiting[]) => here.reduce((all, w) => {
    const i = w.replaces ? all.findIndex((p) => p.id === w.replaces || p.client_id === w.replaces) : -1
    return i < 0 ? [...all, asPhoto(w)] : [...all.slice(0, i), ...(w.state === 'refused' ? [all[i]] : []), asPhoto(w), ...all.slice(i + 1)]
  }, photos)
  const groups = boxes.map((g) => ({ ...g, photos: inOrder(withMine(g.photos, mine.filter((w) => w.box_number === g.number))) }))
  // to be checked first: those nobody has put in the right box yet
  const loose = inOrder(withMine(list(res?.unassigned), mine.filter((w) => w.box_number == null || !boxes.some((b) => b.number === w.box_number))))
  if (loose.length || !boxes.length) groups.push({ number: null, label: null, photos: loose })
  return groups
}

/** The same photo on this phone and on the API. */
export const photoKey = (p: Pick<Photo, 'id' | 'client_id'>) => String(p.client_id || p.id)

/** "Fotos anteriores": the ones that were taken again, with the box each is in now. */
export const replacedPhotos = (res: any): (Photo & { box_number: number | null })[] => list(res?.replaced).map((p) => ({ ...p, box_number: list(res?.boxes).some((b) => Number(b.number) === p.box_number) ? p.box_number : null }))

/** The order page's answer with a photo the API just saved, so it never blinks out between "on this phone" and the next read. */
export function withSent(res: any, photo: any, orderId: number): any {
  if (!res || !photo?.url || Number(photo.order_id ?? orderId) !== orderId || photo.deleted || photo.deleted_at) return res
  const boxes = list(res.boxes)
  if ([...boxes.flatMap((b) => list(b.photos)), ...list(res.unassigned)].some((p) => p.id === photo.id)) return res
  const at = boxes.findIndex((b) => Number(b.number) === photo.box_number)
  // taken again: in the place of the old one
  const old = photo.retake?.done ? photo.retake.of : null
  const put = (photos: any[], here: boolean) => (here && !photos.some((p) => p.id === old) ? [...photos, photo] : photos.flatMap((p) => (p.id !== old ? [p] : here ? [photo] : [])))
  return { ...res, unassigned: put(list(res.unassigned), at < 0), boxes: boxes.map((b, i) => ({ ...b, photos: put(list(b.photos), i === at) })) }
}

/** The customer's page: only boxes that have photos for them. The API leaves out hidden, unassigned and unchecked ones; this never shows them either. */
export const customerGroups = (res: any): Group[] => list(res?.boxes)
  .map((b: any) => ({ number: Number(b.number), label: b.label || null, photos: list(b.photos).filter((p) => shown(p) && (p.url || p.thumb_url)) })).filter((g) => g.photos.length).sort((a, b) => a.number! - b.number!)

// ---- photo files -------------------------------------------------------------------------------
export const MAX_SIDE = 3000
export const PREVIEW_SIDE = 2000
export const MAX_BYTES = 4 * 1024 * 1024
export const LIMIT_BYTES = 25 * 1024 * 1024 // the API's own limit
export const HEIC = /^image\/hei[cf]/i
export const mimeOf = (f: { type?: string, name?: string }) => (f.type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', mp4: 'video/mp4', mov: 'video/quicktime' } as Record<string, string>)[String(f.name).split('.').pop()!.toLowerCase()] || '').toLowerCase()
/** The photo goes as it was taken, unless it is too big for a weak signal. Never enlarged. */
export function photoPlan({ mime, size, width, height }: { mime: string, size: number, width: number, height: number }): { keep: true, preview?: { width: number, height: number } } | { keep: false, width: number, height: number } {
  const long = Math.max(width, height)
  const fit = (side: number) => { const s = Math.min(1, side / long); return { width: Math.round(width * s), height: Math.round(height * s) } }
  // an iPhone's own format is small already: the original goes untouched, with a JPEG every browser can show
  if (HEIC.test(mime) && size <= MAX_BYTES) return { keep: true, preview: fit(PREVIEW_SIDE) }
  if (long <= MAX_SIDE && size <= MAX_BYTES && ['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return { keep: true }
  return { keep: false, ...fit(MAX_SIDE) }
}
/** When a picked photo was really taken, from its own EXIF (JPEG or HEIC); null when it does not say (screenshots, WhatsApp). */
export function exifTakenAt(bytes: ArrayBuffer): string | null {
  const v = new DataView(bytes)
  const end = Math.min(v.byteLength - 14, 2_000_000)
  for (let i = 0; i < end; i++) {
    // "Exif\0\0" and then "II" or "MM"
    if (v.getUint32(i) !== 0x45786966 || v.getUint16(i + 4) !== 0) continue
    const t = i + 6, le = v.getUint16(t) === 0x4949
    if (!le && v.getUint16(t) !== 0x4D4D) continue
    try {
      const u16 = (o: number) => v.getUint16(t + o, le), u32 = (o: number) => v.getUint32(t + o, le)
      const text = (o: number, n: number) => { let s = ''; for (let k = 0; k < n; k++) { const c = v.getUint8(t + o + k); if (c) s += String.fromCharCode(c) } return s }
      const find = (ifd: number, tag: number) => { for (let k = 0, n = u16(ifd); k < n; k++) if (u16(ifd + 2 + k * 12) === tag) return ifd + 2 + k * 12; return 0 }
      const sub = find(u32(4), 0x8769)
      const ifd = sub && u32(sub + 8)
      const at = ifd && find(ifd, 0x9003)
      if (!at) return null
      const m = text(u32(at + 8), 19).match(/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)$/)
      if (!m) return null
      const zone = find(ifd, 0x9011) // OffsetTimeOriginal: "-08:00" (iPhones write it)
      const off = zone ? text(u32(zone + 8), 6) : ''
      const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}${/^[+-]\d\d:\d\d$/.test(off) ? off : ''}`)
      return Number.isNaN(d.getTime()) ? null : d.toISOString()
    } catch { return null }
  }
  return null
}

// The photo storage does not let other sites read its files, and sharing needs the file itself: read it through our own site
// (nuxt.config proxy). The signature in the address still decides who may see it.
export const SPACES_HOST = 'https://envioscomercialestj.sfo3.digitaloceanspaces.com/box-photos/'
export const fileSrc = (url: string) => (url.startsWith(SPACES_HOST) ? `/box-photo-files/${url.slice(SPACES_HOST.length)}` : url)
