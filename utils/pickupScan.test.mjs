// node --experimental-strip-types utils/pickupScan.test.mjs
import assert from 'node:assert/strict'
import * as P from './pickupScan.ts'

const V = 7
/** A phone: the state, the clock, and every effect asked for. */
function phone(target) {
  const p = { s: P.start(V, target, 0), t: 0, fx: [], n: 0,
    send({ quick, ...e }) { if (!quick && ['pick', 'unknown', 'other', 'retake'].includes(e.type)) p.t += 500 // a person needs to read first
      const r = P.next(p.s, { now: p.t, ...e }); p.s = r.state; p.fx.push(...r.effects); return r.effects },
    wait(ms) { for (const end = p.t + ms; p.t < end;) { p.t += 100; p.send({ type: 'tick' }) } },
    shoot(tracking, o = {}) { const id = `s${++p.n}`; p.send({ type: 'shot', id }); p.t += 900; p.send({ type: 'read', id, tracking, name: o.name ?? 'ANA E', anyway: o.anyway }); return id },
    saved(id, row = {}, more = {}) { p.t += 400; p.send({ type: 'saved', id, ...more, row: { id: 100 + p.n, tracking_number: `T${p.n}`, match_status: 'matched', customer: { id: 1, name: 'Ana Ejemplo' }, visit_id: V, ...row } }) },
    ok(tracking, row = {}) { const id = p.shoot(tracking); p.saved(id, { tracking_number: tracking, ...row }); return id },
    did: (k) => p.fx.filter((f) => f.do === k),
    reload() { p.s = P.unpack(P.pack(p.s), V, p.t) } }
  return p
}
const ANA = { id: 1, name: 'Karla Modelo', city: 'Villa Prueba' }
let n = 0
const test = (name, fn) => { fn(); n++; console.log('ok -', name) }

