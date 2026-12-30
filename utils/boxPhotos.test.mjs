// node --experimental-strip-types utils/boxPhotos.test.mjs
import assert from 'node:assert/strict'
import * as B from './boxPhotos.ts'

const o = (id, boxes, unassigned = 0) => ({ order_id: id, order_number: `B-${id}`, customer: 'Ana Torres', boxes: boxes.map((photos, i) => ({ number: i + 1, label: 'Large 66x40x38', photos, visible: photos, thumb: photos ? `t${id}.${i}` : null, told_at: null, packed: photos ? 1 : 0, confirmed_at: photos > 1 ? 'x' : null, confirmed: photos > 1 })), unassigned, needs_check: 0, holds: [], last_photo_at: null, blocked: false, customer_visible: true, messages_on: true, ready_at: null, no_box: null, packages: null, notify_at: null, cancelled: false, gone: false })
const w = (order_id, box_number, more = {}) => ({ id: `w${Math.random()}`, order_id, box_number, state: 'waiting', thumb: 'local', at: 1, ...more })

{ // days in Tijuana's time, and their names
  assert.equal(B.todayIn(B.BOX_TZ, new Date('2026-12-30T06:30:00Z')), '2026-12-29', '10:30 pm on the 29th')
  assert.equal(B.dayTitle('2026-12-29', 'es', '2026-12-29'), 'Hoy, martes 29 dic'); assert.equal(B.dayTitle('2026-12-28', 'en', '2026-12-29'), 'Yesterday, Monday Dec 28')
  assert.equal(B.dayTitle('2027-01-02', 'es', '2026-12-29'), 'Sábado 2 ene'); assert.equal(B.shiftDay('2026-12-31', 1), '2027-01-01')
  assert.ok(B.isDay('2026-02-28')); assert.ok(!B.isDay('2026-02-31')); assert.ok(!B.isDay('x'))
  assert.match(B.photoTime({ taken_at: '2026-12-29T18:42:00Z' }, 'es'), /^29 dic 2026, 10:42/); assert.equal(B.photoTime({ taken_at: null, created_at: null }, 'es'), '')
  console.log('ok - days and times')
}
{ // the API's answers, in the shapes the contract allows
  const d = B.readDay({ date: '2026-12-29', orders: [{ order_id: 1, order_number: 'B-1', customer: 'Ana', boxes: [{ number: 2, label: 'M', photos: 0, thumb: null }, { number: 1, label: 'L', photos: 3, thumb: 'x' }], unassigned: 0 }],
    pending: [{ order_id: 4, order_number: 'B-4', customer: 'Luis', number: 1, label: 'S', date: '2026-12-26' }, { order_id: 4, order_number: 'B-4', customer: 'Luis', number: 3, label: 'S', date: '2026-12-26' }] })
  assert.deepEqual(d.orders[0].boxes.map((b) => b.number), [1, 2]); assert.equal(d.pending.length, 1); assert.deepEqual(d.pending[0].boxes.map((b) => b.number), [1, 3]); assert.equal(d.pending[0].date, '2026-12-26')
  assert.equal(d.pending[0].partial, true); assert.equal(B.namesBox(d.pending[0]), true); assert.equal(B.boxTitle(3, B.boxTotal(d.pending[0]), 'es'), 'Caja 3'); assert.equal(B.boxTitle(1, 0, 'es'), 'Caja 1'); assert.equal(B.namesBox(d.orders[0]), true); assert.equal(B.namesBox({ boxes: [{ number: 1 }] }), false)
  const mine = { order_id: 9, order_number: 'B-9', customer: 'Ana' } // refused, while the page of Luis's order is open: never offered Luis's boxes
  assert.deepEqual(B.orderOfPhoto(mine, d.orders), { ...mine, boxes: [], holds: [], unknown: true }); assert.equal(B.orderOfPhoto({ order_id: d.orders[0].order_id }, d.orders), d.orders[0])
  const [two, one] = B.readOrders([{ order_id: 5, number: 3, boxes_total: 3 }, { order_id: 6, number: 1, boxes_total: 1 }]) // the API says how many the order has
  assert.equal(B.boxRows(B.readOrders([{ order_id: 7, boxes: [], unassigned: 1, unassigned_thumb: 'u.jpg' }])[0])[0].thumb, 'u.jpg')
  assert.equal(B.boxTitle(3, B.boxTotal(two), 'es'), 'Caja 3 de 3'); assert.equal(B.namesBox(two), true); assert.equal(B.namesBox(one), false)
  assert.deepEqual(B.readDay(null), { date: null, orders: [], pending: [] }); assert.equal(B.readOrders({ data: [o(1, [0])] }).length, 1)
  console.log('ok - reads the day')
}
{ // progress: boxes, not orders. Done = "es todo" said + the packed box; a photo alone, or many, never is. What is on the phone counts and is told apart; refused ones do not
  const orders = [o(1, [2]), o(2, [0, 0, 2]), o(3, []), { ...o(4, [], 2), no_box: { packed: 1, confirmed: true } }]
  assert.deepEqual(B.progress(orders), { total: 6, done: 3, onlyHere: 0, missing: 3, check: 0 })
  assert.deepEqual(B.progress(orders, [w(2, 1), w(2, 2, { state: 'refused' }), w(3, null)]), { total: 6, done: 3, onlyHere: 3, missing: 3, check: 0 })
  const here = [w(2, 1, { kind: 'table' }), w(2, 1, { kind: 'packed' }), w(3, null, { kind: 'table' }), w(3, null, { kind: 'packed' })], said = [{ order_id: 2, box_number: 1 }, { order_id: 3, box_number: null }]
  assert.equal(B.progress(orders, here).done, 3, 'nobody said it is everything'); assert.equal(B.progress(orders.map((x) => B.withConfirms(x, said)), here).done, 5)
  assert.equal(B.progress(orders.map((x) => B.withConfirms(x, said)), here.filter((x) => x.kind === 'table')).done, 3, 'and the packed box is missing'); assert.equal(B.progress(orders.map((x) => B.withConfirms(x, said)), here.filter((x) => x.kind === 'packed')).done, 3)
  assert.equal(B.progress([{ ...o(1, [9]), boxes: [{ ...o(1, [9]).boxes[0], confirmed: false, packed: 0 }] }]).done, 0, 'nine photos the old way')
  assert.equal(B.progress([{ ...orders[0], needs_check: 2 }]).check, 2)
  assert.equal(B.progress([o(1, [2])], [w(1, 1)]).onlyHere, 1, 'a box with one saved and one still here is not all saved')
  assert.deepEqual(B.progress(orders, [w(2, 1, { removed: true })]).done, 3)
  assert.deepEqual([3, 1, 0].map((missing) => B.progressText({ missing }, 'es')), ['Faltan 3 cajas', 'Falta 1 caja', 'Todas las cajas listas']); assert.equal(B.progressText({ missing: 1 }, 'en'), '1 box to go')
  console.log('ok - "3 de 6 cajas con fotos"')
}
{ // rows: one box asks nothing; no boxes yet = one row without a number; leftovers and lost numbers are shown
  assert.deepEqual(B.boxRows(o(1, [0])).map((r) => r.number), [1]); assert.deepEqual(B.boxRows(o(1, [])).map((r) => r.number), [null])
  assert.deepEqual(B.boxRows(o(1, [1, 0], 2)).map((r) => [r.number, r.photos]), [[1, 1], [2, 0], [null, 2]]); assert.equal(B.neededRows(o(1, [1, 0], 2)).length, 2)
  const lost = B.boxRows(o(1, [1]), [w(1, 3, { state: 'refused' })]); assert.deepEqual([lost[1].number, lost[1].refused, lost[1].waiting], [null, 1, 0])
  assert.equal(B.boxRows(o(1, []), [w(1, 2)])[0].waiting, 1)
  assert.equal(B.boxTitle(2, 3, 'es'), 'Caja 2 de 3'); assert.equal(B.boxTitle(1, 1, 'es'), 'Caja'); assert.equal(B.boxTitle(null, 0, 'es'), 'Caja sin registrar'); assert.equal(B.boxTitle(null, 2, 'en'), 'No box assigned')
  console.log('ok - rows and titles')
}
{ // the next box: forward, then back, skipping the ones done; nothing left = nothing offered
  const rows = B.boxRows(o(1, [0, 2, 0]), [])
  assert.equal(B.nextBox(rows, 1).number, 3); assert.equal(B.nextBox(rows, 3).number, 1); assert.equal(B.nextBox(B.boxRows(o(1, [2, 2])), 1), null); assert.equal(B.nextBox(B.boxRows(o(1, [2, 1])), 1).number, 2, 'one that was only begun');
  assert.equal(B.nextText({ ...o(1, [2, 0]), customer: 'Sandra Ejemplo' }, 2, 'es'), 'Siguiente: Sandra, caja 2'); assert.equal(B.nextText({ ...o(1, [0]), customer: 'Sandra Ejemplo' }, 1, 'en'), 'Next: Sandra'); assert.equal(B.nextBox(rows, null), null)
  console.log('ok - next box without photos')
}
{ // the list: missing first on opening; a refresh moves nothing and does not load the same picture again
  const sorted = B.missingFirst([o(1, [2]), o(2, [0]), o(3, [2, 0]), o(4, [2])]); assert.deepEqual(sorted.map((x) => x.order_id), [2, 3, 1, 4])
  const now = [o(1, [2]), o(2, [1]), o(9, [0]), o(3, [2, 0])].map((x) => ({ ...x, boxes: x.boxes.map((b) => ({ ...b, thumb: b.thumb && b.thumb + '?new' })) }))
  const r = B.refreshed(sorted, now); assert.deepEqual(r.map((x) => x.order_id), [2, 3, 1, 9])
  assert.equal(r[2].boxes[0].thumb, 't1.0'); assert.equal(r[0].boxes[0].thumb, 't2.0?new', 'a new photo: its own picture')
  assert.equal(B.refreshed(sorted, now, new Set(['t1.0']))[2].boxes[0].thumb, 't1.0?new', 'an address that expired is replaced')
  const c = B.countSent([o(1, [1, 0])], 1, 2, 'x'); assert.equal(c[0].boxes[1].photos, 1); assert.equal(B.countSent([o(1, [1])], 1, 5, null)[0].unassigned, 1)
  assert.equal(B.countSent([o(1, [2])], 1, 1, 'mesa', 'table')[0].boxes[0].thumb, 't1.0', 'the packed box stays its picture'); assert.deepEqual([B.countSent([o(1, [0])], 1, 1, 'x', 'packed')[0].boxes[0].packed, B.countSent([o(1, [])], 1, null, 'x', 'packed')[0].no_box.packed], [1, 1])
  console.log('ok - the list stays still')
}
{ // words
  assert.equal(B.markText(o(1, [0]), 'es'), 'Sin fotos'); assert.equal(B.markText(o(1, [2, 0, 0]), 'es'), 'Faltan fotos: 2 de 3'); assert.equal(B.markText(o(1, [2]), 'es'), null); assert.equal(B.markText(o(1, [1]), 'es'), 'Fotos sin terminar')
  const m = { customer: 'Ana Torres', order_number: 'B-1', total: 3, photos: 2 }
  assert.equal(B.shareMessage({ ...m, number: 2 }, 'es'), 'Hola Ana, estas son las fotos de lo que pusimos en tu caja 2 de 3 antes de cerrarla. Orden B-1. Boxly')
  assert.equal(B.shareMessage({ ...m, number: null }, 'es'), 'Hola Ana, estas son las fotos de lo que pusimos en tus cajas antes de cerrarlas. Orden B-1. Boxly')
  assert.equal(B.shareMessage({ ...m, number: 1, total: 1, photos: 1 }, 'es'), 'Hola Ana, esta es la foto de lo que pusimos en tu caja antes de cerrarla. Orden B-1. Boxly')
  assert.equal(B.fileName('B 1/2', 2, 0), 'boxly-B-1-2-caja-2-1.jpg')
  assert.equal(B.errorText({ response: { status: 422, _data: { message: 'x', errors: { box_number: ['Esta orden tiene 2 cajas.'] } } } }, 'es'), 'Esta orden tiene 2 cajas.')
  assert.match(B.errorText(new Error('fetch failed'), 'es'), /Sin conexión/); assert.match(B.errorText({ response: { status: 500, _data: { message: 'SQLSTATE' } } }, 'es'), /No se pudo/)
  console.log('ok - words')
}
{ // groups of the order page: this phone's photos are in their box, and marked
  const g = B.photoGroups({ boxes: [{ number: 1, label: 'L', photos: [{ id: 5 }] }, { number: 2, label: 'M', photos: [] }], unassigned: [{ id: 6 }] }, [w(1, 2), w(1, 9), w(2, 1)], 1)
  assert.deepEqual(g.map((x) => [x.number, x.photos.length, x.photos.filter((p) => p.local).length]), [[1, 1, 0], [2, 1, 1], [null, 2, 1]])
  assert.deepEqual(B.photoGroups({ boxes: [], unassigned: [] }).map((x) => x.number), [null])
  const res = { boxes: [{ number: 1, photos: [] }], unassigned: [] }; const p1 = { id: 4, url: 'u', order_id: 1, box_number: 1 }
  assert.equal(B.withSent(res, p1, 1).boxes[0].photos.length, 1); assert.equal(B.withSent(B.withSent(res, p1, 1), p1, 1).boxes[0].photos.length, 1); assert.equal(B.withSent(res, p1, 2), res); assert.equal(B.withSent(res, { ...p1, box_number: null }, 1).unassigned.length, 1)
  assert.deepEqual(B.customerGroups({ boxes: [{ number: 2, photos: [{ id: 1, url: 'a' }, { id: 2, url: 'b', hidden: true }] }, { number: 1, photos: [] }], unassigned: [{ id: 3, url: 'c' }] }).map((g) => [g.number, g.photos.length]), [[2, 1]]); assert.deepEqual(B.customerGroups(null), [])
  console.log('ok - photo groups')
}
{ // files: as taken unless too big or HEIC
  const p = (mime, size, width, height) => B.photoPlan({ mime, size, width, height })
  assert.deepEqual(p('image/jpeg', 2e6, 3000, 2250), { keep: true }); assert.deepEqual(p('image/jpeg', 2e6, 4032, 3024), { keep: false, width: 3000, height: 2250 })
  assert.deepEqual(p('image/jpeg', 5e6, 2000, 1500), { keep: false, width: 2000, height: 1500 }); assert.deepEqual(p('image/heic', 2e6, 4032, 3024), { keep: true, preview: { width: 2000, height: 1500 } }, 'the original untouched, and a JPEG to look at'); assert.deepEqual(p('image/heic', 9e6, 8064, 6048), { keep: false, width: 3000, height: 2250 })
  assert.equal(B.mimeOf({ type: '', name: 'IMG_1.HEIC' }), 'image/heic'); assert.equal(B.mimeOf({ name: 'a.txt', type: 'text/plain' }), 'text/plain')
  assert.equal(B.fileSrc(`${B.SPACES_HOST}2026-12/a.jpg?X-Amz-Signature=1`), '/box-photo-files/2026-12/a.jpg?X-Amz-Signature=1'); assert.equal(B.fileSrc('https://x.test/a'), 'https://x.test/a')
  console.log('ok - photo files')
}
{ // EXIF: the time the photo was taken, with the iPhone's own time zone; none = null, never a guess
  const make = (le, zone) => {
    const b = new DataView(new ArrayBuffer(300)), t = 30; let s = 'Exif\0\0'; const u16 = (o, v) => b.setUint16(t + o, v, le), u32 = (o, v) => b.setUint32(t + o, v, le), str = (o, v) => [...v].forEach((c, i) => b.setUint8(t + o + i, c.charCodeAt(0)))
    ;[...s].forEach((c, i) => b.setUint8(24 + i, c.charCodeAt(0))); str(0, le ? 'II' : 'MM'); u16(2, 42); u32(4, 8); u16(8, 1); u16(10, 0x8769); u16(12, 4); u32(14, 1); u32(18, 40)
    u16(40, zone ? 2 : 1); u16(42, 0x9003); u16(44, 2); u32(46, 20); u32(50, 100); if (zone) { u16(54, 0x9011); u16(56, 2); u32(58, 7); u32(62, 130); str(130, zone) } str(100, '2026:12:29 10:42:05')
    return b.buffer }
  assert.equal(B.exifTakenAt(make(true, '-08:00')), '2026-12-29T18:42:05.000Z'); assert.equal(B.exifTakenAt(make(false, '-08:00')), '2026-12-29T18:42:05.000Z')
  assert.equal(B.exifTakenAt(make(true, null)), new Date('2026-12-29T10:42:05').toISOString()); assert.equal(B.exifTakenAt(new ArrayBuffer(400)), null); assert.equal(B.exifTakenAt(new ArrayBuffer(3)), null)
  console.log('ok - EXIF time')
}

