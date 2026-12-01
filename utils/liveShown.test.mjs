// node --experimental-strip-types utils/liveShown.test.mjs
import assert from 'node:assert/strict'
import { shouldShowLive, nextLive } from './liveShown.ts'
import { prPollMore, prWorking, prSettledWithoutInvoice, INVOICE_WAIT_MS } from './purchaseRequestPoll.ts'

// the remount loop: an ended browser came back with every cart poll (a NEW object each time, same id)
const ended = new Set()
assert.equal(shouldShowLive({ id: 1928 }, null, ended), true, 'a new browser shows')
ended.add(1928)
assert.equal(shouldShowLive({ id: 1928 }, null, ended), false, 'the same browser after it ended: never again (the loop)')
assert.equal(shouldShowLive({ id: 1928 }, 1928, new Set()), false, 'already on screen')
assert.equal(shouldShowLive({ id: 1930 }, null, ended), true, 'the next store browser shows')
assert.equal(shouldShowLive(null, null, ended), false)
assert.deepEqual(nextLive([{ id: 1928 }, { id: 1930 }], 1929, ended), { id: 1930 }, 'skips the ended one')
assert.equal(nextLive([{ id: 1928 }, null], 1929, ended), null)
console.log('ok - an ended live browser is never put back on screen')

// the order card's poll: while stores run, then up to a minute for the invoice
const run = { status: 'pending_review', store_quotes: [{ status: 'running' }] }
const settled = { status: 'pending_review', store_quotes: [{ status: 'verified' }] }
const quoted = { status: 'quoted', payment_link: 'x', store_quotes: [{ status: 'verified' }] }
assert.equal(prWorking(null), true)
assert.equal(prWorking(run), true)
assert.equal(prPollMore(run, null, 0), true)
assert.equal(prSettledWithoutInvoice(settled), true)
assert.equal(prPollMore(settled, 0, INVOICE_WAIT_MS - 1), true, 'waiting for the invoice')
assert.equal(prPollMore(settled, 0, INVOICE_WAIT_MS), false, 'a minute settled: the team quotes it, stop')
assert.equal(prPollMore(quoted, null, 0), false, 'invoice in: stop')
console.log('ok - the order card polls while stores run, then a minute for the invoice')
