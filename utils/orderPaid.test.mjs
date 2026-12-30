// node --experimental-strip-types utils/orderPaid.test.mjs
import assert from 'node:assert/strict'
import { paidStage, paidText } from './orderPaid.ts'

const now = Date.parse('2026-12-30T05:00:00Z') // 9 p.m. of the 29th in Tijuana
const o = (more = {}) => ({ status: 'paid', order_type: 'shipping', planned_ship_date: '2026-12-30T00:00:00.000000Z', paid_at: '2026-12-28T18:00:00Z', shipped_at: null, boxes_packed: false, boxes: [{ quantity: 1 }], ...more })

assert.deepEqual([o(), o({ boxes_packed: true }), o({ status: 'awaiting_payment' }), null].map((x) => paidStage(x, now)), ['preparing', 'packed', null, null])
assert.deepEqual(paidText(o(), 'es', now), { title: 'Estamos preparando tu envío', desc: 'Fecha de envío: 30 de diciembre' })
assert.deepEqual(paidText(o({ boxes_packed: true }), 'es', now), { title: 'Tu caja ya está empacada', desc: 'Fecha de envío: 30 de diciembre' })
assert.equal(paidText(o({ boxes_packed: true, boxes: [{ quantity: 2 }] }), 'es', now).title, 'Tus cajas ya están empacadas')
assert.deepEqual(paidText(o({ boxes_packed: true }), 'en', now), { title: 'Your box is packed', desc: 'Ship date: December 30' })
console.log('ok - being packed, packed')

// the ship date itself is still today; the day after, neither "aquí" nor "enviada": nobody wrote down that it left
assert.equal(paidStage(o({ planned_ship_date: '2026-12-29' }), now), 'preparing')
for (const packed of [false, true]) {
  const late = o({ planned_ship_date: '2026-12-28', boxes_packed: packed })
  assert.equal(paidStage(late, now), 'paid')
  assert.deepEqual(paidText(late, 'es', now), { title: 'Orden pagada', desc: 'Fecha de envío: 28 de diciembre' })
}
// no ship date (older orders): only for the first days
assert.equal(paidStage(o({ planned_ship_date: null }), now), 'preparing'); assert.equal(paidStage(o({ planned_ship_date: null, paid_at: '2026-11-01T00:00:00Z' }), now), 'paid'); assert.equal(paidStage(o({ planned_ship_date: null, paid_at: null }), now), 'paid')
assert.equal(paidText(o({ planned_ship_date: null }), 'es', now).desc, 'Gracias por tu pago.')
console.log('ok - after the ship date, and without one')

// really written down
assert.deepEqual(paidText(o({ shipped_at: '2026-12-29T05:00:00Z' }), 'es', now), { title: 'Tu orden fue enviada', desc: 'El 28 de diciembre' })
assert.equal(paidStage(o({ boxes: [{ guia_number: 'X1' }] }), now), 'shipped')
assert.deepEqual(paidText(o({ order_type: 'crossing', boxes_packed: true }), 'es', now), { title: 'Orden pagada', desc: 'Gracias por tu pago.' })
console.log('ok - shipped for sure, and picked up by hand')
