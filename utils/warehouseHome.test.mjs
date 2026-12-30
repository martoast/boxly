// node --experimental-strip-types utils/warehouseHome.test.mjs
import assert from 'node:assert/strict'
import { current, homeText, isLate, liveSteps, missingCount, phrase, result, seesAll, when, who } from './warehouseHome.ts'
import { pickupOn } from './pickupVisit.ts'

const boss = { role: 'employee', team: 'warehouse', warehouse_location: 'tijuana', sees_all_warehouses: true }
const others = [{ role: 'employee', team: 'warehouse', warehouse_location: 'san_diego', sees_all_warehouses: false }, { role: 'employee', team: 'warehouse', warehouse_location: 'tijuana' }, { role: 'employee', team: 'shopping' }, { role: 'customer', sees_all_warehouses: true }, { role: 'admin' }, null]

// only he has this home
assert.equal(seesAll(boss), true)
for (const u of others) assert.equal(seesAll(u), false)

// the guided pickup: him and the admins while it is for admins; the rest as before
assert.deepEqual(['admins', '1', 'off'].map((s) => pickupOn(s, boss)), [true, true, false])
assert.deepEqual(others.map((u) => pickupOn('admins', u)), [false, false, false, true, true, false]) // a customer is never asked: no page of his has it
assert.deepEqual(others.slice(0, 2).map((u) => pickupOn('1', u)), [true, false])

// earlier days: only the day before
assert.deepEqual(['2026-12-29', '2026-12-28', '2026-12-27', null].map((date) => isLate({ date }, '2026-12-29')), [true, true, false, false])

// one phrase
const o = { enabled: true, visits: [], waiting: { state: 'none', count: null }, missing: [], missing_more: 0, last: [] }
const v = { id: 1, mine: false, by: 'Mau Prueba', people: ['Mau Prueba'], started_at: '2026-12-29T22:05:00Z', expected: 12, counted: 12, clerk_answer: 'all', scanning_at: '2026-12-29T22:09:00Z', scanned: 5, finished_at: null, result: null, left_count: null, paid: { at: '2026-12-29T22:08:00Z', count: 12, amount_cents: 1200 } }
const row = { notice_id: 1, tracking: 'X', carrier: null, announced_at: '2026-12-28T20:00:00Z' }
const say = (x) => phrase({ ...o, ...x }, 'en').text
assert.equal(phrase(null, 'en').text, '')
assert.equal(say({}), 'All good')
assert.equal(say({ waiting: { state: 'some', count: 12 } }), '12 waiting')
assert.equal(say({ waiting: { state: 'some', count: 12 }, missing: [row], missing_more: 1 }), '2 missing')
assert.equal(say({ missing: [row], visits: [v] }), '5 of 12 scanned')
assert.equal(say({ visits: [{ ...v, counted: null }] }), 'At the counter')
assert.equal(say({ waiting: { state: 'stopped', count: null } }), 'No notices') // never "All good" when nobody is telling us
assert.equal(phrase({ ...o, visits: [v] }, 'en').live, true)
assert.equal(missingCount({ ...o, missing: [row], missing_more: 2 }), 3)

// the steps: no money, and the design's words
const steps = liveSteps(v, 'en')
assert.deepEqual(steps.map((s) => [s.text, s.state]), [['Started', 'done'], ['Got 12 of 12', 'done'], ['Scanning', 'now'], ['Result', 'todo']])
assert.ok(!JSON.stringify(steps).includes('$'))
assert.equal(liveSteps({ ...v, counted: 9, clerk_answer: 'not_there' }, 'en')[1].note, 'The PO box does not have the other 3')
assert.equal(who(v, 'en'), 'Mau is scanning')
assert.equal(who({ ...v, counted: null }, 'en'), 'Mau is at the counter')
assert.equal(who({ ...v, mine: true }, 'en'), 'You are scanning')
assert.equal(who({ ...v, mine: true, people: ['Mau Prueba', 'Eric Prueba'] }, 'en'), 'Mau + Eric are scanning')
assert.equal(who(v, 'es'), 'Mau está escaneando')

// Mau with the everyday scanner: the same look, without a counter step
const plain = { ...o, last: [{ key: 's1', started_at: '2026-12-29T22:05:00Z', at: '2026-12-29T22:09:00Z', by: 'Mau Prueba', announced: 12, scanned: 5, missing: 0, done: false }] }
assert.deepEqual([phrase(plain, 'en').text, phrase(plain, 'en').live, who(current(plain), 'en')], ['5 of 12 scanned', true, 'Mau is scanning'])
assert.deepEqual(liveSteps(current(plain), 'en').map((s) => s.text), ['Started', 'Scanning', 'Result'])
assert.equal(phrase({ ...plain, last: [{ ...plain.last[0], announced: 3 }] }, 'en').text, '5 scanned')
assert.equal(phrase({ ...plain, last: [{ ...plain.last[0], scanned: 0 }] }, 'en').text, 'Not scanned yet')
assert.equal(current({ ...plain, last: [{ ...plain.last[0], done: true }] }), null)
assert.equal(current({ ...plain, visits: [v] }), v)

// a line per pickup
assert.deepEqual(result({ scanned: 12, missing: 0 }, 'en'), { text: '12 scanned', bad: false })
assert.deepEqual(result({ scanned: 10, missing: 2 }, 'en'), { text: '2 missing', bad: true })
assert.equal(result({ scanned: 0, missing: 0 }, 'en').text, 'Not scanned yet')
assert.equal(when('2026-12-29T22:31:00Z', 'en', new Date('2026-12-30T01:00:00Z')).replace(/\s/g, ' '), 'Today, 2:31 PM')
assert.equal(when('2026-12-28T17:40:00Z', 'en', new Date('2026-12-30T01:00:00Z')).replace(/\s/g, ' '), 'Dec 28, 9:40 AM')

const keys = (x, p = '') => Object.entries(x).flatMap(([k, y]) => (typeof y === 'object' ? keys(y, `${p}${k}.`) : [`${p}${k}`])).sort()
assert.deepEqual(keys(homeText('en')), keys(homeText('es')))
assert.equal(homeText('en').boxes(1), 'box to\nphotograph')
console.log('warehouseHome ok')
