/**
 * "Cuadre del buzón": what the PO box announced and charged, against what San Diego scanned, one chapter per pickup.
 * The API decides what matches (App\Services\MailboxReconciler); this file only decides how it reads on the screen:
 * the verdict in words, which list a row goes in, the reasons a person can give. No Vue here, so the test runs it as it is.
 */
import { WAREHOUSE_TZ, addDays, startOfWarehouseDay, warehouseDay } from './warehouseTime.ts'

type Lang = 'es' | 'en'
type Tone = 'red' | 'amber' | 'green' | 'gray'
type RowStatus = 'matched' | 'probable' | 'missing' | 'unannounced' | 'late' | 'duplicate_notice' | 'unreadable_notice'
  | 'unreadable_scan' | 'resolved' | 'recent' | 'waiting'
type Reason = 'found' | 'not_ours' | 'returned' | 'with_po_box' | 'lost' | 'duplicate' | 'other'
type Pickup = { id: number, picked_up_at: string, charged_count: number | null, charged_amount_cents: number | null, note: string | null, source: string }
type Counts = { announced: number, charged: number | null, scanned: number, matched: number, missing: number, unannounced: number,
  probable: number, late: number, duplicate: number, unreadable: number, resolved: number }
type Chapter = { key: string, state: 'open' | 'to_scan' | 'closed', level: 'red' | 'amber' | 'ok' | 'pending' | 'no_data', mode: 'tracking' | 'counts',
  from: string | null, to: string | null, first_scan_at: string | null, last_scan_at: string | null, scanned_by: string | null, pickups: Pickup[], counts: Counts }
type Row = { id: string, status: RowStatus, tracking: string | null, carrier: string | null, recipient_name: string | null, image_url: string | null,
  notice: { id: number, received_at: string, text: string | null } | null, scan: { id: number, created_at: string } | null, late_chapter: string | null,
  resolution: { id: number, reason: Reason, note: string | null, by: string | null, at: string } | null, chapter_key: string }
type SegmentKey = 'missing' | 'review' | 'unannounced' | 'done' | 'waiting' | 'notices' | 'scans'

const isEs = (l: Lang) => l === 'es'
const pk = (n: number, l: Lang) => `${n} ${isEs(l) ? (n === 1 ? 'paquete' : 'paquetes') : (n === 1 ? 'package' : 'packages')}`

// ---- tracking numbers -------------------------------------------------------------------------

/** The end of the number is what people compare between two labels: the last 6 (the last 4 of a short number). */
export function splitTracking(tracking: string | null | undefined): { head: string, tail: string } {
  const s = String(tracking || '')
  const n = s.length >= 12 ? 6 : 4
  return s.length <= n ? { head: '', tail: s } : { head: s.slice(0, -n), tail: s.slice(-n) }
}

const alnum = (s: string | null | undefined) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
export const MIN_SEARCH = 3
/** Does this row carry these digits? Spaces and dashes never matter. */
export function hasDigits(row: Pick<Row, 'tracking'>, query: string): boolean {
  const q = alnum(query)
  return q.length >= MIN_SEARCH && alnum(row.tracking).includes(q)
}
export const searchReady = (query: string) => alnum(query).length >= MIN_SEARCH

const CARRIERS: Record<string, string> = { ups: 'UPS', usps: 'USPS', fedex: 'FedEx', dhl: 'DHL', amazon: 'Amazon', ontrac: 'OnTrac', lasership: 'LaserShip', uniuni: 'UniUni', gofo: 'GOFO', speedx: 'SpeedX' }
export const carrierName = (c: string | null | undefined) => (c ? CARRIERS[c.toLowerCase()] || c : '')

// ---- the chapter in words ---------------------------------------------------------------------

/** Rows of this chapter cannot be called missing or unannounced: the notices had no numbers, or there were none yet. */
export const totalsOnly = (c: Pick<Chapter, 'mode' | 'level'> | null | undefined) => !!c && (c.mode === 'counts' || c.level === 'no_data')
/** Older than the first notice we have: the 0 announced says nothing about the PO box. */
export const noNotices = (c: Pick<Chapter, 'mode' | 'level' | 'counts'>) => c.level === 'no_data' || (c.mode === 'counts' && c.counts.announced === 0)
/** Picked up, and still inside the time San Diego has to scan it: what is not scanned is not missing yet. */
export const stillToScan = (c: Pick<Chapter, 'state' | 'level'> | null | undefined) => !!c && c.state === 'to_scan' && c.level === 'pending'

