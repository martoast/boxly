// node --experimental-strip-types utils/pickupVisit.test.mjs
import assert from 'node:assert/strict'
import * as V from './pickupVisit.ts'
assert.equal(V.labelName('BOXLY ANA EJEMPLO'), 'Ana Ejemplo'); assert.equal(V.labelName('Boxly - MUÑIZ LÓPEZ, ANA-LÍA'), 'Muñiz López, Ana-Lía'); assert.equal(V.labelName(' '), null); assert.equal(V.labelName(null), null); assert.equal(V.labelName('BOXLYN DEMO'), 'Boxlyn Demo')
assert.deepEqual(V.allNumbers({ state: 'some', count: 2, numbers: ['A', 'B'] }), ['A', 'B']); assert.deepEqual(V.allNumbers({ state: 'some', count: 3, numbers: ['A', 'B'] }), []); assert.deepEqual(V.allNumbers(null), [])

const v = (o = {}) => ({ id: 1, started_at: '2026-12-29T22:05:00Z', by: 'Demo Uno', expected: 12, counted: null, clerk_answer: null, scanning_at: null, finished_at: null, result: null, left_count: null, scanned: 0, paid: null, ...o })
assert.equal(V.stepOf(null), 'home'); assert.equal(V.stepOf(v()), 'count'); assert.equal(V.stepOf(v({ counted: 9 })), 'scan'); assert.equal(V.stepOf(v({ counted: 0 })), 'scan'); assert.equal(V.stepOf(v({ counted: 9, finished_at: 'x' })), 'home')
const show = (x, l = 'es') => V.visitSteps(x, l).map((s) => `${s.state}:${s.text}${s.note ? ` (${s.note})` : ''}`)
assert.deepEqual(show(v()), ['done:Empezó', 'now:Contando', 'todo:Resultado'])
const live = v({ counted: 12, scanning_at: '2026-12-29T22:12:00Z', scanned: 5, clerk_answer: 'all', paid: { at: '2026-12-29T22:11:00Z', count: 12, amount_cents: 1200 } })
assert.deepEqual(show(live), ['done:Empezó', 'done:Le dieron 12 de 12', 'done:Pagó $12', 'now:Escaneando', 'todo:Resultado']); assert.equal(V.visitTitle(live, 'es'), 'Lleva 5 de 12'); assert.equal(V.visitShare(live), 42)
assert.deepEqual(show(v({ counted: 9, clerk_answer: 'not_there', scanned: 7, finished_at: '2026-12-29T22:40:00Z', result: 'left', left_count: 2 })), ['done:Empezó', 'bad:Le dieron 9 de 12 (El buzón no tiene los otros 3)', 'bad:Escaneó 7 de 9, no encontró 2'])
assert.ok(show(v({ counted: 12, clerk_answer: 'rest_given', finished_at: 'x', result: 'complete', scanned: 12, paid: null, finished_at: '2026-12-29T22:40:00Z' }))[1].includes('se los dieron'))
assert.equal(show(v({ expected: null, counted: 6 }))[1], 'done:Le dieron 6'); assert.equal(V.visitShare(v({ counted: 0 })), 0)
const over = (o) => show(v({ finished_at: '2026-12-29T22:40:00Z', result: 'complete', left_count: 0, ...o })).at(-1)
assert.equal(over({ counted: 9, scanned: 9 }), 'done:Escaneó 9 de 9'); assert.equal(over({ counted: 9, scanned: 10 }), 'done:Escaneó 10 de 10'); assert.equal(over({ counted: 12, scanned: 10, result: 'left', left_count: 2 }), 'bad:Escaneó 10 de 12, no encontró 2')
assert.equal(over({ counted: 0, clerk_answer: 'not_there', result: 'left' }), 'bad:Le dieron 0 de 12 (El buzón no tiene ninguno)')
assert.equal(over({ counted: 5, scanned: 3, result: 'left', left_count: 2, finished_at: '2026-12-30T10:05:00Z' }), 'bad:Escaneó 3 de 5, faltan 2 (Nadie la terminó: se cerró sola a las 12 horas)'); assert.ok(over({ result: 'left', left_count: null, finished_at: '2026-12-30T10:05:00Z' }).startsWith('todo:Se cerró sola'))
// who gets it: the admins first, then everybody in San Diego
const mau = { role: 'employee' }, boss = { role: 'admin' }, tj = { role: 'employee', warehouse_location: 'tijuana' }
assert.deepEqual(['admins', '1', 1, '0', undefined].map((x) => [mau, boss, tj].map((u) => V.pickupOn(x, u))), [[false, true, false], [true, true, false], [true, true, false], [false, false, false], [false, false, false]])
// both languages have the same words, and English is what the warehouse sees until somebody is switched
assert.deepEqual(Object.keys(V.pickupText('es')).sort(), Object.keys(V.pickupText('en')).sort())
assert.equal(V.pickupLang({}, false), 'en'); assert.equal(V.pickupLang({}, true), 'es'); assert.equal(V.pickupLang({ pickup_language: 'es' }, false), 'es')
assert.equal(V.pickupText('en').left && V.pickupText('en').knows(1), 'The team knows 1 is missing.'); assert.equal(V.firstName('Demo Uno'), 'Demo')
console.log('pickupVisit: all passed')
