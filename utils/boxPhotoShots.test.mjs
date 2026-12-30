// node --experimental-strip-types utils/boxPhotoShots.test.mjs
import assert from 'node:assert/strict'
import { shotLine, shotState } from './boxPhotoShots.ts'

const later = () => { let done, fail; const p = new Promise((a, b) => { done = a; fail = b }); return { p, done, fail } }
const box = (n) => ({ order_id: 7, order_number: 'B-7', customer: 'Ana', box_number: n, box_label: `Caja ${n}`, box_ref: `${n}-3-1--a` })

{ // the person goes on to box 2 while the photo of box 1 is still being made: it stays box 1's, with its label and ref
  const kept = [], counts = [], a = later(), b = later()
  const line = shotLine({ keep: async (to, r) => { kept.push([to.box_number, to.box_label, to.box_ref, r]) }, onChange: (n) => counts.push(n) })
  const screen = box(1)
  line.add(screen, () => a.p)
  Object.assign(screen, box(2)) // the same object, changed in the middle of the conversion
  line.add(screen, () => b.p)
  b.done('second'); a.done('first')
  await line.idle()
  assert.deepEqual(kept, [[1, 'Caja 1', '1-3-1--a', 'first'], [2, 'Caja 2', '2-3-1--a', 'second']], 'and in the order they were taken')
  assert.deepEqual(counts, [1, 2, 1, 0])
}
{ // one that fails says so and does not hold the others
  const kept = [], line = shotLine({ keep: async (to, r) => { kept.push(r) } })
  const bad = line.add(box(1), async () => { throw new Error('jpeg_failed') })
  line.add(box(1), async () => 'ok')
  await assert.rejects(bad, /jpeg_failed/)
  await line.idle()
  assert.deepEqual(kept, ['ok'])
}
{ // where each one is
  const q = [{ id: 'a', state: 'waiting' }, { id: 'b', state: 'refused' }, { id: 'c', state: 'waiting', unsafe: true }]
  assert.deepEqual(['a', 'b', 'c', 'gone'].map((id) => shotState({ id, photo_id: null }, q)), ['waiting', 'refused', 'unsafe', 'saved'])
  assert.equal(shotState({ id: 'a', photo_id: 5 }, q), 'saved')
}
console.log('boxPhotoShots: ok')