/** The moment a chapter is named after: the (last) registered pickup, else the first scan. */
export const chapterTime = (c: Pick<Chapter, 'pickups' | 'first_scan_at' | 'to' | 'from'>): string | null => {
  const last = [...(c.pickups || [])].sort((a, b) => Date.parse(a.picked_up_at) - Date.parse(b.picked_up_at)).pop()
  return last?.picked_up_at ?? c.first_scan_at ?? c.to ?? c.from
}

type Verdict = { tone: Tone, title: string, facts: string[] }
export function verdict(c: Chapter, lang: Lang): Verdict {
  const es = isEs(lang)
  const n = c.counts
  const gap = n.charged == null ? 0 : n.charged - n.scanned
  if (c.state === 'open') {
    return { tone: 'gray', title: es ? 'Esperando la próxima recolección' : 'Waiting for the next pickup',
      facts: [n.announced ? (es ? `${pk(n.announced, lang)} ${n.announced === 1 ? 'avisado' : 'avisados'} desde la última.` : `${pk(n.announced, lang)} announced since the last one.`)
        : (es ? 'Todavía no avisan de ningún paquete.' : 'No packages announced yet.')] }
  }
  if (stillToScan(c)) {
    return { tone: 'gray', title: es ? 'Falta escanear esta recolección' : 'This pickup is not scanned yet',
      facts: [es ? 'El resultado sale en cuanto se escaneen los paquetes.' : 'The result shows as soon as the packages are scanned.'] }
  }
  if (c.level === 'no_data') {
    return { tone: 'gray', title: es ? 'Sin avisos para comparar' : 'No notices to compare',
      facts: [es ? 'Esta recolección es anterior al primer aviso que tenemos.' : 'This pickup is older than the first notice we have.'] }
  }

  const facts: string[] = []
  const totals = totalsOnly(c)
  if (!totals && n.missing > 0) facts.push(es ? `${n.missing === 1 ? 'Falta' : 'Faltan'} ${pk(n.missing, lang)}` : `${pk(n.missing, lang)} missing`)
  if (c.state === 'to_scan') facts.push(es ? 'No se ha escaneado ningún paquete' : 'No package has been scanned')
  if (gap > 0) facts.push(es ? `Cobraron ${gap} más de los que escaneamos` : `Charged for ${gap} more than we scanned`)
  if (!totals && n.probable > 0) facts.push(es ? `${pk(n.probable, lang)} por confirmar` : `${pk(n.probable, lang)} to confirm`)
  if (!totals && n.unannounced > 0) facts.push(es ? `${pk(n.unannounced, lang)} sin aviso` : `${pk(n.unannounced, lang)} not announced`)
  if (!totals && n.unreadable > 0) facts.push(es ? `${pk(n.unreadable, lang)} sin número de rastreo` : `${pk(n.unreadable, lang)} without a tracking number`)
  if (gap < 0) facts.push(es ? `Cobraron ${-gap} menos de los que escaneamos` : `Charged for ${-gap} fewer than we scanned`)
  if (c.level === 'ok') {
    // late, repeated, settled or maybe-next packages: the totals differ and nothing is wrong
    return { tone: 'green', title: es ? 'Todo cuadra' : 'Everything adds up', facts: n.announced !== n.scanned ? [es ? 'Las diferencias ya tienen explicación.' : 'The differences are already explained.'] : [] }
  }
  if (n.announced !== n.scanned && !noNotices(c) && (totals || !facts.length)) {
    const d = n.announced - n.scanned
    facts.push(es ? `Avisaron de ${Math.abs(d)} ${d > 0 ? 'más' : 'menos'} de los que escaneamos` : `Announced ${Math.abs(d)} ${d > 0 ? 'more' : 'fewer'} than we scanned`)
  }

  const [title, ...rest] = facts
  return { tone: c.level === 'red' ? 'red' : 'amber', title: title || (es ? 'Hay algo por revisar' : 'Something to check'), facts: rest }
}

/** The result in one phrase, for the history table and the label-scans card. */
export function shortVerdict(c: Chapter, lang: Lang): { tone: Tone, text: string } {
  const v = verdict(c, lang)
  return { tone: v.tone, text: v.title }
}

