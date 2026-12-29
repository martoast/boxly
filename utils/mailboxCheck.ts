/**
 * "Cuadre del buzón": what the PO box announced and charged, against what San Diego scanned, one chapter per pickup.
 * The API decides what matches (App\Services\MailboxReconciler); this file only decides how it reads on the screen:
 * the verdict in words, which list a row goes in, the reasons a person can give. No Vue here, so the test runs it as it is.
 */
import { WAREHOUSE_TZ, addDays, startOfWarehouseDay, warehouseDay } from './warehouseTime.ts'

type Lang = 'es' | 'en'
type Tone = 'red' | 'amber' | 'green' | 'gray' | 'blue'
type RowStatus = 'matched' | 'probable' | 'missing' | 'unannounced' | 'late' | 'duplicate_notice' | 'unreadable_notice'
  | 'unreadable_scan' | 'duplicate_scan' | 'in_tijuana' | 'resolved' | 'recent' | 'waiting'
type Reason = 'found' | 'not_ours' | 'returned' | 'with_po_box' | 'lost' | 'duplicate' | 'other'
type Pickup = { id: number, picked_up_at: string, charged_count: number | null, charged_amount_cents: number | null,
  charged_derived?: number | null, gap_settled?: number | null, gap_note?: string | null, note: string | null, source: string,
  announced?: number, found?: number | null, missing?: string[], in_tijuana?: number } // announced since the receipt before; found: how many of those were scanned, when they have numbers
type Counts = { announced: number, charged: number | null, scanned: number, matched: number, missing: number, unannounced: number,
  probable: number, late: number, duplicate: number, unreadable: number, resolved: number, charged_gap?: number, receipts_missing?: number, in_tijuana?: number }
type Chapter = { key: string, state: 'open' | 'to_scan' | 'closed', level: 'red' | 'amber' | 'ok' | 'pending' | 'no_data', mode: 'tracking' | 'counts',
  from: string | null, to: string | null, first_scan_at: string | null, last_scan_at: string | null, scanned_by: string | null, pickups: Pickup[], counts: Counts,
  reasons?: string[] } // why it is not right, the worst first (the API's words)
type Row = { id: string, status: RowStatus, tracking: string | null, carrier: string | null, recipient_name: string | null, image_url: string | null,
  notice: { id: number, received_at: string, text: string | null, tracking?: string | null } | null, scan: { id: number, created_at: string, tracking?: string | null } | null, late_chapter: string | null,
  tijuana?: { id: number, created_at: string } | null, // San Diego did not scan it; Tijuana did
 
  resolution: { id: number, reason: Reason, note: string | null, by: string | null, at: string } | null, chapter_key: string }
type SegmentKey = 'missing' | 'review' | 'tijuana' | 'unannounced' | 'next' | 'done' | 'waiting' | 'notices' | 'scans'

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
export function hasDigits(row: Pick<Row, 'tracking'> & Partial<Pick<Row, 'notice' | 'scan'>>, query: string): boolean {
  const q = alnum(query)
  return q.length >= MIN_SEARCH && [row.tracking, row.notice?.tracking, row.scan?.tracking].some((n) => alnum(n).includes(q))
}

