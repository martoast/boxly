/**
 * THE HOME OF WHO OVERSEES BOTH WAREHOUSES (Alex 2026-12-29: one number, one big button, two quiet rows) and his look at San Diego
 * (GET /employee/mailbox-check/overview). Words and rules, no Vue here: the test runs it as it is.
 */
import { shiftDay, type DayOrder } from './boxPhotos.ts'
import { firstName, visitSteps, type Step, type Visit } from './pickupVisit.ts'
import { WAREHOUSE_TZ } from './warehouseTime.ts'

type Lang = 'es' | 'en'
/** plain: no guided pickup, somebody is scanning San Diego's packages with the everyday scanner. */
export type LiveVisit = Visit & { mine: boolean, plain?: boolean }
export type Overview = {
  enabled: boolean, visits: LiveVisit[], waiting: { state: 'some' | 'none' | 'stopped', count: number | null },
  missing: { notice_id: number, tracking: string | null, carrier: string | null, announced_at: string }[], missing_more: number,
  last: { key: string, started_at: string | null, at: string, by: string | null, announced: number, scanned: number, missing: number, done: boolean }[],
}

/** users.sees_all_warehouses. Nobody else ever reaches these screens. */
export const seesAll = (user: any) => user?.role === 'employee' && user?.sees_all_warehouses === true
export const HOME = '/app/employee/home', SAN_DIEGO = '/app/employee/san-diego'

/** Boxes left from an earlier day count only from the day before: no old backlog. */
export const isLate = (o: Pick<DayOrder, 'date'>, today: string) => !!o.date && o.date >= shiftDay(today, -1)

const n = (k: number, one: string, many: string) => (k === 1 ? one : many)
const TEXT = {
  en: {
    hi: (name: string) => `Hi, ${name}`, menu: 'Menu', close: 'Close', boxes: (k: number) => n(k, 'box to\nphotograph', 'boxes to\nphotograph'), start: 'Start', allDone: 'All boxes done', have: (k: number) => (k === 1 ? 'It has photos.' : `${k} of ${k} have photos.`), see: 'See or retake photos',
    none: 'No boxes today', sd: 'San Diego', whose: 'Whose is it?', scan: 'Scan packages', offline: 'No connection', offlineHint: 'Try again in a moment.', retry: 'Try again', notSaved: (k: number) => `${k} ${n(k, 'photo was', 'photos were')} not saved`, dontClose: 'Do not close this page', back: 'Home', backHome: 'Back to home',
    pages: { boxes: 'Box photos', map: 'Map', drops: 'Drop-offs', out: 'Log out' },
    today: 'today', scanning: (who: string) => `${who} is scanning`, counter: (who: string) => `${who} is at the counter`, youScan: 'You are scanning', youCounter: 'You are at the counter', of: (k: number) => `of ${k}`, waiting: 'waiting', soFar: 'scanned', noneWaiting: 'Nothing waiting', stopped: 'The notices stopped', missing: (k: number) => `${k} missing`,
    found: 'Found it', foundSaid: 'Found', undo: 'Undo', noNumber: (k: number) => `${k} without a number`, announced: 'Announced', scanned: (k: number) => `${k} scanned`, notScanned: 'Not scanned yet', myself: 'Start a pickup myself', goOn: 'Keep scanning', failed: 'It did not work. Try again.',
    which: 'Which warehouse?', tijuana: 'Tijuana', san_diego: 'San Diego', all: 'See the scans',
  },
  es: {
    hi: (name: string) => `Hola, ${name}`, menu: 'Menú', close: 'Cerrar', boxes: (k: number) => n(k, 'caja por\nfotografiar', 'cajas por\nfotografiar'), start: 'Empezar', allDone: 'Todas las cajas listas', have: (k: number) => (k === 1 ? 'Ya tiene fotos.' : `${k} de ${k} tienen fotos.`), see: 'Ver o volver a tomar',
    none: 'Hoy no hay cajas', sd: 'San Diego', whose: '¿De quién es?', scan: 'Escanear paquetes', offline: 'Sin conexión', offlineHint: 'Intenta de nuevo en un momento.', retry: 'Intentar de nuevo', notSaved: (k: number) => `${k} ${n(k, 'foto no se guardó', 'fotos no se guardaron')}`, dontClose: 'No cierres esta página', back: 'Inicio', backHome: 'Volver al inicio',
    pages: { boxes: 'Fotos de cajas', map: 'Mapa', drops: 'Recibos de entrega', out: 'Cerrar sesión' },
    today: 'hoy', scanning: (who: string) => `${who} está escaneando`, counter: (who: string) => `${who} está en el mostrador`, youScan: 'Estás escaneando', youCounter: 'Estás en el mostrador', of: (k: number) => `de ${k}`, waiting: 'esperando', soFar: 'escaneados', noneWaiting: 'Nada esperando', stopped: 'Dejaron de llegar avisos', missing: (k: number) => `${n(k, 'Falta', 'Faltan')} ${k}`,
    found: 'Ya apareció', foundSaid: 'Apareció', undo: 'Deshacer', noNumber: (k: number) => `${k} sin número`, announced: 'Avisado', scanned: (k: number) => `${k} ${n(k, 'escaneado', 'escaneados')}`, notScanned: 'Sin escanear todavía', myself: 'Hacer yo una recolección', goOn: 'Seguir escaneando', failed: 'No se pudo. Intenta de nuevo.',
    which: '¿En qué bodega?', tijuana: 'Tijuana', san_diego: 'San Diego', all: 'Ver los escaneos',
  },
}
export const homeText = (lang: Lang) => TEXT[lang]