/** The difference under Avisados / Cobrados, always against what was scanned. null: nothing to compare (yet). */
export function difference(value: number | null, c: Chapter): number | null {
  if (value == null || c.state !== 'closed' && c.level !== 'red' && c.level !== 'amber' || c.level === 'no_data') return null
  return value - c.counts.scanned
}

// ---- the checklist ----------------------------------------------------------------------------

export function segmentOf(row: Row, c: Chapter | null): SegmentKey {
  if (c && (c.state === 'open' || stillToScan(c)) && !['resolved', 'late', 'duplicate_notice'].includes(row.status)) return 'waiting'
  if (c && totalsOnly(c)) {
    if (row.status === 'probable') return 'review'
    return row.scan ? 'scans' : 'notices'
  }
  switch (row.status) {
    case 'missing': return 'missing'
    case 'unannounced': return 'unannounced'
    case 'probable': case 'unreadable_notice': case 'unreadable_scan': case 'recent': return 'review'
    case 'waiting': return 'waiting'
    default: return 'done'
  }
}

const later = (r: Row) => (r.status === 'recent' ? 1 : 0) // "maybe in the next pickup" can wait: under what needs an answer
const rowTime = (r: Row) => Date.parse(r.notice?.received_at || r.scan?.created_at || '') || 0
type Segment = { key: SegmentKey, rows: Row[] }
/** The lists to show, in reading order. The three everybody knows are always there; the others only when they hold something. */
export function segments(rows: Row[], c: Chapter): Segment[] {
  const by = new Map<SegmentKey, Row[]>()
  for (const r of rows) { const k = segmentOf(r, c); by.set(k, [...(by.get(k) || []), r]) }
  const always: SegmentKey[] = c.state === 'open' || stillToScan(c) ? ['waiting'] : totalsOnly(c) ? ['notices', 'scans'] : ['missing', 'unannounced', 'done']
  const order: SegmentKey[] = ['missing', 'waiting', 'review', 'unannounced', 'notices', 'scans', 'done']
  return order.filter((k) => always.includes(k) || by.has(k))
    .map((key) => ({ key, rows: (by.get(key) || []).sort((a, b) => later(a) - later(b) || rowTime(a) - rowTime(b) || a.id.localeCompare(b.id)) }))
}
/** The list to open on: the first one with something to do, else the finished ones. */
export function firstSegment(list: Segment[]): SegmentKey {
  const todo = list.find((s) => s.rows.length && ['missing', 'review', 'unannounced', 'waiting'].includes(s.key))
  return (todo || list.find((s) => s.rows.length) || list[0]).key
}

export function segmentLabel(k: SegmentKey, lang: Lang, c: Chapter | null = null): string {
  if (k === 'waiting' && c && c.state !== 'open') return isEs(lang) ? 'Por escanear' : 'To scan'
  const L: Record<SegmentKey, [string, string]> = { missing: ['Faltan', 'Missing'], review: ['Por revisar', 'To check'], unannounced: ['Sin aviso', 'No notice'],
    done: ['Listos', 'Done'], waiting: ['Por recoger', 'To pick up'], notices: ['Avisos', 'Notices'], scans: ['Escaneados', 'Scanned'] }
  return L[k][isEs(lang) ? 0 : 1]
}

/** A row's own status: a word and a colour (the screen adds the icon). */
export function rowStatus(row: Row, lang: Lang, c: Chapter | null = null): { tone: Tone, text: string } {
  const es = isEs(lang)
  if (row.status === 'resolved') return { tone: 'green', text: row.resolution ? reasonLabel(row.resolution.reason, row, lang) : (es ? 'Resuelto' : 'Resolved') }
  if (c && (c.state === 'open' || stillToScan(c)) && (row.status === 'waiting' || row.status === 'missing')) {
    return { tone: 'gray', text: c.state === 'open' ? (es ? 'Por recoger' : 'To pick up') : (es ? 'Por escanear' : 'To scan') }
  }
  if (totalsOnly(c) && !['probable', 'matched', 'late', 'duplicate_notice'].includes(row.status)) {
    return { tone: 'gray', text: row.scan ? (es ? 'Escaneado' : 'Scanned') : row.tracking ? (es ? 'Avisado' : 'Announced') : (es ? 'Aviso sin número' : 'Notice, no number') }
  }
  switch (row.status) {
    case 'missing': return { tone: 'red', text: es ? 'Falta' : 'Missing' }
    case 'unannounced': return { tone: 'amber', text: es ? 'Sin aviso' : 'No notice' }
    case 'probable': return { tone: 'amber', text: es ? 'Por confirmar' : 'To confirm' }
    case 'unreadable_notice': return { tone: 'amber', text: es ? 'Aviso sin número' : 'Notice, no number' }
    case 'unreadable_scan': return { tone: 'amber', text: es ? 'Etiqueta sin número' : 'Label, no number' }
    case 'recent': return { tone: 'gray', text: es ? 'Quizá en la próxima' : 'Maybe next pickup' }
    case 'waiting': return { tone: 'gray', text: es ? 'Por recoger' : 'To pick up' }
    case 'late': return { tone: 'green', text: es ? 'Llegó después' : 'Arrived later' }
    case 'duplicate_notice': return { tone: 'green', text: es ? 'Aviso repetido' : 'Repeated notice' }
    default: return { tone: 'green', text: es ? 'Listo' : 'Done' }
  }
}

