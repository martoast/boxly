// node --experimental-strip-types utils/labelUploadOutbox.test.mjs
import assert from 'node:assert/strict'
import { createLimiter, createNap, withRetry, retryable, UPLOAD_PARALLEL, RETRY_DELAYS_MS } from './labelUploadOutbox.ts'

// at most N at once, the rest wait their turn
{
  const limit = createLimiter(2); let active = 0, peak = 0
  const job = () => limit(async () => { active++; peak = Math.max(peak, active); await new Promise((r) => setTimeout(r, 5)); active-- })
  await Promise.all(Array.from({ length: 10 }, job))
  assert.equal(peak, 2); assert.equal(UPLOAD_PARALLEL, 2)
  console.log('ok - never more than 2 uploads at once')
}
// a dropped request ("<no response>") is sent again; it works on the 3rd try
{
  let tries = 0; const waits = []
  const r = await withRetry(async () => { if (++tries < 3) throw Object.assign(new Error('[POST] …/admin/label-scans: <no response>'), { response: undefined }); return 'saved' }, { sleep: async (ms) => { waits.push(ms) } })
  assert.equal(r, 'saved'); assert.equal(tries, 3); assert.ok(waits[0] >= 2250 && waits[0] <= 3750 && waits[1] >= 7500 && waits[1] <= 12500, `waits ${waits}`)
  console.log('ok - a dropped upload is sent again (~3 s, ~10 s, jittered) and saved')
}
// 5xx / 429 retry; a 422 is a real refusal: thrown at once
{
  assert.equal(retryable({}), true, 'no response = network')
  assert.equal(retryable({ response: { status: 502 } }), true)
  assert.equal(retryable({ response: { status: 429 } }), true)
  assert.equal(retryable({ response: { status: 422 } }), false)
  let tries = 0
  await assert.rejects(withRetry(async () => { tries++; throw { response: { status: 422 } } }, { sleep: async () => {} }))
  assert.equal(tries, 1)
  console.log('ok - a validation error is not retried')
}
// always failing: 1 + 3 retries, then the error (the item stays failed and in the outbox)
{
  let tries = 0
  await assert.rejects(withRetry(async () => { tries++; throw new Error('Load failed') }, { sleep: async () => {} }))
  assert.equal(tries, 1 + RETRY_DELAYS_MS.length)
  console.log(`ok - gives up after ${RETRY_DELAYS_MS.length} retries (~12 min; kept for later)`)
}
// the signal is back: what waits for its next try goes at once, and while it waited it held no place (the pickup's uploads, utils/labelUpload)
{
  const nap = createNap(), limit = createLimiter(2), t0 = Date.now(); let signal = false
  const send = (n) => withRetry(() => limit(async () => { if (!signal) throw new Error('no response'); return n }), { sleep: nap.sleep })
  const all = Promise.all([1, 2, 3, 4].map(send)); await new Promise((r) => setTimeout(r, 20))
  assert.equal(await limit(async () => 'free'), 'free') // four are waiting to be sent again: the next label is not behind them
  signal = true; nap.wake(); assert.deepEqual(await all, [1, 2, 3, 4]); assert.ok(Date.now() - t0 < 1000)
  console.log('ok - signal back: everything waiting is sent now')
}