test('sure: green with the name, counted, no tap, the camera ready at once', () => {
  const p = phone(3), id = p.shoot('T1')
  assert.equal(p.s.phase, 'saving'); assert.equal(P.done(p.s), 0); assert.equal(P.canShoot(p.s), false)
  p.saved(id)
  assert.equal(p.s.phase, 'aim'); assert.equal(p.s.note.kind, 'got'); assert.equal(p.s.note.name, 'Ana Ejemplo'); assert.equal(P.done(p.s), 1); assert.equal(P.canShoot(p.s), true)
  assert.deepEqual(p.did('signal').map((f) => f.kind), ['ok'])
  p.wait(P.GOT_MS); assert.equal(p.s.note, null)
})
test('one at a time: nothing is accepted while one is being read, saved or asked about', () => {
  const p = phone(5), id = p.shoot('T1')
  p.send({ type: 'shot', id: 'x' }); assert.equal(p.s.now.id, id); assert.equal(p.did('save').length, 1)
  p.saved(id, { match_status: 'none', customer: null }); assert.equal(p.s.phase, 'ask')
  p.send({ type: 'shot', id: 'y' }); assert.equal(p.s.phase, 'ask')
})
test('not sure: asks with the customers that came with the answer; one tap settles it', () => {
  const p = phone(3), id = p.shoot('T1')
  p.saved(id, { match_status: 'ambiguous', customer: null, recipient_name: 'Karla M', candidates: [ANA] })
  assert.equal(p.s.phase, 'ask'); assert.equal(p.s.now.name, 'Karla M'); assert.equal(p.did('ask').length, 0); assert.equal(P.shown(p.s), 0)
  p.send({ type: 'pick', customer: ANA })
  assert.equal(p.s.phase, 'aim'); assert.equal(p.s.note.name, 'Karla Modelo'); assert.equal(P.shown(p.s), 1)
  assert.deepEqual(p.did('answer')[0].answer, { scanId: 101, body: { user_id: 1, needs_check: false } })
  p.send({ type: 'answered', scanId: 101 }); assert.equal(p.s.answers.length, 0)
})
test('not sure and no customers in the answer: they are fetched, and only for that package', () => {
  const p = phone(3), id = p.shoot('T1')
  p.saved(id, { match_status: 'none' }); assert.equal(p.did('ask')[0].item.scanId, 101)
  p.send({ type: 'candidates', scanId: 999, list: [ANA] }); assert.equal(p.s.now.candidates, null)
  p.send({ type: 'candidates', scanId: 101, list: [ANA] }); assert.equal(p.s.now.candidates.length, 1)
})
test('search: a customer found by typing is the same one tap', () => {
  const p = phone(3); p.saved(p.shoot('T1'), { match_status: 'none', candidates: [] })
  p.send({ type: 'pick', customer: { id: 55, name: 'Carla Demo' } }); assert.equal(p.did('answer')[0].answer.body.user_id, 55); assert.equal(P.done(p.s), 1)
})
test('"I don\'t know" goes to the team\'s list; return / Boxly / not a customer are dismissed', () => {
  const p = phone(4)
  p.saved(p.shoot('T1'), { match_status: 'none', candidates: [] }); p.send({ type: 'unknown' })
  p.saved(p.shoot('T2'), { match_status: 'none', candidates: [] }); p.send({ type: 'other', reason: 'return' })
  assert.deepEqual(p.did('answer').map((f) => f.answer.body), [{ needs_check: true }, { dismiss: 'return' }]); assert.equal(P.done(p.s), 2); assert.equal(p.s.phase, 'aim')
})
test('unreadable: "Move closer", tries again by itself, the photo anyway after 4 s, then whose it is', () => {
  const p = phone(3)
  p.send({ type: 'look', view: 'far' }); assert.equal(P.closer(p.s, p.t), false); p.wait(600); assert.equal(P.closer(p.s, p.t), true); assert.equal(P.offerAnyway(p.s, p.t), false)
  p.shoot(null); assert.equal(p.s.phase, 'aim'); assert.equal(p.did('again').length, 1); assert.equal(p.did('save').length, 0); assert.equal(P.closer(p.s, p.t), true)
  p.wait(2600); assert.equal(P.offerAnyway(p.s, p.t), true)
  const id = p.shoot(null, { anyway: true }); assert.equal(p.s.phase, 'saving')
  p.saved(id, { tracking_number: null, needs_check: true }); assert.equal(p.s.phase, 'ask') // a sure name without a number still asks, as today
  p.send({ type: 'pick', customer: ANA }); assert.deepEqual(p.did('answer')[0].answer.body, { user_id: 1 }); assert.deepEqual(p.s.seen, ['id:102'])
})
test('unreadable: a typed number is saved with the answer and is then known', () => {
  const p = phone(3); const id = p.shoot(null, { anyway: true }); p.saved(id, { tracking_number: null })
  p.send({ type: 'pick', customer: ANA, tracking: ' T99 ' }); assert.deepEqual(p.did('answer')[0].answer.body, { user_id: 1, tracking_number: 'T99', needs_check: false }); assert.deepEqual(p.s.seen, ['T99'])
})
test('unreadable: a flicker does not start the wait again, putting the box down does', () => {
  const p = phone(3); p.send({ type: 'look', view: 'far' }); p.wait(1000); p.send({ type: 'look', view: 'none' }); p.wait(300); p.send({ type: 'look', view: 'far' }); assert.equal(p.s.unread, 0)
  p.send({ type: 'look', view: 'none' }); p.wait(P.LOST_MS + 100); p.send({ type: 'look', view: 'none' }); assert.equal(p.s.unread, null)
})
test('same package twice: "Already scanned", not counted, not sent', () => {
  const p = phone(5); p.ok('T1'); p.ok('T2'); p.shoot('T1')
  assert.equal(p.s.note.kind, 'again'); assert.equal(P.done(p.s), 2); assert.equal(p.did('save').length, 2); assert.equal(P.canShoot(p.s), true)
})
test('repeated and nobody had said whose it is: he is asked then, and his answer goes to that package (Alex, first real pickup)', () => {
  const p = phone(26); p.saved(p.shoot('T1'), { tracking_number: 'T1', match_status: 'ambiguous', customer: null, candidates: [] }); p.send({ type: 'unknown' }); p.send({ type: 'answered', scanId: 101 })
  p.ok('T2'); assert.equal(P.done(p.s), 2)
  p.shoot('T1'); assert.equal(p.s.phase, 'ask'); assert.equal(p.s.now.scanId, 101); assert.equal(P.canShoot(p.s), false); assert.equal(P.shown(p.s), 2); assert.equal(p.did('save').length, 2)
  p.send({ type: 'pick', customer: ANA }); assert.deepEqual(p.did('answer').at(-1).answer, { scanId: 101, body: { user_id: 1, needs_check: false } }); assert.equal(p.s.phase, 'aim'); assert.equal(P.done(p.s), 2)
  p.t += 9000; p.ok('T3'); p.shoot('T1'); assert.equal(p.s.phase, 'aim'); assert.equal(p.s.note.kind, 'again'); assert.equal(p.s.note.name, 'Karla Modelo') // settled: said, not asked again
})
test('"I don\'t know" and the box still in front of the camera: not asked again at once', () => {
  const p = phone(5); p.saved(p.shoot('T1'), { tracking_number: 'T1', match_status: 'none', customer: null, candidates: [] }); p.send({ type: 'unknown' })
  for (let i = 0; i < 6; i++) { p.t += 900; p.shoot('T1'); assert.equal(p.s.phase, 'aim') }
})
test('repeated with a customer: the name is said and a tap changes it, also after a reload', () => {
  const p = phone(9); p.ok('T1'); p.ok('T2'); p.reload(); p.shoot('T1'); assert.equal(p.s.note.kind, 'again'); assert.equal(p.s.note.name, 'Ana Ejemplo'); assert.equal(P.canShoot(p.s), true)
  p.send({ type: 'reopen' }); assert.equal(p.s.phase, 'ask'); p.send({ type: 'pick', customer: ANA }); assert.deepEqual(p.did('answer').at(-1).answer, { scanId: 101, body: { user_id: 1, needs_check: false } }); assert.equal(P.done(p.s), 2)
})
test('repeated for the API only: one of this visit without a customer is asked about, an old one is only said', () => {
  const p = phone(9); p.saved(p.shoot('HERS'), { tracking_number: 'HERS', duplicate: true, match_status: 'none', customer: null, candidates: [] }, { scanned: 1 }); assert.equal(p.s.phase, 'ask'); p.send({ type: 'pick', customer: ANA }); assert.equal(P.done(p.s), 1)
  p.saved(p.shoot('OLD'), { tracking_number: 'OLD', duplicate: true, visit_id: null, match_status: 'none', customer: null }); assert.equal(p.s.phase, 'aim'); assert.equal(p.s.note.kind, 'again')
})
test('kept without a signal and then shown again: one question, not another at the end', () => {
  const p = phone(3), id = p.shoot('T1'); p.send({ type: 'dropped', id }); p.saved(id, { tracking_number: 'T1', match_status: 'none', customer: null, candidates: [] }); assert.equal(P.questions(p.s), 1)
  p.ok('T2'); p.shoot('T1'); assert.equal(p.s.phase, 'ask'); assert.equal(P.questions(p.s), 0); p.send({ type: 'pick', customer: ANA }); p.ok('T3'); p.wait(4000); assert.equal(p.s.phase, 'end')
})
test('the package just done still in front of the camera is not called repeated', () => {
  const p = phone(5); p.ok('T1'); p.t += 2000; p.shoot('T1'); assert.notEqual(p.s.note?.kind, 'again'); assert.equal(P.done(p.s), 1)
  p.t += P.LINGER_MS; p.shoot('T1'); assert.equal(p.s.note.kind, 'again')
})
test('the package just done, put down and shown again: said, once, and never while he only holds it there', () => {
  const p = phone(5), look = (fresh) => { const id = `l${p.t}`; p.send({ type: 'shot', id }); p.send({ type: 'read', id, tracking: 'T1', name: null, fresh }) }
  p.ok('T1'); for (let i = 0; i < 12; i++) { p.t += 900; look(false) } assert.notEqual(p.s.note?.kind, 'again') // 11 s in front of the camera
  p.t += 900; look(true); assert.notEqual(p.s.note?.kind, 'again') // it left and came back within 2 s: he is putting it down
  p.t += 900; look(false); p.t += 900; look(false); assert.equal(p.s.note.kind, 'again') // it is still there: he is scanning it
  p.s = { ...p.s, note: null }; p.t += 900; look(false); assert.equal(p.s.note, null); assert.equal(P.done(p.s), 1)
})
test('unreadable: the wait counts from when he showed it, also the time the photo took', () => {
  const p = phone(3); p.t = 5000; p.send({ type: 'shot', id: 'a', took: 2400 }); p.t += 300; p.send({ type: 'read', id: 'a', tracking: null, name: null })
  assert.equal(P.closer(p.s, p.t), true); p.t += 1300; assert.equal(P.offerAnyway(p.s, p.t), true)
})
test('repeated for the API only: an old package is not counted, one the other person scanned is, once', () => {
  const p = phone(5)
  p.saved(p.shoot('OLD'), { tracking_number: 'OLD', duplicate: true, visit_id: null }); assert.equal(p.s.note.kind, 'again'); assert.equal(P.done(p.s), 0)
  p.saved(p.shoot('HERS'), { tracking_number: 'HERS', duplicate: true }, { scanned: 1 }); assert.equal(p.s.note.kind, 'again'); assert.equal(P.done(p.s), 1)
  p.send({ type: 'sync', scanned: 2 }); assert.equal(P.done(p.s), 2); p.saved(p.shoot('MINE'), { tracking_number: 'MINE' }, { scanned: 3 }); assert.equal(P.done(p.s), 3)
})
test('the same package by its other number (UPS and USPS on one label): said, not counted', () => {
  const p = phone(5); p.saved(p.shoot('UPS1'), { tracking_number: 'UPS1' }, { scanned: 1, added: 1 }); p.t += 9000
  p.saved(p.shoot('USPS1'), { tracking_number: 'USPS1' }, { scanned: 1, added: 0 }); assert.equal(p.s.note.kind, 'again'); assert.equal(P.done(p.s), 1)
})
test('two people: what the other one scans counts, what waits on this phone is never counted twice', () => {
  const p = phone(9); p.saved(p.shoot('T1'), { tracking_number: 'T1' }, { scanned: 3 }); assert.equal(P.done(p.s), 3)
  const id = p.shoot('T2'); p.send({ type: 'dropped', id }); assert.equal(P.done(p.s), 4); p.send({ type: 'sync', scanned: 4 }); assert.equal(P.done(p.s), 5)
  p.saved(id, { tracking_number: 'T2' }, { scanned: 5 }); assert.equal(P.done(p.s), 5)
})
test('another phone, or a lost memory: the count is the API\'s, and its open questions come at the end', () => {
  const p = phone(3); p.send({ type: 'sync', scanned: 2, asks: [{ id: 44, recipient_name: 'Karla M', tracking_number: 'T44', candidates: [ANA] }] }); assert.equal(P.done(p.s), 2); assert.equal(P.questions(p.s), 1)
  p.send({ type: 'sync', scanned: 2, asks: [{ id: 44, recipient_name: 'Karla M', candidates: [ANA] }] }); assert.equal(P.questions(p.s), 1)
  p.saved(p.shoot('T3'), { tracking_number: 'T3' }, { scanned: 3 }); p.wait(1000); assert.equal(p.s.phase, 'questions'); p.send({ type: 'pick', customer: ANA }); p.wait(P.NEXT_ASK_MS); assert.equal(P.done(p.s), 3); assert.equal(p.s.phase, 'end')
  assert.deepEqual(p.did('answer')[0].answer, { scanId: 44, body: { user_id: 1, needs_check: false } })
})
test('no signal: kept after 3 s, "Saved", counted, he goes on; the late answer changes nothing', () => {
  const p = phone(3), id = p.shoot('T1'); p.wait(2900); assert.equal(p.s.phase, 'saving'); p.wait(200)
  assert.equal(p.s.phase, 'aim'); assert.equal(p.s.note.kind, 'saved'); assert.equal(P.done(p.s), 1); assert.equal(P.drained(p.s), false)
  p.ok('T2'); p.saved(id, { tracking_number: 'T1' }); assert.equal(p.s.later.length, 0); assert.equal(P.done(p.s), 2); assert.equal(P.drained(p.s), true)
})
test('no signal: a lost connection is kept at once, without the 3 s', () => {
  const p = phone(3), id = p.shoot('T1'); p.send({ type: 'dropped', id }); assert.equal(p.s.note.kind, 'saved'); assert.equal(P.done(p.s), 1)
})
test('no signal: the API had it already (its answer was lost): counted once, not repeated', () => {
  const p = phone(3), id = p.shoot('T1'); p.send({ type: 'dropped', id }); p.saved(id, { tracking_number: 'T1', duplicate: true }); assert.equal(P.done(p.s), 1); assert.equal(p.s.later.length, 0)
  const b = p.shoot('T2'); p.send({ type: 'dropped', id: b }); p.saved(b, { tracking_number: 'T2', duplicate: true, visit_id: V }); assert.equal(P.done(p.s), 2)
  const c = p.shoot('T3'); p.send({ type: 'dropped', id: c }); p.saved(c, { tracking_number: 'T3', duplicate: true, visit_id: 3 }); assert.equal(P.done(p.s), 2) // another day's package
})
test('no signal: what needs a person is asked at the end, one by one, before the finish', () => {
  const p = phone(3), a = p.shoot('T1'); p.send({ type: 'dropped', id: a }); const b = p.shoot('T2'); p.send({ type: 'dropped', id: b })
  p.saved(a, { id: 1, tracking_number: 'T1', match_status: 'ambiguous', candidates: [ANA] }); assert.equal(p.s.phase, 'aim')
  p.saved(b, { id: 2, tracking_number: 'T2', match_status: 'none' }); p.ok('T3')
  assert.equal(p.did('end').length, 0); p.wait(1000); assert.equal(p.s.phase, 'questions'); assert.equal(P.questions(p.s), 2)
  p.send({ type: 'pick', customer: ANA }); assert.equal(p.s.now, null); assert.equal(p.s.note.name, 'Karla Modelo'); p.wait(P.NEXT_ASK_MS); assert.equal(P.questions(p.s), 1); assert.equal(p.s.now.scanId, 2); assert.equal(p.did('ask').length, 1); assert.equal(p.did('end').length, 0)
  p.send({ type: 'unknown' }); p.wait(P.NEXT_ASK_MS); assert.equal(p.s.phase, 'end'); assert.deepEqual(p.did('end'), [{ do: 'end', result: 'complete', left: 0 }]); assert.equal(P.done(p.s), 3)
})
test('no signal at the end: he is not held; a last moment, then done', () => {
  const p = phone(1), id = p.shoot('T1'); p.send({ type: 'dropped', id }); p.wait(1000); assert.equal(p.s.phase, 'wrap'); p.wait(P.WRAP_MS); assert.equal(p.s.phase, 'end'); assert.equal(P.drained(p.s), false)
  p.saved(id, { tracking_number: 'T1' }); assert.equal(P.drained(p.s), true); assert.equal(p.did('end').length, 1)
})
test('no signal at the end: an answer in that last moment that needs a person is still asked', () => {
  const p = phone(1), id = p.shoot('T1'); p.send({ type: 'dropped', id }); p.wait(1000); p.saved(id, { tracking_number: 'T1', match_status: 'none', candidates: [] }); assert.equal(p.s.phase, 'questions')
})
test('target reached: the last ✓ is seen, then it ends by itself and the camera stops', () => {
  const p = phone(2); p.ok('T1'); p.ok('T2'); assert.equal(P.canShoot(p.s), false); assert.equal(p.s.phase, 'aim'); assert.equal(p.s.note.kind, 'got')
  p.wait(P.LAST_MS + 100); assert.equal(p.s.phase, 'end'); assert.equal(p.did('end').length, 1); p.wait(1000); assert.equal(p.did('end').length, 1)
})
test('target reached by a question: it ends after the answer, not over it', () => {
  const p = phone(1); p.saved(p.shoot('T1'), { match_status: 'none', candidates: [] }); p.wait(5000); assert.equal(p.s.phase, 'ask'); p.send({ type: 'pick', customer: ANA }); p.wait(1000); assert.equal(p.s.phase, 'aim'); p.wait(P.CHOSEN_LAST_MS); assert.equal(p.s.phase, 'end') // a moment to see whom he chose
})
test('more than expected: the other person got there first; the one in hand is still settled and counted', () => {
  const p = phone(3); p.ok('T1'); const id = p.shoot('T9'); p.send({ type: 'sync', scanned: 3 }); assert.equal(p.s.phase, 'saving'); assert.equal(P.done(p.s), 3)
  p.saved(id, { tracking_number: 'T9' }, { scanned: 4 }); p.wait(1000); assert.equal(P.done(p.s), 4); assert.equal(p.s.phase, 'end'); assert.deepEqual(p.did('end')[0], { do: 'end', result: 'complete', left: 0 }); assert.equal(P.left(p.s), 0)
})
test('more than expected: they gave him more, the target goes up and scanning goes on', () => {
  const p = phone(2); p.ok('T1'); p.send({ type: 'sync', scanned: 1, target: 4 }); p.ok('T2'); p.wait(2000); assert.equal(p.s.phase, 'aim'); assert.equal(P.canShoot(p.s), true); assert.equal(P.left(p.s), 2)
})
test("\"I can't find them\": ends with what is left, after its questions", () => {
  const p = phone(4), a = p.shoot('T1'); p.send({ type: 'dropped', id: a }); p.saved(a, { tracking_number: 'T1', match_status: 'none', candidates: [] }); p.ok('T2')
  p.send({ type: 'finish' }); assert.equal(p.s.phase, 'questions'); p.send({ type: 'unknown' }); p.wait(P.NEXT_ASK_MS); assert.deepEqual(p.did('end'), [{ do: 'end', result: 'left', left: 2 }])
})
test('reload in the middle: same count; a photo being read is taken again, one being saved is kept, a question is open again', () => {
  const p = phone(5); p.ok('T1'); p.send({ type: 'shot', id: 'r' }); p.reload(); assert.equal(p.s.phase, 'aim'); assert.equal(P.done(p.s), 1)
  const id = p.shoot('T2'); p.reload(); assert.equal(p.s.phase, 'aim'); assert.equal(P.done(p.s), 2); assert.equal(p.s.later[0].id, id)
  p.shoot('T2'); assert.equal(P.done(p.s), 2); assert.equal(p.s.phase, 'aim') // the same box again: known, not doubled
  p.saved(p.shoot('T3'), { id: 9, tracking_number: 'T3', match_status: 'none', candidates: [ANA] }); p.reload(); assert.equal(p.s.phase, 'ask'); assert.equal(p.s.now.scanId, 9); assert.equal(p.s.now.candidates[0].id, 1)
  p.send({ type: 'pick', customer: ANA }); p.reload(); assert.equal(p.s.answers.length, 1) // not sent yet: still here
})
test('reload: an old or broken memory, or another visit\'s, is not used', () => {
  assert.equal(P.unpack(null, V, 0), null); assert.equal(P.unpack('{', V, 0), null); assert.equal(P.unpack(P.pack(P.start(3, 5, 0)), V, 0), null); assert.equal(P.unpack('{"visit":7}', V, 0), null)
})
test('reload: a kept scan another screen already sent is not waited for', () => {
  const p = phone(5), id = p.shoot('T1'); p.send({ type: 'dropped', id }); p.reload()
  assert.equal(P.settleSent(p.s, new Set([id])).later.length, 1); const s = P.settleSent(p.s, new Set()); assert.equal(s.later.length, 0); assert.equal(P.done(s), 1); assert.equal(P.drained(s), true)
})
test('a call in the middle: what was being saved is kept, a read that never came back starts over, a question waits', () => {
  const p = phone(5); p.shoot('T1'); p.t += 600_000; p.send({ type: 'tick' }); assert.equal(p.s.phase, 'aim'); assert.equal(P.done(p.s), 1)
  p.send({ type: 'shot', id: 'z' }); p.t += 600_000; p.send({ type: 'tick' }); assert.equal(p.s.phase, 'aim'); assert.equal(P.canShoot(p.s), true); assert.equal(P.done(p.s), 1)
  p.send({ type: 'read', id: 'z', tracking: 'T5', name: null }); assert.equal(p.s.phase, 'aim') // the late read of a dropped photo is ignored
  p.saved(p.shoot('T6'), { tracking_number: 'T6', match_status: 'none', candidates: [] }); p.t += 600_000; p.send({ type: 'tick' }); assert.equal(p.s.phase, 'ask')
})
test('a read that fails is the same as an unreadable one: shoot again', () => {
  const p = phone(2); p.send({ type: 'shot', id: 'f' }); p.send({ type: 'read-failed', id: 'f' }); assert.equal(p.s.phase, 'aim'); assert.equal(p.did('again').length, 1); assert.notEqual(p.s.unread, null)
})
const LATER = (p, id, scanId, more = {}) => { p.send({ type: 'dropped', id }); p.saved(id, { id: scanId, tracking_number: `K${scanId}`, match_status: 'none', candidates: [ANA], ...more }) }
test('two quick taps: the second one never answers a question he has not seen', () => {
  const p = phone(2); LATER(p, p.shoot('T1'), 1); LATER(p, p.shoot('T2'), 2); p.wait(1000); assert.equal(p.s.phase, 'questions')
  p.send({ type: 'pick', customer: ANA }); p.t += 120; p.send({ type: 'pick', customer: { id: 20, name: 'Otra' }, quick: true }); assert.equal(p.s.now, null); assert.equal(p.did('answer').length, 1)
  p.wait(P.NEXT_ASK_MS); assert.equal(p.s.now.scanId, 2); p.t += 120; p.send({ type: 'pick', customer: { id: 20, name: 'Otra' }, quick: true }); assert.equal(p.did('answer').length, 1)
  p.t += P.TAP_MS; p.send({ type: 'unknown', quick: true }); assert.deepEqual(p.did('answer').map((f) => f.answer.body), [{ user_id: 1, needs_check: false }, { needs_check: true }]); p.wait(800); assert.equal(p.s.phase, 'end')
  const q = phone(3); q.saved(q.shoot('T1'), { match_status: 'none', candidates: [ANA] }); q.send({ type: 'pick', customer: ANA, quick: true }); assert.equal(q.s.phase, 'ask') // a tap meant for the camera screen
})
test('the wrong customer: a tap on the name asks again, until the next label is taken', () => {
  const p = phone(3); p.saved(p.shoot('T1'), { match_status: 'none', candidates: [ANA] }); p.send({ type: 'pick', customer: { id: 9, name: 'Otra' } })
  p.wait(5000); assert.equal(p.s.note.name, 'Otra'); p.send({ type: 'reopen' }); assert.equal(p.s.phase, 'ask'); assert.equal(P.shown(p.s), 1); assert.equal(p.s.now.candidates[0].id, 1)
  p.send({ type: 'pick', customer: ANA }); assert.equal(P.done(p.s), 1); assert.deepEqual(p.s.answers.map((a) => a.body.user_id), [1]) // the first one was not sent yet: only the right one is
  p.send({ type: 'answered', scanId: 101, body: { user_id: 9 } }); assert.equal(p.s.answers.length, 1); p.send({ type: 'answered', scanId: 101, body: p.s.answers[0].body }); assert.equal(p.s.answers.length, 0)
  p.send({ type: 'reopen' }); p.send({ type: 'unknown' }); assert.deepEqual(p.did('answer').at(-1).answer.body, { needs_check: true, user_id: null }) // taken off again
  p.shoot('T2'); p.send({ type: 'reopen' }); assert.equal(p.s.phase, 'saving')
  p.saved(`s${p.n}`); p.send({ type: 'reopen' }); assert.equal(p.s.phase, 'aim') // a sure one is not a choice of his
})
test('a photo of nothing: taken again, it was no package', () => {
  const p = phone(3); p.ok('T1'); const id = p.shoot(null, { anyway: true }); p.saved(id, { tracking_number: null }, { scanned: 2 }); assert.equal(P.done(p.s), 2)
  p.send({ type: 'retake' }); assert.equal(p.s.phase, 'aim'); assert.equal(P.done(p.s), 1); assert.equal(P.canShoot(p.s), true); assert.deepEqual(p.did('answer').at(-1).answer, { scanId: 102, body: {}, remove: true }); assert.equal(p.did('drop')[0].id, id); assert.equal(P.drained(p.s), false)
  p.send({ type: 'sync', scanned: 2 }); assert.equal(P.done(p.s), 1) // the API still has it for a moment
  p.send({ type: 'answered', scanId: 102 }); p.send({ type: 'sync', scanned: 1 }); assert.equal(P.done(p.s), 1)
  p.saved(p.shoot('T3'), { match_status: 'none', candidates: [] }); p.send({ type: 'retake' }); assert.equal(p.s.phase, 'ask') // it has a number: it is a package
})
test('a photo of nothing kept without a signal: at the end it is thrown away and the camera is on again', () => {
  const p = phone(1), id = p.shoot(null, { anyway: true }); LATER(p, id, 5, { tracking_number: null }); p.wait(1000); assert.equal(p.s.phase, 'questions'); p.send({ type: 'retake' }); assert.equal(p.s.phase, 'aim'); assert.equal(P.done(p.s), 0); assert.equal(P.canShoot(p.s), true)
})
test('one box is one package: its number read after it was saved without one goes on that row', () => {
  const p = phone(2); p.saved(p.shoot(null, { anyway: true }), { tracking_number: null, recipient_name: 'Karla M' }); p.send({ type: 'pick', customer: ANA }); p.t += 700
  p.shoot('T9', { name: 'KARLA M' }); assert.equal(P.done(p.s), 1); assert.equal(p.s.phase, 'aim'); assert.equal(p.did('save').length, 1); assert.deepEqual(p.s.seen, ['T9'])
  assert.deepEqual(p.s.answers, [{ scanId: 101, body: { user_id: 1, tracking_number: 'T9', needs_check: false } }]) // with the customer, which had not been sent yet
  p.t += 9000; p.shoot('T9'); assert.equal(p.s.note.kind, 'again'); assert.equal(P.done(p.s), 1)
})
test('one box is one package: still there and still unreadable, nothing is said; "I don\'t know" stays the team\'s with its number', () => {
  const p = phone(3); p.saved(p.shoot(null, { anyway: true, name: null }), { tracking_number: null, recipient_name: null }); p.send({ type: 'unknown' }); p.send({ type: 'answered', scanId: 101 })
  p.wait(3000); p.send({ type: 'look', view: 'far' }); p.wait(1000); p.shoot(null); assert.equal(P.closer(p.s, p.t), false); assert.equal(p.did('again').length, 0); assert.equal(P.done(p.s), 1)
  p.shoot('T9', { name: null }); assert.deepEqual(p.did('answer').at(-1).answer, { scanId: 101, body: { needs_check: true, tracking_number: 'T9' } }); assert.equal(P.done(p.s), 1)
})
test('one box is one package: once it has left, or with another name on it, the next label is another one', () => {
  const p = phone(4); p.saved(p.shoot(null, { anyway: true }), { tracking_number: null, recipient_name: 'Karla M' }); p.send({ type: 'pick', customer: ANA })
  p.ok('T2', {}); assert.equal(P.done(p.s), 2) // "ANA E" on it, straight from one to the other
  p.saved(p.shoot(null, { anyway: true }), { tracking_number: null, recipient_name: 'Ana E' }); p.send({ type: 'pick', customer: ANA }); p.send({ type: 'look', view: 'none' }); p.ok('T4'); assert.equal(P.done(p.s), 4)
})
test('one box is one package: kept without a signal and read meanwhile, not one more', () => {
  const p = phone(3), id = p.shoot(null, { anyway: true }); p.send({ type: 'dropped', id }); p.shoot('T9'); assert.equal(P.done(p.s), 1); assert.equal(p.did('save').length, 1)
  p.saved(id, { id: 50, tracking_number: null, match_status: 'none' }); p.shoot('T9'); assert.deepEqual(p.s.seen, ['T9']); assert.equal(p.s.answers[0].scanId, 50)
})
test('"I have one more" and "I found one": the camera is on again', () => {
  const p = phone(1); p.ok('T1'); p.wait(1000); assert.equal(p.s.phase, 'end'); p.send({ type: 'more', add: 1 }); assert.equal(p.s.target, 2); assert.equal(P.canShoot(p.s), true); p.ok('T2'); p.wait(1000); assert.equal(p.s.phase, 'end'); assert.equal(P.done(p.s), 2)
  const q = phone(3); q.ok('T1'); q.send({ type: 'finish' }); assert.equal(q.s.phase, 'end'); q.send({ type: 'more', add: 0 }); assert.equal(q.s.phase, 'aim'); assert.equal(P.left(q.s), 2); q.ok('T2'); q.wait(1000); assert.equal(q.s.phase, 'aim')
})
test('the other number of a box, kept without a signal: not one more, as the API says', () => {
  const p = phone(2); p.saved(p.shoot('UPS1'), { tracking_number: 'UPS1' }, { scanned: 1, added: 1 }); const id = p.shoot('USPS1'); p.wait(3100); assert.equal(P.done(p.s), 2)
  p.saved(id, { tracking_number: 'USPS1' }, { scanned: 1, added: 0 }); assert.equal(P.done(p.s), 1); p.wait(1000); assert.equal(p.s.phase, 'aim'); assert.equal(P.left(p.s), 1)
})
test('reload while saving: a label the API asks about and the phone sends again is one question', () => {
  const ask = (p) => p.send({ type: 'sync', scanned: 1, asks: [{ id: 5, recipient_name: 'Karla M', candidates: [ANA], image_url: 'https://x.test/5.jpg' }] })
  const p = phone(1), id = p.shoot('T5'); p.reload(); ask(p); assert.equal(p.s.phase, 'questions'); assert.equal(p.s.now.photo, 'https://x.test/5.jpg')
  p.saved(id, { id: 5, tracking_number: 'T5', match_status: 'none', candidates: [ANA] }, { scanned: 1, added: 1 }); assert.equal(P.questions(p.s), 1); assert.equal(P.done(p.s), 1)
  p.send({ type: 'pick', customer: ANA }); p.wait(1000); assert.equal(p.s.phase, 'end'); assert.equal(p.did('answer').length, 1)
  const q = phone(1), k = q.shoot('T5'); q.reload(); ask(q); q.send({ type: 'pick', customer: ANA }) // answered before the phone hears of it
  q.saved(k, { id: 5, tracking_number: 'T5', match_status: 'none', candidates: [ANA] }, { scanned: 1, added: 1 }); q.wait(1000); assert.equal(q.s.phase, 'end'); assert.equal(q.did('answer').length, 1); ask(q); assert.equal(P.questions(q.s), 0)
})
test('unreadable: "Move closer" only when it is far; one that fills the view is held still', () => {
  const p = phone(3); p.send({ type: 'look', view: 'far' }); p.wait(600); assert.deepEqual([P.closer(p.s, p.t), p.s.far], [true, true])
  p.send({ type: 'look', view: 'blur' }); assert.equal(p.s.far, false); assert.equal(p.s.unread, 0); p.shoot(null); assert.deepEqual([P.closer(p.s, p.t), p.s.far], [true, false])
})
test('reload between two questions: the next one is asked', () => {
  const p = phone(2); LATER(p, p.shoot('T1'), 1); LATER(p, p.shoot('T2'), 2); p.wait(1000); p.send({ type: 'pick', customer: ANA }); p.reload(); p.send({ type: 'tick' }); assert.equal(p.s.phase, 'questions'); assert.equal(p.s.now.scanId, 2)
})
console.log(`${n} tests passed`)