/** One line that says what the status means, for the row's sheet. */
export function rowHelp(row: Row, lang: Lang, c: Chapter | null = null): string {
  const es = isEs(lang)
  if (totalsOnly(c) && !['probable', 'late', 'duplicate_notice'].includes(row.status)) return ''
  switch (row.status) {
    case 'missing': return stillToScan(c) ? '' : es ? 'El buzón avisó que lo recibió, pero no lo hemos escaneado.' : 'The PO box said it received it, but we have not scanned it.'
    case 'unannounced': return es ? 'Lo escaneamos, pero el buzón nunca avisó.' : 'We scanned it, but the PO box never announced it.'
    case 'probable': return es ? 'El aviso y la etiqueta terminan igual, pero no son idénticos. Compara el número con la foto.' : 'The notice and the label end the same, but are not identical. Compare the number with the photo.'
    case 'unreadable_notice': return es ? 'El aviso llegó sin número, no se puede comparar solo.' : 'The notice came without a number, so it cannot be compared.'
    case 'unreadable_scan': return es ? 'No se leyó el número de la etiqueta. Corrígelo en Escaneo de etiquetas.' : 'The label number was not read. Fix it in Label scans.'
    case 'recent': return es ? 'Avisaron poco antes de la recolección: puede venir en la próxima.' : 'Announced just before the pickup: it may come in the next one.'
    case 'late': return es ? 'No venía en esta recolección, pero ya se escaneó en otra.' : 'It was not in this pickup, but it was scanned in another one.'
    case 'duplicate_notice': return es ? 'El buzón avisó dos veces del mismo número.' : 'The PO box announced the same number twice.'
    default: return ''
  }
}

// ---- a person settles a row -------------------------------------------------------------------

export function reasonLabel(reason: Reason, row: Pick<Row, 'scan' | 'notice'>, lang: Lang): string {
  const es = isEs(lang)
  const scanned = !!row.scan
  switch (reason) {
    case 'found': return scanned ? (row.notice ? (es ? 'Es el mismo paquete' : 'Same package') : (es ? 'Es nuestro, está bien' : 'It is ours, all good')) : (es ? 'Ya apareció' : 'Found')
    case 'with_po_box': return es ? 'Lo tiene el buzón' : 'The PO box has it'
    case 'returned': return es ? 'Devuelto' : 'Returned'
    case 'not_ours': return es ? 'No es nuestro' : 'Not ours'
    case 'duplicate': return scanned ? (es ? 'Escaneado dos veces' : 'Scanned twice') : (es ? 'Aviso repetido' : 'Repeated notice')
    case 'lost': return es ? 'Perdido' : 'Lost'
    default: return es ? 'Otro motivo' : 'Other reason'
  }
}

/** The reasons that make sense for a row, the likeliest first. Empty: there is nothing to settle. */
export function reasonsFor(row: Row, c: Chapter | null = null): Reason[] {
  if (c && (c.state === 'open' || stillToScan(c) || c.level === 'no_data')) return []
  // totals only: a settled row still explains one package of the difference
  if (row.status === 'waiting') return row.scan ? ['found', 'not_ours', 'duplicate', 'returned', 'other'] : ['found', 'with_po_box', 'returned', 'not_ours', 'duplicate', 'lost', 'other']
  switch (row.status) {
    case 'missing': case 'recent': return ['found', 'with_po_box', 'returned', 'not_ours', 'duplicate', 'lost', 'other']
    case 'unannounced': return ['found', 'not_ours', 'duplicate', 'returned', 'other']
    case 'probable': return ['found'] // "not the same one" has no reason: settling it would hide a package that is still missing
    case 'unreadable_notice': return ['found', 'duplicate', 'not_ours', 'other']
    case 'unreadable_scan': return ['found', 'not_ours', 'duplicate', 'other']
    default: return []
  }
}