export const missingCount = (o: Overview) => o.missing.length + o.missing_more

/** What is going on right now: the guided pickup, or the packages being scanned without one (`counted`: how many were announced, when that says anything). */
export function current(o: Overview | null): LiveVisit | null {
  const l = o?.last[0]
  if (!o || o.visits.length || !l || l.done || !l.scanned) return o?.visits[0] || null
  return { id: 0, plain: true, mine: false, by: l.by, people: l.by?.split(', '), started_at: l.started_at || l.at, expected: null, counted: l.announced >= l.scanned ? l.announced : null, clerk_answer: null, scanning_at: null, scanned: l.scanned, finished_at: null, result: null, left_count: null }
}
const scanning = (v: LiveVisit) => v.plain || v.counted != null

/** The one live phrase beside "San Diego": what is going on, else what is missing, else what waits. */
export function phrase(o: Overview | null, lang: Lang): { text: string, live: boolean, bad: boolean } {
  const say = (text: string, live = false, bad = false) => ({ text, live, bad })
  if (!o) return say('')
  const es = lang === 'es', v = current(o), t = TEXT[lang]
  if (v) return say(v.counted != null ? (es ? `${v.scanned} de ${v.counted} escaneados` : `${v.scanned} of ${v.counted} scanned`) : v.plain ? t.scanned(v.scanned!) : es ? 'En el mostrador' : 'At the counter', true)
  if (missingCount(o)) return say(t.missing(missingCount(o)), false, true)
  if (o.last[0] && !o.last[0].done) return say(t.notScanned) // picked up, and nobody has begun
  if (o.waiting.state === 'some') return say(es ? `${o.waiting.count} esperando` : `${o.waiting.count} waiting`)
  return say(o.waiting.state === 'stopped' ? (es ? 'Sin avisos' : 'No notices') : es ? 'Todo bien' : 'All good')
}

/** The pickup in steps, as the admin reads it, without what was paid. */
export const liveSteps = (v: LiveVisit, lang: Lang): Step[] => visitSteps(v.plain ? { ...v, counted: 0 } : v, lang).filter((s) => s.key !== 'paid' && !(v.plain && s.key === 'count')).map((s) => (lang === 'en' && s.key === 'count' ? { ...s, text: s.text.replace(/^Was given/, 'Got') } : s))
export const who = (v: LiveVisit, lang: Lang) => {
  const t = TEXT[lang], names = (v.people?.length ? v.people : [v.by]).map(firstName).filter(Boolean).join(' + ') || 'Somebody'
  return v.mine && (v.people?.length ?? 1) < 2 ? (scanning(v) ? t.youScan : t.youCounter) : (scanning(v) ? t.scanning : t.counter)(names).replace(/ is /, names.includes(' + ') ? ' are ' : ' is ')
}

/** "Today, 2:31 PM" / "Dec 28, 9:40 AM", in San Diego's time. */
export function when(iso: string, lang: Lang, now = new Date()): string {
  const d = new Date(iso), loc = lang === 'es' ? 'es-MX' : 'en-US', day = (x: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: WAREHOUSE_TZ }).format(x)
  const time = new Intl.DateTimeFormat(loc, { timeZone: WAREHOUSE_TZ, hour: 'numeric', minute: '2-digit' }).format(d)
  return `${day(d) === day(now) ? (lang === 'es' ? 'Hoy' : 'Today') : new Intl.DateTimeFormat(loc, { timeZone: WAREHOUSE_TZ, day: 'numeric', month: 'short' }).format(d)}, ${time}`
}
export const result = (l: Overview['last'][number], lang: Lang) => { const t = TEXT[lang]; return l.missing ? { text: t.missing(l.missing), bad: true } : { text: l.scanned ? t.scanned(l.scanned) : t.notScanned, bad: false } }

/** The warehouse he scanned at last, on this phone. */
const PLACE = 'boxly-scan-place'
export const lastPlace = (): 'tijuana' | 'san_diego' => { try { return localStorage.getItem(PLACE) === 'san_diego' ? 'san_diego' : 'tijuana' } catch { return 'tijuana' } }
export const keepPlace = (p: string) => { try { localStorage.setItem(PLACE, p) } catch {} }
