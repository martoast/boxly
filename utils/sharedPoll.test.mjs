// node --experimental-strip-types utils/sharedPoll.test.mjs
import assert from 'node:assert/strict'
import { createPollRegistry, visibleInterval, POLL_DELAYS_MS } from './sharedPoll.ts'

// a fake clock: timers fire only when the test advances time
function clock() {
  let now = 0, seq = 0
  const timers = new Map()
  return {
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id },
    clearTimeout: (id) => { timers.delete(id) },
    setInterval: (fn, ms) => { const id = ++seq; timers.set(id, { at: now + ms, fn, every: ms }); return id },
    clearInterval: (id) => { timers.delete(id) },
    pending: () => [...timers.values()].map((t) => t.at - now).sort((a, b) => a - b),
    async advance(ms) {
      const end = now + ms
      for (;;) {
        const next = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!next) break
        const [id, t] = next
        now = t.at
        if (t.every) t.at += t.every; else timers.delete(id)
        t.fn()
        await flush()
      }
      now = end
    },
  }
}
const flush = () => new Promise((r) => setImmediate(r))
function page() {
  let hidden = false
  const subs = new Set()
  return { isHidden: () => hidden, onVisible: (fn) => { subs.add(fn); return () => subs.delete(fn) }, hide() { hidden = true }, show() { hidden = false; for (const f of subs) f() }, subs }
}

let passed = 0
async function test(name, fn) { await fn(); passed++; console.log('ok -', name) }

await test('two cards on one purchase request share ONE poller (one GET per tick, not two)', async () => {
  const c = clock(), p = page(); let gets = 0
  const reg = createPollRegistry({ fetch: async () => { gets++; return { status: 'pending_review', n: 1 } }, more: () => true, ...c, ...p })
  const seenA = [], seenB = []
  const offA = reg.subscribe(671, (s) => seenA.push(s.value))
  await flush()
  const offB = reg.subscribe(671, (s) => seenB.push(s.value))
  assert.equal(gets, 1, 'the second card joins, no second fetch')
  assert.equal(seenB.length, 0, 'not during its setup…')
  await flush()
  assert.equal(seenB.length, 1, '…but right after: the joining card gets the current answer')
  await c.advance(4000)
  assert.equal(gets, 2)
  assert.equal(seenA.length, 2); assert.equal(seenB.length, 2)
  offA(); await c.advance(60000)
  assert.ok(gets > 2, 'still polling while one card holds it')
  offB()
  const g = gets; await c.advance(120000)
  assert.equal(gets, g, 'the last card to let go stops it')
  assert.equal(reg.size(), 0)
})

await test('backoff 4 s, 8 s, 15 s cap while nothing changes; a change goes back to 4 s', async () => {
  const c = clock(), p = page(); let v = 1; const at = []
  let t = 0
  const reg = createPollRegistry({ fetch: async () => { at.push(t); return { v } }, more: () => true, ...c, ...p })
  const tick = async (ms) => { t += ms; await c.advance(ms) }
  reg.subscribe(1, () => {}); await flush()
  assert.deepEqual(c.pending(), [4000], 'first answer is new: next in 4 s')
  await tick(4000); assert.deepEqual(c.pending(), [8000], 'same answer: 8 s')
  await tick(8000); assert.deepEqual(c.pending(), [15000], 'same again: 15 s')
  await tick(15000); assert.deepEqual(c.pending(), [15000], 'capped at 15 s')
  v = 2
  await tick(15000); assert.deepEqual(c.pending(), [4000], 'a store moved on: back to 4 s')
  assert.deepEqual(POLL_DELAYS_MS, [4000, 8000, 15000])
})

await test('a hidden tab polls nothing; coming back fetches once at once and goes on', async () => {
  const c = clock(), p = page(); let gets = 0
  const reg = createPollRegistry({ fetch: async () => { gets++; return { n: gets } }, more: () => true, ...c, ...p })
  reg.subscribe(5, () => {}); await flush()
  assert.equal(gets, 1)
  p.hide()
  await c.advance(4000)   // the timer fires while hidden: it does not fetch, it waits for the tab
  assert.equal(gets, 1)
  await c.advance(600000)
  assert.equal(gets, 1, 'ten minutes hidden: no GET at all')
  assert.deepEqual(c.pending(), [], 'no timer left running while hidden')
  p.show(); await flush()
  assert.equal(gets, 2, 'one GET on coming back')
  assert.deepEqual(c.pending(), [4000], 'and the schedule resumes from 4 s')
})

await test('the caller stops it (stores settled, invoice in): no more GETs; refresh() asks once more', async () => {
  const c = clock(), p = page(); let gets = 0; let working = true
  const reg = createPollRegistry({ fetch: async () => { gets++; return { working } }, more: (v) => !!v?.working, ...c, ...p })
  reg.subscribe(9, () => {}); await flush()
  working = false
  await c.advance(4000)
  assert.equal(gets, 2)
  await c.advance(300000)
  assert.equal(gets, 2, 'done: no timer')
  reg.refresh(9); await flush()
  assert.equal(gets, 3)
})

await test('errors back off and 5 in a row stop it; a failed first load reports error', async () => {
  const c = clock(), p = page(); let gets = 0
  const reg = createPollRegistry({ fetch: async () => { gets++; throw new Error('502') }, more: () => true, ...c, ...p })
  const seen = []
  reg.subscribe(3, (s) => seen.push(s.error)); await flush()
  assert.equal(seen[0], true)
  await c.advance(10 * 60000)
  assert.equal(gets, 5, 'stops after 5 errors in a row')
})

await test('visibleInterval: runs on its interval, skips while hidden, once on coming back', async () => {
  const c = clock(), p = page(); let runs = 0
  const stop = visibleInterval(() => runs++, 60000, { ...c, ...p })
  await c.advance(120000); assert.equal(runs, 2)
  p.hide(); await c.advance(600000); assert.equal(runs, 2, 'hidden: nothing')
  p.show(); assert.equal(runs, 3, 'one run on coming back')
  p.show(); assert.equal(runs, 3, 'a second visible event without a missed tick does nothing')
  stop(); await c.advance(600000); assert.equal(runs, 3)
  assert.equal(p.subs.size, 0, 'the listener is removed')
})

console.log(`${passed} passed`)
