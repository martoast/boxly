/**
 * A PICKUP AT THE PO BOX, step by step (Alex 2026-12-29): the words of the guided flow (components/pickup), where a visit that was left
 * goes on, and the same visit told to the admin (components/admin/MailboxVisitSteps). Pure: the tests run it as it is.
 */
import { timeText } from './mailboxCheck.ts'

type Lang = 'es' | 'en'
/** As the API shows it (App\Services\MailboxVisits::show, and the shorter one in a chapter's `visits`). */
export type Visit = { id: number, by: string | null, people?: string[], started_at: string, expected: number | null, counted: number | null, clerk_answer: 'all' | 'rest_given' | 'not_there' | null,
  scanning_at: string | null, scanned?: number, target?: number | null, finished_at: string | null, result: 'complete' | 'left' | null, left_count: number | null,
  paid?: { at: string, count: number | null, amount_cents: number | null } | null, to_ask?: { id: number, recipient_name: string | null, tracking_number?: string | null, candidates: any[], image_url?: string | null }[] }
/** What to ask for at the counter: `stopped` = the notices stopped, there is no number to give. */
export type Waiting = { state: 'some' | 'none' | 'stopped', count: number | null, numbers: string[] }

export const firstName = (name: string | null | undefined) => String(name || '').trim().split(/\s+/)[0] || ''