/** What a resolution is saved on: a pair (or a lone scan) on its scan, a lone notice on its notice. Exactly one of the two. */
export function resolutionTarget(row: Row): { notice_id: number } | { label_scan_id: number } {
  return row.scan ? { label_scan_id: row.scan.id } : { notice_id: row.notice!.id }
}

// ---- dates: always San Diego time -------------------------------------------------------------

const loc = (l: Lang) => (isEs(l) ? 'es-MX' : 'en-US')
const fmt = (iso: string, l: Lang, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(loc(l), { timeZone: WAREHOUSE_TZ, ...o }).format(new Date(iso)).replace(/[\u00a0\u202f]/g, ' ')
export const timeText = (iso: string, l: Lang) => fmt(iso, l, { hour: 'numeric', minute: '2-digit', hour12: true })
export const dayText = (iso: string, l: Lang, weekday = false) => fmt(iso, l, { ...(weekday ? { weekday: 'short' } : {}), day: 'numeric', month: 'short' })
/** "hoy, 3:10 p.m." · "ayer, 9:02 a.m." · "27 dic, 3:10 p.m." */
export function whenText(iso: string | null | undefined, l: Lang, now = new Date()): string {
  if (!iso) return '—'
  const day = warehouseDay(new Date(iso)), today = warehouseDay(now)
  const d = day === today ? (isEs(l) ? 'hoy' : 'today') : day === addDays(today, -1) ? (isEs(l) ? 'ayer' : 'yesterday') : dayText(iso, l)
  return `${d}, ${timeText(iso, l)}`
}

/** UTC instant ↔ the value of a datetime-local field that shows San Diego time. */
export function toLocalField(iso: string | Date): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: WAREHOUSE_TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
export function fromLocalField(value: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(value || '')
  if (!m) return null
  let t = startOfWarehouseDay(m[1]).getTime() + (Number(m[2]) * 60 + Number(m[3])) * 60_000
  // on the two days a year the clock changes, midnight + hours is an hour off: correct it by what the field would show
  const shown = Date.parse(`${toLocalField(new Date(t))}:00Z`), wanted = Date.parse(`${m[1]}T${m[2]}:${m[3]}:00Z`)
  t += wanted - shown
  return new Date(t).toISOString()
}

/** The PO box has gone quiet: 3 days without a notice usually means the notices stopped arriving, not the packages. */
export const noticesStale = (iso: string | null | undefined, now = Date.now()) => !!iso && now - Date.parse(iso) > 3 * 86_400_000

// ---- the message for the PO box ---------------------------------------------------------------

/** Every missing number, ready to paste in WhatsApp. '' when no missing row has a number. */
export function missingMessage(rows: Row[], lang: Lang, pickupAt: string | null = null): string {
  const list = rows.filter((r) => r.status === 'missing' && r.tracking)
  if (!list.length) return ''
  const es = isEs(lang)
  const when = pickupAt ? (es ? ` de la recolección del ${dayText(pickupAt, lang)}` : ` from the ${dayText(pickupAt, lang)} pickup`) : ''
  const head = es ? `Hola, nos ${list.length === 1 ? 'falta' : 'faltan'} ${pk(list.length, lang)}${when}. Nos avisaron que llegaron, pero no los tenemos:`
    : `Hi, we are missing ${pk(list.length, lang)}${when}. You told us they arrived, but we do not have them:`
  const lines = list.map((r, i) => `${i + 1}. ${r.tracking}${r.carrier ? ` (${carrierName(r.carrier)})` : ''}${r.notice ? `, ${es ? 'avisado' : 'announced'} ${dayText(r.notice.received_at, lang)}` : ''}`)
  return [list.length === 1 ? head.replace('que llegaron, pero no los', 'que llegó, pero no lo').replace('they arrived, but we do not have them', 'it arrived, but we do not have it') : head,
    ...lines, es ? '¿Pueden revisar, por favor? Gracias.' : 'Could you please check? Thank you.'].join('\n')
}
