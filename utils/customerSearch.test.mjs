// node --experimental-strip-types utils/customerSearch.test.mjs
import assert from 'node:assert/strict'
import { indexCustomers, searchCustomers } from './customerSearch.ts'
const names = ['Karla Modelo', 'Karla Muestrario', 'Carla Muñiz Prueba', 'Ana Ejemplo', 'Yolanda Ficticia', 'Ximena Prueba Muestra', 'José Vázquez Demo']
const idx = indexCustomers(names.map((name, id) => ({ id, name, city: 'Demo' })))
const find = (q, n) => searchCustomers(idx, q, n).map((c) => c.name)
assert.deepEqual(find('karla mu'), ['Karla Muestrario', 'Carla Muñiz Prueba']) // the design's own example
assert.deepEqual(find('MUÑIZ'), ['Carla Muñiz Prueba']); assert.deepEqual(find('muniz carla'), ['Carla Muñiz Prueba'])
assert.deepEqual(find('jose basques'), ['José Vázquez Demo']) // as it sounds
assert.deepEqual(find('yolsnda'), ['Yolanda Ficticia']); assert.deepEqual(find('yoanda'), ['Yolanda Ficticia']) // one letter
assert.deepEqual(find('prueba mues'), ['Ximena Prueba Muestra']); assert.deepEqual(find(''), []); assert.deepEqual(find('zzz'), []); assert.deepEqual(find('an'), ['Ana Ejemplo'])
assert.deepEqual(find('ana ana'), []) // one word is not two
// fast enough to answer on every letter: 2,000 invented people
const big = indexCustomers(Array.from({ length: 2000 }, (_, i) => ({ id: i, name: `${names[i % 7]} ${i.toString(36)}x Apellido${i}` })))
const t0 = performance.now(); for (const q of ['k', 'ka', 'karla mu', 'jose vas', 'ximnea']) searchCustomers(big, q)
const ms = (performance.now() - t0) / 5; assert.ok(ms < 60, `${ms} ms`)
console.log(`customerSearch: all passed (${ms.toFixed(1)} ms per search over 2,000 names)`)