/** A name off a label, for people: "BOXLY ANA EJEMPLO" → "Ana Ejemplo". */
export const labelName = (raw: string | null | undefined): string | null =>
  String(raw || '').replace(/^\s*boxly\b[\s\-/:,.#]*/i, '').trim().toLowerCase().replace(/(^|[\s\-/.'(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) || null
/** The numbers for the clerk, only when every package waiting has one. */
export const allNumbers = (w: Waiting | null | undefined) => (w?.count && w.numbers.length === w.count ? w.numbers : [])

/** The step a visit goes on from, after a reload, a call or the next morning. */
export const stepOf = (v: Visit | null): 'home' | 'count' | 'scan' => (!v || v.finished_at ? 'home' : v.counted == null ? 'count' : 'scan')
export const targetOf = (v: Visit) => v.counted ?? v.expected ?? 0
/** Not handed over at the counter: 12 announced, 9 in hand. */
export const notGiven = (v: Pick<Visit, 'expected' | 'counted'>) => Math.max(0, (v.expected ?? 0) - (v.counted ?? 0))

const n = (k: number, one: string, many: string) => (k === 1 ? one : many)
const TEXT = {
  en: {
    hi: (name: string) => `Hi, ${name}`, menu: 'Menu', packages: (k: number) => n(k, 'package waiting\nat the PO box', 'packages waiting\nat the PO box'), start: 'Start pickup', else: 'Scan something else',
    countThem: 'Count the packages\nat the counter', none: 'Nothing to pick up', noneHint: "We'll show the number here when packages arrive.",
    did: 'Did they give you', before: 'Count boxes, bags and envelopes.\nBefore you pay.', yes: (k: number) => `Yes, I have ${k}`, no: 'No', howMany: 'How many\ndo you have?',
    have: (k: number) => `I have ${k}`, less: 'One less', more: 'One more', show: 'Show them this', card: 'Boxly pickup', told: 'You told us', received: 'We received', find: 'Please find', numbers: 'The numbers you told us', showNumbers: 'Show the numbers',
    rest: 'They gave me the rest', notAll: 'Not all of them', of: (k: number) => `of ${k}`, next: 'Next one', first: 'Pay, then point\nat the first label', saved: 'Saved', again: 'Already scanned', thanks: (k: number) => `${k}. Thank you`,
    change: 'Change', closer: 'Move closer', still: 'Hold still', cant: "We can't read the number", anyway: 'Take the photo anyway', photo: 'Take the photo', done: "I'm done", whose: 'Whose is this?', says: 'The label says', typeName: 'Type the name on the label',
    search: 'Search a customer', nobody: 'Nobody found', unknown: "I don't know", other: "Not a customer's", retake: 'Take it again', back: 'Back', reasons: { return: 'It is a return', staff: 'It is for Boxly', not_customer: 'Somebody else' }, type: 'Type the number', number: 'Tracking number', torch: 'Flashlight',
    questions: (k: number) => `${k} ${n(k, 'question', 'questions')}`, left: 'left to scan', van: 'Check the van and inside the bags.', them: (k: number) => n(k, 'Scan it', 'Scan them'), cantFind: (k: number) => n(k, "I can't find it", "I can't find them"),
    all: (k: number) => (k === 1 ? '1 scanned' : `All ${k} scanned`), oneMore: 'I have one more', found: (k: number) => n(k, 'I found it', 'I found one'), youreDone: (name: string) => `You're done, ${name}.`, take: "OK. We'll take it\nfrom here.", knows: (k: number) => `The team knows ${k} ${n(k, 'is', 'are')} missing.`, close: 'Close',
    already: (name: string) => `${name} is already\non it. Join?`, join: 'Join', notNow: 'Not now', noCamera: 'Camera not available. Allow the camera for this site.', retry: 'Try again', offline: 'No connection', offlineHint: 'Try again in a moment.', wait: 'One moment…',
    pages: { scans: 'Label scans', check: 'PO box check', boxes: 'Box photos', map: 'Map', drops: 'Drop-offs', out: 'Log out' },
  },
  es: {
    hi: (name: string) => `Hola, ${name}`, menu: 'Menú', packages: (k: number) => n(k, 'paquete espera\nen el buzón', 'paquetes esperan\nen el buzón'), start: 'Iniciar recolección', else: 'Escanear otra cosa',
    countThem: 'Cuenta los paquetes\nen el mostrador', none: 'Nada por recoger', noneHint: 'Aquí sale el número cuando lleguen paquetes.',
    did: '¿Te dieron estos?', before: 'Cuenta cajas, bolsas y sobres.\nAntes de pagar.', yes: (k: number) => `Sí, tengo ${k}`, no: 'No', howMany: '¿Cuántos\ntienes?',
    have: (k: number) => `Tengo ${k}`, less: 'Uno menos', more: 'Uno más', show: 'Enséñales esto', card: 'Boxly pickup', told: 'You told us', received: 'We received', find: 'Please find', numbers: 'The numbers you told us', showNumbers: 'Ver los números', // the clerk reads English
    rest: 'Me dieron los que faltaban', notAll: 'No todos', of: (k: number) => `de ${k}`, next: 'El siguiente', first: 'Paga y apunta\na la primera etiqueta', saved: 'Guardado', again: 'Ya escaneado', thanks: (k: number) => `${k}. Gracias`,
    change: 'Cambiar', closer: 'Acércate', still: 'No te muevas', cant: 'No se lee el número', anyway: 'Tomar la foto así', photo: 'Tomar la foto', done: 'Ya terminé', whose: '¿De quién es?', says: 'La etiqueta dice', typeName: 'Escribe el nombre',
    search: 'Buscar un cliente', nobody: 'No se encontró a nadie', unknown: 'No sé', other: 'No es de cliente', retake: 'Tomarla otra vez', back: 'Volver', reasons: { return: 'Es una devolución', staff: 'Es de Boxly', not_customer: 'De alguien más' }, type: 'Escribir el número', number: 'Número de rastreo', torch: 'Linterna',
    questions: (k: number) => `${k} ${n(k, 'pregunta', 'preguntas')}`, left: 'por escanear', van: 'Revisa la camioneta y dentro de las bolsas.', them: (k: number) => n(k, 'Escanearlo', 'Escanearlos'), cantFind: (k: number) => n(k, 'No lo encuentro', 'No los encuentro'),
    all: (k: number) => (k === 1 ? '1 escaneado' : `Los ${k} escaneados`), oneMore: 'Tengo uno más', found: (k: number) => n(k, 'Ya lo encontré', 'Encontré uno'), youreDone: (name: string) => `Terminaste, ${name}.`, take: 'Listo. Nosotros\nseguimos.', knows: (k: number) => `El equipo ya sabe que ${n(k, 'falta', 'faltan')} ${k}.`, close: 'Cerrar',
    already: (name: string) => `${name} ya está\nen eso. ¿Te unes?`, join: 'Unirme', notNow: 'Ahora no', noCamera: 'No hay cámara. Permite la cámara para este sitio.', retry: 'Intentar de nuevo', offline: 'Sin conexión', offlineHint: 'Intenta de nuevo en un momento.', wait: 'Un momento…',
    pages: { scans: 'Escaneo de etiquetas', check: 'Cuadre del buzón', boxes: 'Fotos de cajas', map: 'Mapa', drops: 'Recibos de entrega', out: 'Cerrar sesión' },
  },
}
/** The warehouse's own language is English today; `pickup_language` on the user (when the API has it) turns Spanish on for one person. */
export const pickupLang = (user: any, admin: boolean): Lang => (['es', 'en'].includes(user?.pickup_language) ? user.pickup_language : admin ? 'es' : 'en')
export const pickupText = (lang: Lang) => TEXT[lang]

// ---- the admin's side: the same visit, step by step ----------------------------------------------
const CLOSES_ITSELF_MS = 12 * 3600_000 // App\Services\MailboxVisits::OPEN_FOR
export type Step = { key: string, state: 'done' | 'now' | 'todo' | 'bad', text: string, note?: string, at: string }
const money = (p: NonNullable<Visit['paid']>) => (p.amount_cents != null ? `$${p.amount_cents % 100 ? (p.amount_cents / 100).toFixed(2) : p.amount_cents / 100}` : p.count != null ? `$${p.count}` : '')

export function visitTitle(v: Visit, lang: Lang): string {
  const got = v.scanned ?? 0, of = v.counted ?? v.expected
  if (v.counted == null) return lang === 'es' ? 'En el mostrador' : 'At the counter'
  return lang === 'es' ? `Lleva ${got} de ${of}` : `${got} of ${of} so far`
}
/**
 * What is still waiting at the PO box while somebody is there: only what was announced after he started; the rest is the pickup going on.
 * null: nothing new. A receipt already moved the count on: then it is all new.
 */
export function waitingMeanwhile(announced: number, lastNotice: string | null | undefined, open: Pick<Visit, 'started_at' | 'expected'>[]): number | null {
  if (!open.length) return announced
  const first = open.reduce((a, b) => (Date.parse(a.started_at) <= Date.parse(b.started_at) ? a : b))
  if (!lastNotice || Date.parse(lastNotice) <= Date.parse(first.started_at)) return null
  return announced > (first.expected ?? 0) ? announced - (first.expected ?? 0) : announced
}
export const visitShare = (v: Visit) => { const of = v.counted ?? 0; return of ? Math.min(100, Math.round((100 * (v.scanned ?? 0)) / of)) : 0 }

/** Empezó · Le dieron 9 de 12 (what the clerk answered) · Pagó $12 · Escaneando · Resultado; once over, the last two are one: Escaneó 9 de 9. The receipt comes when it comes: paid is never a missing step. */
export function visitSteps(v: Visit, lang: Lang): Step[] {
  const es = lang === 'es', at = (iso: string | null | undefined) => (iso ? timeText(iso, lang) : '')
  const steps: Step[] = [{ key: 'start', state: 'done', text: es ? 'Empezó' : 'Started', at: at(v.started_at) }]
  if (v.counted == null) steps.push({ key: 'count', state: v.finished_at ? 'todo' : 'now', text: es ? 'Contando' : 'Counting', at: v.finished_at ? '' : es ? 'ahora' : 'now' })
  else {
    const short = notGiven(v), of = v.expected == null ? '' : es ? ` de ${v.expected}` : ` of ${v.expected}`
    const said = v.clerk_answer === 'not_there' && short ? (!v.counted ? (es ? 'El buzón no tiene ninguno' : 'The PO box has none of them') : es ? `El buzón no tiene ${short === 1 ? 'el que falta' : `los otros ${short}`}` : `The PO box does not have the other ${short === 1 ? 'one' : short}`)
      : v.clerk_answer === 'rest_given' ? (es ? 'Faltaban y se los dieron' : 'Some were missing and they found them') : ''
    steps.push({ key: 'count', state: short ? 'bad' : 'done', text: `${es ? 'Le dieron' : 'Was given'} ${v.counted}${of}`, note: said, at: at(v.scanning_at) })
  }
  if (v.paid) steps.push({ key: 'paid', state: 'done', text: `${es ? 'Pagó' : 'Paid'} ${money(v.paid)}`.trim(), at: at(v.paid.at) })
  if (!v.finished_at) {
    if (v.counted != null) steps.push({ key: 'scan', state: 'now', text: es ? 'Escaneando' : 'Scanning', at: es ? 'ahora' : 'now' })
    steps.push({ key: 'result', state: 'todo', text: es ? 'Resultado' : 'Result', at: '' })
    return steps
  }
  // how it ended, in one line. Nobody finished it: it closed itself after 12 h
  const lost = v.left_count || 0, got = v.scanned ?? 0, alone = Date.parse(v.finished_at) - Date.parse(v.started_at) >= CLOSES_ITSELF_MS
  const note = alone ? (es ? 'Nadie la terminó: se cerró sola a las 12 horas' : 'Nobody finished it: it closed by itself after 12 hours') : ''
  if (v.counted) steps.push({ key: 'result', state: lost ? 'bad' : 'done', note, at: at(v.finished_at),
    text: `${es ? 'Escaneó' : 'Scanned'} ${got} ${es ? 'de' : 'of'} ${Math.max(v.counted, got)}${lost ? (alone ? (es ? `, ${lost === 1 ? 'falta' : 'faltan'} ${lost}` : `, ${lost} missing`) : es ? `, no encontró ${lost}` : `, could not find ${lost}`) : ''}` })
  else if (alone) steps.push({ key: 'result', state: 'todo', note, text: es ? 'Se cerró sola' : 'Closed by itself', at: at(v.finished_at) })
  return steps
}
