// Long and thin (a guitar, a bass, skis…) ships as a Large (Alex 2026-12-30). node --experimental-strip-types utils/boxGuitar.test.mjs
import assert from 'node:assert/strict'
import { archetypeOf, isLongThin, boxFor, itemUnits, itemKg, fitTier, BOX_TIERS } from '../server/utils/boxMath.ts'
import { estimateLines, lineFor, parseItems } from './boxEstimate.ts'
const large = ['Guitarra eléctrica', 'guitarra acústica con estuche', 'Fender Stratocaster', 'Sire Marcus Miller M7 6-String', 'Bajo eléctrico', 'Yamaha acoustic guitar with hard case', 'Ibanez 5-string bass', 'Guitarra']
for (const n of large) for (const type of [null, 'oversize_long', 'rigid_large']) {
  assert.equal(archetypeOf(n, type), 'oversize_long', n)
  assert.equal(boxFor(itemUnits(n, type)).key, 'L', n)
  assert.equal(fitTier(BOX_TIERS, itemUnits(n, type), itemKg(n, type)).key, 'L', n)
  assert.equal(estimateLines([lineFor(n, 1, type)]).fit.key, 'L', n)
}
assert.equal(estimateLines(parseItems('una guitarra')).fit.key, 'L')
for (const n of ['Ernie Ball guitar strings', 'Cuerdas para guitarra', 'Guitar pedal', 'Púas de guitarra', 'Soporte para guitarra', 'Guitar Hero controller', 'bass drum', 'Largemouth bass lure', 'Pantalón bajo']) assert.notEqual(archetypeOf(n), 'oversize_long', n)
for (const n of ['skateboard', 'Esquís', 'Palos de golf', 'Caña de pescar', 'Snowboard', 'Teclado musical Yamaha', 'keyboard piano']) assert.equal(estimateLines([lineFor(n, 1)]).fit.key, 'L', n)
assert.equal(estimateLines([lineFor('Guitarra', 2)]).fit.key, 'JUMBO', 'two of them do not share a Large: one Jumbo')
assert.equal(estimateLines([lineFor('Guitarra', 1), lineFor('Playera', 2)]).fit.key, 'L', 'and a couple of T-shirts beside it')
for (const [q, is] of [['¿cuánto cuesta mandar unos esquís?', true], ['quiero mandar un piano', false], ['un piano digital', true], ['necesito cuerdas para guitarra', false], ['unos tenis', false]]) assert.equal(isLongThin(q), is, q)
console.log('guitar: ok')
