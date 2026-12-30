// WHAT A PAID ORDER SAYS TO ITS CUSTOMER (Alex 2026-12-29). Orders stay 'paid' after they ship: nobody marks 'shipped' and there are no tracking
// numbers in practice. So only what is known is said: being packed or packed until its ship date is over, "enviada" when it was really written
// down, and after that date nothing but the date itself.
type Order = { status: string, order_type?: string | null, planned_ship_date?: string | null, paid_at?: string | null, shipped_at?: string | null, boxes_packed?: boolean, boxes?: { guia_number?: string | null, quantity?: number | null }[] }
export type PaidStage = 'preparing' | 'packed' | 'shipped' | 'paid'

const TZ = 'America/Tijuana'
const NO_DATE_DAYS = 14 // paid this long ago and no ship date written down: it may well be gone
const day = (at: string | number | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at))

/** null: not a paid order. */
export function paidStage(o: Order | null | undefined, now = Date.now()): PaidStage | null {
  if (o?.status !== 'paid') return null
  if (o.order_type === 'crossing') return 'paid' // he picks it up himself
  if (o.shipped_at || o.boxes?.some((b) => b.guia_number)) return 'shipped'
  const over = o.planned_ship_date ? o.planned_ship_date.slice(0, 10) < day(now) : !o.paid_at || now - Date.parse(o.paid_at) > NO_DATE_DAYS * 86_400_000
  return over ? 'paid' : o.boxes_packed ? 'packed' : 'preparing'
}

export function paidText(o: Order, lang: 'es' | 'en', now = Date.now()): { title: string, desc: string } {
  const es = lang === 'es', stage = paidStage(o, now)
  // a date is a day, not a moment: never moved by a time zone
  const date = (ymd: string) => new Intl.DateTimeFormat(es ? 'es-MX' : 'en-US', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(`${ymd}T12:00:00Z`))
  const planned = o.planned_ship_date && o.order_type !== 'crossing' ? `${es ? 'Fecha de envío' : 'Ship date'}: ${date(o.planned_ship_date.slice(0, 10))}` : ''
  const thanks = es ? 'Gracias por tu pago.' : 'Thank you for your payment.'
  if (stage === 'shipped') return { title: es ? 'Tu orden fue enviada' : 'Your order was shipped', desc: o.shipped_at ? `${es ? 'El' : 'On'} ${date(day(o.shipped_at))}` : '' }
  if (stage === 'packed') {
    const many = (o.boxes || []).reduce((n, b) => n + (Number(b.quantity) || 1), 0) > 1
    return { title: es ? (many ? 'Tus cajas ya están empacadas' : 'Tu caja ya está empacada') : many ? 'Your boxes are packed' : 'Your box is packed', desc: planned || thanks }
  }
  if (stage === 'preparing') return { title: es ? 'Estamos preparando tu envío' : 'We are preparing your shipment', desc: planned || thanks }
  return { title: es ? 'Orden pagada' : 'Order paid', desc: planned || thanks }
}