const at = Date.parse('2026-12-29T18:00:00Z') // 10:00 in Tijuana
const day = (boxes, more = {}) => B.readDay({ orders: [{ ...o(1, boxes), last_photo_at: '2026-12-29T17:55:00Z', ready_at: '2026-12-29T17:50:00Z', ...more }] }).orders[0]
{ // the message to the customer, in words
  const says = (x, w2 = []) => B.notice(x, w2, 'es', at)
  assert.match(says(day([2, 2])).text, /^Se le avisará a las 10:20/); assert.equal(says(day([2, 2])).action, 'block')
  assert.equal(says(day([2, 2], { messages_on: false })), null, 'nobody is told: not a word about it'); assert.equal(says(day([2, 2], { messages_on: undefined })), null)
  assert.equal(says(day([0, 0], { last_photo_at: null })), null, 'nothing to say yet')
  assert.equal(says(day([2, 0])).text, 'Se le avisará cuando todas las cajas estén listas'); assert.equal(says(day([2, 0]), [w(1, 2)]).kind, 'missing'); assert.equal(says(day([2, 2]), [w(1, 2)]).kind, 'later'); assert.equal(says(day([1])).text, 'Se le avisará cuando la caja esté lista')
  assert.deepEqual([says(day([1], { message_blocked: true })).kind, says(day([1], { message_blocked: true })).action], ['blocked', 'unblock']); assert.equal(says(day([2], { message_blocked: null })).kind, 'at')
  assert.equal(says(day([1], { holds: [{ id: 1, box_number: 1, reason: 'baterias' }], message_blocked: 'hold' })).kind, 'hold'); assert.equal(says(day([2], { holds: [{ id: 1, box_number: 1, reason: 'baterias', resolved_at: 'x' }] })).kind, 'at')
  const told = o(1, [2, 2]); told.boxes.forEach((b) => { b.told_at = '2026-12-29T17:32:00Z' }); assert.match(says(B.readOrders([told])[0]).text, /^Cliente avisado, 9:32/)
  told.boxes[1].told_at = null; assert.match(says({ ...B.readOrders([told])[0], ready_at: '2026-12-29T17:50:00Z' }).text, /^Cliente avisado de 1 de 2 cajas\. Se le avisará a las/)
  const hidden = o(1, [2]); hidden.boxes[0].visible = 0; assert.equal(says(B.readOrders([hidden])[0]).text, 'Se le avisará cuando haya una foto que pueda ver')
  assert.equal(says(day([2], { ready_at: '2026-12-29T17:00:00Z' })).kind, 'soon'); assert.equal(says(day([2], { ready_at: '2026-12-29T10:00:00Z' })).kind, 'late')
  assert.equal(says(day([1], { customer_visible: false })), null); assert.equal(says(B.readDay({ customer_visible: false, orders: [o(1, [1])] }).orders[0]), null)
  assert.match(says(day([2], { notify_at: '2026-12-29T18:05:00Z' })).text, /a las 10:05/, 'the API says when')
  assert.equal(says(day([1], { status: 'cancelled' })), null); assert.equal(B.goneText(day([1], { order_deleted: true }), 'es'), 'Orden borrada')
  assert.equal(says(day([], { unassigned: 1 })).text, 'Se le avisará cuando la orden tenga su caja registrada')
  console.log('ok - when the customer is told')
}
{ // "no se puede enviar": on its box, from the box or the order's list, once; and at once while it is still on this phone
  const x = B.readOrders([{ ...o(1, [1, 1]), holds: [{ id: 3, box_number: 2, reason: 'baterias', photo_ids: [8] }] }])[0]; x.boxes
  assert.deepEqual(B.boxRows(x).map((r) => r.hold?.id), [undefined, 3]); assert.equal(B.markText(x, 'es'), 'Revisar caja')
  // the boxes list: a mark only on the line it is about
  const y = B.readDay({ orders: [{ order_id: 1, boxes: [{ number: 1, box_id: 50, ref: '1-3-1--a', photos: 1 }, { number: 2, box_id: 51, photos: 0 }, { number: 3, box_id: 51, photos: 2, packed: 1, confirmed_at: 'x' }], holds: [{ id: 9, box_number: 1, reason: 'otro' }] }], pending: [{ order_id: 2, number: 2, box_id: 60, ref: 'r', boxes_total: 2 }] })
  assert.deepEqual(B.boxMark(y.orders[0], 50, 'es'), { text: 'Revisar caja', red: true }); assert.deepEqual(B.boxMark(y.orders[0], 51, 'es'), { text: 'Faltan fotos: 1 de 2', red: false }); assert.equal(B.boxMark(y.orders[0], 99, 'es'), null)
  assert.deepEqual([y.orders[0].boxes[0].ref, y.pending[0].boxes[0].ref], ['1-3-1--a', 'r']); assert.deepEqual(B.boxMark(y.pending[0], 60, 'es'), { text: 'Sin fotos', red: false })
  const twice = o(1, [1]); twice.boxes[0].hold = { id: 3, reason: 'otro' }; assert.equal(B.readOrders([{ ...twice, holds: [{ id: 3, box_number: 1, reason: 'otro' }] }])[0].holds.length, 1)
  const mine = B.withHolds(B.readOrders([o(1, [1, 0])])[0], [{ id: 'h', order_id: 1, box_number: 2, reason: 'otro', note: null, at, photos: [{ id: 'c', photo_id: null }, { id: null, photo_id: 4 }] }])
  assert.deepEqual([B.boxRows(mine)[1].hold.waiting, mine.holds[0].photo_ids], [true, ['c', 4]])
  assert.equal(B.boxRows(B.readOrders([{ ...o(1, []), holds: [{ id: 1, box_number: null, reason: 'otro' }] }])[0])[0].hold.id, 1); assert.equal(B.boxRows(B.readOrders([{ ...o(1, [1]), holds: [{ id: 1, box_number: null, reason: 'otro' }] }])[0]).length, 2)
  assert.equal(B.reasonText('baterias', 'es'), 'Baterías'); assert.equal(B.reasonText('algo', 'es'), 'algo'); assert.equal(B.resolutionText('devolver', 'en'), 'It is returned')
  console.log('ok - holds')
}
{ // the order page's answer reads like a line of the day
  const x = B.readDetail({ order: { order_id: 5, order_number: 'B-5', customer: { name: 'Eva' }, last_photo_at: 'x' }, boxes: [{ number: 1, label: 'L', photos: [{ id: 1, hidden: true, thumb_url: 'a' }, { id: 2, thumb_url: 'b' }] }], unassigned: [{ id: 3, needs_check: true }] })
  assert.deepEqual([x.order_id, x.customer, x.boxes[0].photos, x.boxes[0].visible, x.boxes[0].thumb, x.unassigned, x.needs_check], [5, 'Eva', 2, 1, 'b', 1, 1])
  assert.deepEqual(B.sentTo({ id: 1, order_id: 9, box_number: null }, { order_id: 1, box_number: 2 }), { order_id: 9, box_number: null }); assert.deepEqual(B.sentTo({ id: 1 }, { order_id: 1, box_number: 2 }), { order_id: 1, box_number: 2 }); assert.equal(B.sentTo({ id: 1, deleted: true }, {}), null)
  console.log('ok - one order')
}
{ // taken again: the new one in the place of the old one, on screen at once and in the answer once saved, and the old one under "Fotos anteriores"
  const res = { boxes: [{ number: 1, photos: [{ id: 1, client_id: 'a' }, { id: 2, client_id: 'b' }] }, { number: 2, photos: [] }], unassigned: [{ id: 3 }] }
  const wait = (id, replaces, box_number = 1, state = 'waiting') => ({ id, order_id: 7, box_number, state, thumb: null, at, replaces })
  const ids = (g) => g.photos.map((p) => p.id)
  const g = B.photoGroups(res, [wait('n', 1), wait('m', 'n'), wait('k', 'b', 1, 'refused'), wait('l', 3, null), wait('z', null)], 7)
  assert.deepEqual(g.map(ids), [['m', 2, 'k', 'z'], [], ['l']], 'a refused one changes nothing: both show'); assert.equal(res.boxes[0].photos[0].id, 1)
  const done = (of, box_number, more) => B.withSent(res, { id: 9, url: 'u', order_id: 7, box_number, retake: { of, done: true }, ...more }, 7), all = (r) => [...r.boxes.map((b) => b.photos.map((p) => p.id)), r.unassigned.map((p) => p.id)]
  assert.deepEqual(all(done(1, 1)), [[9, 2], [], [3]]); assert.deepEqual(all(done(3, null)), [[1, 2], [], [9]]); assert.deepEqual(all(done(1, 2)), [[2], [9], [3]], 'the old one had been moved'); assert.deepEqual(all(done(1, 1, { retake: { of: 1, done: false, kept: 'proof' } })), [[1, 2, 9], [], [3]])
  assert.deepEqual(B.replacedPhotos({ ...res, replaced: [{ id: 5, box_number: 2 }, { id: 6, box_number: 8 }] }).map((p) => [p.id, p.box_number]), [[5, 2], [6, null]]); assert.deepEqual(B.replacedPhotos({}), [])
  console.log('ok - a photo taken again')
}
{ // few words: when, which box, and the order's number only when it is needed
  const now = new Date('2026-12-29T22:30:00Z')
  assert.match(B.whenText({ taken_at: '2026-12-29T22:29:00Z' }, 'es', now), /^Hoy, 2:29 p\.\sm\.$|^Hoy, 2:29 p\.m\.$/); assert.match(B.whenText({ taken_at: '2026-12-28T22:29:00Z' }, 'es', now), /^28 dic, 2:29/); assert.match(B.whenText({ taken_at: '2026-12-29T22:29:00Z' }, 'en', now), /^Today, 2:29\sPM$/)
  assert.match(B.whenText({ taken_at: null, created_at: '2026-12-29T22:29:00Z' }, 'es', now), /^Recibida hoy, 2:29/, 'never as if it were taken then'); assert.equal(B.whenText({ taken_at: null, created_at: null }, 'es', now), '')
  const boxes = (...l) => ({ boxes: l.map((label, i) => ({ number: i + 1, label })) })
  assert.equal(B.sizeOf(boxes('Large 66x40x38', 'Extra Large 80x50x50'), 2), 'Extra Large'); assert.equal(B.sizeOf(boxes('Large 66x40x38', 'Large 60x40x38'), 1), 'Large 66x40x38', 'two called the same: with measures'); assert.equal(B.sizeOf(boxes('Large 66x40x38', 'Large 66x40x38'), 1), 'Large'); assert.equal(B.sizeOf(boxes(null), 1), '')
  assert.deepEqual(B.withTwins([{ order_id: 1, customer: 'Ana' }, { order_id: 2, customer: 'Eva' }, { order_id: 3, customer: 'Ana' }]).map((o) => !!o.twin), [true, false, true])
  console.log('ok - few words')
}
{ // the packed box first, then its things as they were taken, also with one still on this phone
  const res = { boxes: [{ number: 1, photos: [{ id: 1, kind: 'table' }, { id: 2, kind: 'packed' }, { id: 3, kind: 'table' }] }], unassigned: [] }
  assert.deepEqual(B.photoGroups(res).map((g) => g.photos.map((p) => p.id)), [[2, 1, 3]])
  assert.deepEqual(B.photoGroups({ ...res, boxes: [{ number: 1, photos: [{ id: 1, kind: 'table' }] }] }, [{ ...w(1, 1), id: 'b', kind: 'packed' }], 1)[0].photos.map((p) => p.id), ['b', 1])
  console.log('ok - the packed box first')
}
