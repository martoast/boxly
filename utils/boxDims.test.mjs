// node --experimental-strip-types utils/boxDims.test.mjs
import assert from 'node:assert/strict'
import { boxDims } from './boxDims.ts'
assert.deepEqual(boxDims({ name: 'Small Box', max_length: '42', max_width: '27', max_height: '32', max_weight: '10' }), { length: 42, width: 27, height: 32 })
assert.deepEqual(boxDims({ name: 'Large Box', max_length: '67', max_width: '42', max_height: '40' }), { length: 67, width: 42, height: 40 })
assert.equal(boxDims({ name: 'Jumbo Box', max_length: null, max_width: null, max_height: null }), null, 'no dimensions on the product: nothing filled')
assert.equal(boxDims(undefined), null)
console.log('ok - a picked box size fills its length, width and height')