type Piece = { text: string, differs: boolean }
/** Two numbers to compare by eye, lined up at the end (where a label is read): each one in pieces, the ones that differ marked. */
export function compareNumbers(a: string, b: string): [Piece[], Piece[]] {
  const pieces = (x: string, y: string) => [...x].reduce((out: Piece[], ch, i) => {
    const differs = ch !== y[y.length - x.length + i]
    const last = out.at(-1)
    if (last?.differs === differs) last.text += ch
    else out.push({ text: ch, differs })
    return out
  }, [])
  return [pieces(a, b), pieces(b, a)]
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

/** The receipt comes by email: still in its first day after the scans, or it never came. null: it is here, or nobody expects one. */
export const receiptState = (c: Pick<Chapter, 'reasons'> | null | undefined): 'waiting' | 'lost' | null =>
  c?.reasons?.includes('awaiting_receipt') ? 'waiting' : c?.reasons?.includes('no_receipt') ? 'lost' : null
/** Notices without numbers and no charge, from before the receipts came by email: nothing solid to compare with, neither right nor wrong. */
export const needsCharge = (c: Pick<Chapter, 'mode' | 'level' | 'state' | 'counts' | 'reasons'> | null | undefined) =>
  !!c && !receiptState(c) && c.state === 'closed' && c.mode === 'counts' && c.level !== 'no_data' && c.counts.charged == null

type Verdict = { tone: Tone, title: string, facts: string[] }
export function verdict(c: Chapter, lang: Lang): Verdict {
  const es = isEs(lang)
  const n = c.counts
  const over = chargeGap(c) // what a person explained is out of it
  const gap = n.charged == null ? 0 : n.charged - n.scanned
  if (c.state === 'open') {
    return { tone: 'gray', title: es ? 'Esperando la próxima recolección' : 'Waiting for the next pickup',
      facts: [n.announced ? (es ? `${pk(n.announced, lang)} ${n.announced === 1 ? 'avisado' : 'avisados'} desde la última.` : `${pk(n.announced, lang)} announced since the last one.`)
        : (es ? 'Todavía no avisan de ningún paquete.' : 'No packages announced yet.')] }
  }
  if (stillToScan(c) && n.scanned > 0) {
    const of = !noNotices(c) && n.announced >= n.scanned ? n.announced : null
    return { tone: 'gray', title: es ? 'Escaneando esta recolección' : 'Scanning this pickup',
      facts: [es ? `Van ${n.scanned}${of ? ` de ${of} avisados` : ''}. El resultado sale al terminar.` : `${n.scanned}${of ? ` of ${of} announced` : ''} so far. The result shows when it is done.`] }
  }
  if (stillToScan(c)) {
    return { tone: 'gray', title: es ? 'Falta escanear esta recolección' : 'This pickup is not scanned yet',
      facts: [es ? 'El resultado sale en cuanto se escaneen los paquetes.' : 'The result shows as soon as the packages are scanned.'] }
  }
  if (c.level === 'no_data') {
    return { tone: 'gray', title: es ? 'Sin avisos para comparar' : 'No notices to compare',
      facts: [es ? 'No tenemos todos los avisos de esta recolección.' : 'We do not have every notice of this pickup.'] }
  }

  if (needsCharge(c)) {
    return { tone: 'gray', title: es ? 'Falta el conteo cobrado' : 'Charged count needed',
      facts: [es ? 'Con el número del recibo sabemos si falta algún paquete.' : 'The number on the receipt tells us if a package is missing.'] }
  }

  const receipt = receiptState(c)
  const noReceipt = receiptLine(c, lang) && c.pickups.length > 1 ? receiptLine(c, lang) : es ? 'No sabemos cuántos paquetes cobraron.' : 'We do not know how many packages they charged for.'
  if (receipt === 'waiting' && c.level === 'pending') {
    return { tone: 'gray', title: es ? 'Esperando el recibo' : 'Waiting for the receipt',
      facts: [c.pickups.length > 1 ? noReceipt : es ? 'Llega solo, por correo. Con él sabemos si falta algún paquete.' : 'It arrives by itself, by email. It tells us if a package is missing.'] }
  }

  // what is wrong with single packages is only named when nothing bigger is: the lists under it count each kind
  const facts: string[] = []
  const totals = totalsOnly(c)
  if (receipt === 'lost' && c.level !== 'red') facts.push(es ? 'No llegó el recibo' : 'The receipt never came', noReceipt)
  if (!totals && n.missing > 0) facts.push(es ? `${n.missing === 1 ? 'Falta' : 'Faltan'} ${pk(n.missing, lang)}` : `${pk(n.missing, lang)} missing`)
  if (c.state === 'to_scan' && (c.reasons?.includes('not_scanned') ?? true)) facts.push(es ? 'No se ha escaneado ningún paquete' : 'No package has been scanned')
  const crossed = n.in_tijuana || 0 // nothing is missing for it, and San Diego has to know it did not scan it
  if (over > 0) facts.push(crossed ? (es ? `Cobraron ${over} más de los que llegaron` : `Charged for ${over} more than arrived`) : es ? `Cobraron ${over} más de los que escaneamos` : `Charged for ${over} more than we scanned`)
  const review = n.probable + n.unreadable // the "Por revisar" list
  if (!totals && !facts.length && review > 0) facts.push(es ? `${pk(review, lang)} por revisar` : `${pk(review, lang)} to check`)
  if (!totals && !facts.length && n.unannounced > 0) facts.push(es ? `${pk(n.unannounced, lang)} sin aviso` : `${pk(n.unannounced, lang)} not announced`)
  if (crossed && !facts.length) facts.push(es ? `${pk(crossed, lang)} ${crossed === 1 ? 'llegó' : 'llegaron'} a Tijuana` : `${pk(crossed, lang)} reached Tijuana`, es ? `No se ${crossed === 1 ? 'escaneó' : 'escanearon'} en San Diego.` : 'Not scanned in San Diego.')
  else if (crossed) facts.push(es ? `${pk(crossed, lang)} no se ${crossed === 1 ? 'escaneó' : 'escanearon'} en San Diego, pero ${crossed === 1 ? 'llegó' : 'llegaron'} a Tijuana` : `${pk(crossed, lang)} not scanned in San Diego, but reached Tijuana`)
  if (gap < 0) facts.push(es ? `Cobraron ${-gap} menos de los que escaneamos` : `Charged for ${-gap} fewer than we scanned`)
  if (receipt && c.level === 'red') facts.push(receipt === 'lost' ? (es ? 'No llegó el recibo.' : 'The receipt never came.') : (es ? 'Todavía no llega el recibo.' : 'The receipt is not here yet.'))
  if (c.level === 'ok') {
    if (n.charged === n.scanned && Math.abs(n.announced - n.scanned) === 1 && !n.late && !n.resolved) {
      return { tone: 'green', title: es ? 'Todo cuadra' : 'Everything adds up', facts: [es ? 'Un aviso de más o de menos es normal.' : 'One notice more or less is normal.'] }
    }
    // late, repeated, settled or maybe-next packages: the totals differ and nothing is wrong
    return { tone: 'green', title: es ? 'Todo cuadra' : 'Everything adds up', facts: n.announced !== n.scanned ? [es ? 'Las diferencias ya tienen explicación.' : 'The differences are already explained.'] : [] }
  }
  if (n.announced !== n.scanned && !noNotices(c) && (totals || !facts.length)) {
    const d = n.announced - n.scanned
    facts.push(es ? `Avisaron de ${Math.abs(d)} ${d > 0 ? 'más' : 'menos'} de los que escaneamos` : `Announced ${Math.abs(d)} ${d > 0 ? 'more' : 'fewer'} than we scanned`)
    if (totals && gap === 0 && n.charged != null) facts.push(es ? 'Lo cobrado sí es igual a lo escaneado.' : 'The charge does equal what we scanned.')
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
  if (c && (c.state === 'open' || stillToScan(c)) && !row.scan && !['resolved', 'late', 'duplicate_notice'].includes(row.status)) return 'waiting'
  if (c && stillToScan(c)) return 'done' // still scanning: what is scanned is not judged yet
  if (c && totalsOnly(c)) {
    if (row.status === 'probable') return 'review'
    return row.scan ? 'scans' : 'notices'
  }
  switch (row.status) {
    case 'missing': return 'missing'
    case 'unannounced': return 'unannounced'
    case 'probable': case 'unreadable_notice': case 'unreadable_scan': return 'review'
    case 'in_tijuana': return 'tijuana'
    case 'recent': return 'next' // maybe in the next pickup: nothing to answer yet
    case 'waiting': return 'waiting'
    default: return 'done'
  }
}

const rowTime = (r: Row) => Date.parse(r.notice?.received_at || r.scan?.created_at || '') || 0
type Segment = { key: SegmentKey, rows: Row[] }
/** The lists to show, in reading order. The three everybody knows are always there; the others only when they hold something. */
export function segments(rows: Row[], c: Chapter): Segment[] {
  const by = new Map<SegmentKey, Row[]>()
  for (const r of rows) { const k = segmentOf(r, c); by.set(k, [...(by.get(k) || []), r]) }
  const always: SegmentKey[] = c.state === 'open' || stillToScan(c) ? ['waiting'] : totalsOnly(c) ? ['scans', 'notices'] : ['missing', 'unannounced', 'done']
  const order: SegmentKey[] = ['missing', 'waiting', 'review', 'unannounced', 'tijuana', 'scans', 'notices', 'next', 'done']
  return order.filter((k) => always.includes(k) || by.has(k))
    .map((key) => ({ key, rows: (by.get(key) || []).sort((a, b) => rowTime(a) - rowTime(b) || a.id.localeCompare(b.id)) }))
}
/** The list to open on: the first one with something to do, else the finished ones. */
export function firstSegment(list: Segment[]): SegmentKey {
  const todo = list.find((s) => s.rows.length && ['missing', 'review', 'unannounced', 'tijuana', 'waiting'].includes(s.key))
  return (todo || list.find((s) => s.rows.length) || list[0]).key
}

export function segmentLabel(k: SegmentKey, lang: Lang, c: Chapter | null = null): string {
  if (k === 'waiting' && c && c.state !== 'open') return isEs(lang) ? 'Por escanear' : 'To scan'
  const L: Record<SegmentKey, [string, string]> = { missing: ['Faltan', 'Missing'], review: ['Por revisar', 'To check'], tijuana: ['Tijuana', 'Tijuana'], unannounced: ['Sin aviso', 'No notice'],
    next: ['Próxima', 'Next'], done: ['Listos', 'Done'], waiting: ['Por recoger', 'To pick up'], notices: ['Avisos', 'Notices'], scans: ['Escaneados', 'Scanned'] }
  return L[k][isEs(lang) ? 0 : 1]
}

/** A row's own status: a word and a colour (the screen adds the icon). */
export function rowStatus(row: Row, lang: Lang, c: Chapter | null = null): { tone: Tone, text: string } {
  const es = isEs(lang)
  if (row.status === 'resolved') return { tone: 'green', text: row.resolution ? reasonLabel(row.resolution.reason, row, lang) : (es ? 'Resuelto' : 'Resolved') }
  if (c && (c.state === 'open' || stillToScan(c)) && (row.status === 'waiting' || row.status === 'missing')) {
    return { tone: 'gray', text: c.state === 'open' ? (es ? 'Por recoger' : 'To pick up') : (es ? 'Por escanear' : 'To scan') }
  }
  if ((totalsOnly(c) || stillToScan(c)) && !['probable', 'matched', 'late', 'duplicate_notice', 'duplicate_scan'].includes(row.status)) {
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
    case 'in_tijuana': return { tone: 'blue', text: (es ? 'Llegó a Tijuana' : 'Reached Tijuana') + (row.tijuana ? `, ${dayText(row.tijuana.created_at, lang)}` : '') }
    case 'late': return { tone: 'green', text: es ? 'Llegó después' : 'Arrived later' }
    case 'duplicate_notice': return { tone: 'green', text: es ? 'Aviso repetido' : 'Repeated notice' }
    case 'duplicate_scan': return { tone: 'green', text: es ? 'Foto repetida' : 'Repeated photo' }
    default: return { tone: 'green', text: es ? 'Listo' : 'Done' }
  }
}

/** One line that says what the status means, for the row's sheet. */
export function rowHelp(row: Row, lang: Lang, c: Chapter | null = null): string {
  const es = isEs(lang)
  if ((totalsOnly(c) || stillToScan(c)) && !['probable', 'late', 'duplicate_notice', 'duplicate_scan'].includes(row.status)) return ''
  switch (row.status) {
    case 'missing': return stillToScan(c) ? '' : es ? 'El buzón avisó que lo recibió, pero no lo hemos escaneado.' : 'The PO box said it received it, but we have not scanned it.'
    case 'unannounced': return es ? 'Lo escaneamos, pero el buzón nunca avisó.' : 'We scanned it, but the PO box never announced it.'
    case 'probable': return es ? 'Los dos números se parecen, pero no son iguales. Compáralos con la foto.' : 'The two numbers are alike, but not the same. Compare them with the photo.'
    case 'unreadable_notice': return es ? 'El aviso llegó sin número, no se puede comparar solo.' : 'The notice came without a number, so it cannot be compared.'
    case 'unreadable_scan': return es ? 'No se leyó el número de la etiqueta. Corrígelo en Escaneo de etiquetas.' : 'The label number was not read. Fix it in Label scans.'
    case 'recent': return es ? 'Avisaron poco antes de la recolección: puede venir en la próxima.' : 'Announced just before the pickup: it may come in the next one.'
    case 'in_tijuana': return es ? 'No se escaneó en San Diego, pero sí en Tijuana: no falta.' : 'It was not scanned in San Diego, but it was in Tijuana: it is not missing.'
    case 'late': return es ? 'No venía en esta recolección, pero ya se escaneó en otra.' : 'It was not in this pickup, but it was scanned in another one.'
    case 'duplicate_scan': return es ? 'Es otra foto de un paquete ya escaneado: cuenta una sola vez.' : 'It is another photo of a package already scanned: it counts once.'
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
  if (totalsOnly(c) && !row.tracking) return [] // nobody can say what happened to a package without a number
  // totals only: a settled row still explains one package of the difference
  if (row.status === 'waiting') return row.scan ? ['found', 'not_ours', 'duplicate', 'returned', 'other'] : ['found', 'with_po_box', 'returned', 'not_ours', 'duplicate', 'lost', 'other']
  switch (row.status) {
    case 'missing': case 'recent': return ['found', 'with_po_box', 'returned', 'not_ours', 'duplicate', 'lost', 'other']
    case 'unannounced': return ['found', 'not_ours', 'duplicate', 'returned', 'other']
    case 'probable': return ['found', 'other'] // yes / no. No is saved on the scan, so the announced one is judged alone and stays missing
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

/** Like whenText, without the hour once it is older than yesterday. */
export function shortWhen(iso: string | null | undefined, l: Lang, now = new Date()): string {
  return iso && warehouseDay(new Date(iso)) < addDays(warehouseDay(now), -1) ? dayText(iso, l) : whenText(iso, l, now)
}
/** The day of each pickup, with the hour when two of them share it. */
export function pickupDays(chapters: Chapter[], l: Lang, weekday = false): Map<string, string> {
  const list = chapters.map((c) => ({ key: c.key, at: chapterTime(c) })).filter((x): x is { key: string, at: string } => !!x.at)
  const perDay = new Map<string, number>()
  for (const x of list) { const d = warehouseDay(new Date(x.at)); perDay.set(d, (perDay.get(d) || 0) + 1) }
  return new Map(list.map((x) => [x.key, dayText(x.at, l, weekday) + (perDay.get(warehouseDay(new Date(x.at)))! > 1 ? `, ${timeText(x.at, l)}` : '')]))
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

/** The PO box has gone quiet: 3 of its working days (Monday to Saturday, San Diego) without a notice, like the alert email. */
export function noticesStale(iso: string | null | undefined, now = Date.now()): boolean {
  if (!iso) return false
  const sunday = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay() === 0
  let [day, time] = toLocalField(iso).split('T')
  if (sunday(day)) time = '23:59' // a Sunday counts from its end
  for (let left = 3; left > 0;) { day = addDays(day, 1); if (!sunday(day)) left-- }
  return now >= Date.parse(fromLocalField(`${day}T${time}`)!)
}

// ---- a pickup finds its scans -----------------------------------------------------------------

const H = 3_600_000
/** The scans a pickup saved at `at` would join, by the API's rule: the first ones within 24 h after it; the ones up to 3 h before
 *  it when there are none, or when those have no pickup of their own (`own`: the id of the one being edited). */
export function joinedBy(at: string | null, chapters: Chapter[], own: number | null = null): Chapter | null {
  const t = Date.parse(at || '')
  const near = chapters.map((c) => ({ c, late: Date.parse(c.first_scan_at || '') - t })).filter((x) => x.late >= -3 * H && x.late <= 24 * H).sort((a, b) => a.late - b.late)
  const before = near.filter((x) => x.late < 0).pop()?.c
  const after = near.find((x) => x.late >= 0)?.c
  return (before && (!after || !before.pickups.some((p) => p.id !== own)) ? before : after) || null
}
/** Scanned today and nobody registered the pickup: "+ Recolección" is about these, whatever time it is now. */
export function awaitingPickup(chapters: Chapter[], now = new Date()): Chapter | null {
  const c = chapters[0]
  return c?.first_scan_at && !c.pickups.length && warehouseDay(new Date(c.first_scan_at)) === warehouseDay(now) ? c : null
}

// ---- everything still open --------------------------------------------------------------------

type Index = { chapters: Chapter[], unresolved?: { missing?: number, unannounced?: number, probable?: number, charged_gap?: number } }
/** Charged and not scanned, and nobody has said why (the API takes out what a person explained). */
export const chargeGap = (c: Chapter) => (c.level === 'pending' || c.counts.charged == null ? 0 : c.counts.charged_gap ?? Math.max(0, c.counts.charged - c.counts.scanned))
/** What nothing explains yet: the packages listed as missing explain a charge once each one is settled. */
export const gapToExplain = (c: Chapter) => Math.max(0, chargeGap(c) - c.counts.missing)
/** What a pickup's receipt charged: the count somebody typed, or its amount at $1 each. */
export const chargedOf = (p: Pickup) => p.charged_count ?? p.charged_derived ?? null
/** One line when the charge is not complete. '' when every receipt is in, or nobody has registered the pickup. */
export function receiptLine(c: Chapter, lang: Lang): string {
  const n = c.counts.receipts_missing || 0, all = c.pickups.length
  if (!n) return ''
  const es = isEs(lang)
  const what = all === 1 ? (es ? 'Falta el recibo' : 'The receipt is missing')
    : es ? `${n === 1 ? 'Falta 1 recibo' : `Faltan ${n} recibos`} de ${all}` : `${n} of ${all} receipts ${n === 1 ? 'is' : 'are'} missing`
  return `${what}: ${c.counts.charged != null ? (es ? 'cobraron eso o más.' : 'they charged that or more.') : (es ? 'no sabemos cuánto cobraron en total.' : 'we do not know the total charged.')}`
}
/** One receipt of several scanned together. Scanned only when its own notices say which packages they are. */
export function receiptFacts(p: Pickup, lang: Lang): string {
  const es = isEs(lang), charged = chargedOf(p), a = p.announced ?? 0
  return [charged == null ? (es ? 'falta lo cobrado' : 'charge not known') : es ? `${charged} ${charged === 1 ? 'cobrado' : 'cobrados'}` : `${charged} charged`,
    es ? `${a} ${a === 1 ? 'avisado' : 'avisados'}` : `${a} announced`,
    p.found != null && (es ? `${p.found} ${p.found === 1 ? 'escaneado' : 'escaneados'}` : `${p.found} scanned`),
    !!p.in_tijuana && (es ? `${p.in_tijuana} en Tijuana` : `${p.in_tijuana} in Tijuana`)].filter(Boolean).join(' · ')
}
/** Packages with something to do. An API that does not count the probable ones yet: the loaded pickups do. */
export function openCount(i: Index | null | undefined): number {
  const u = i?.unresolved || {}
  return (u.missing || 0) + (u.unannounced || 0) + (u.probable ?? (i?.chapters || []).reduce((a, c) => a + c.counts.probable, 0))
}

// ---- at the PO box counter --------------------------------------------------------------------

type ToPickUp = { state: 'some' | 'none' | 'stopped', title: string, note: string, short: string }
/**
 * How many packages to ask for, before paying: what was announced since the last receipt. A guide, never an exact figure, and never a 0 when it is
 * the notices that stopped. null: no notice has ever arrived, so there is nothing to go by. short: for the card, in one line.
 */
export function toPickUp(i: Index & { open: Chapter | null, last_notice_at: string | null }, lang: Lang, now = new Date()): ToPickUp | null {
  if (!i.open || !i.last_notice_at) return null
  const es = isEs(lang), n = i.open.counts.announced, last: Chapter | undefined = i.chapters[0]
  // the last pickup was charged and none of it was announced, and nothing since: they had stopped already
  const missed = n === 0 && !!last && last.level !== 'no_data' && last.counts.announced === 0 && (last.counts.charged ?? 0) > 1
  if (missed || noticesStale(i.last_notice_at, now.getTime())) {
    const day = dayText(i.last_notice_at, lang)
    return { state: 'stopped', title: es ? `No han llegado avisos desde el ${day}.` : `No notices since ${day}.`, note: es ? 'Cuenta los paquetes en el mostrador.' : 'Count the packages at the counter.',
      short: es ? `Sin avisos desde el ${day}` : `No notices since ${day}` }
  }
  if (!n) return { state: 'none', title: es ? 'Nada por recoger por ahora' : 'Nothing to pick up for now', note: es ? `Último aviso: ${whenText(i.last_notice_at, lang, now)}` : `Last notice: ${whenText(i.last_notice_at, lang, now)}`, short: es ? 'Nada por recoger por ahora' : 'Nothing to pick up for now' }

  const title = n === 1 ? (es ? 'Más o menos 1 por recoger' : 'About 1 to pick up') : es ? `Unos ${n} por recoger` : `About ${n} to pick up`
  // scanned, and nobody knows yet when it was paid: what was announced between the first scan and the payment may be in our hands already
  if (last && !last.pickups.length && (receiptState(last) || (last.level === 'pending' && last.counts.scanned > 0))) {
    const when = whenText(last.first_scan_at, lang, now)
    return { state: 'some', title, note: es ? `Falta el recibo de lo escaneado ${when}: puede contar alguno que ya recogimos.` : `The receipt for what was scanned ${when} is not here yet: it may count some we already have.`,
      short: `${title}, ${es ? 'falta un recibo' : 'a receipt is missing'}` }
  }
  const paid = last && [...last.pickups].sort((a, b) => Date.parse(a.picked_up_at) - Date.parse(b.picked_up_at)).pop()
  const from = i.open.from ? ` (${whenText(i.open.from, lang, now)})` : ''
  return { state: 'some', title, short: title, note: !last ? (es ? 'Avisados hasta ahora' : 'Announced so far')
    : paid?.source === 'receipt' ? (es ? `Avisados desde el último recibo${from}` : `Announced since the last receipt${from}`) : es ? `Avisados desde la última recolección${from}` : `Announced since the last pickup${from}` }
}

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
