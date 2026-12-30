// node --experimental-strip-types utils/labelNameLines.test.mjs — words printed on a label that are never the customer
import assert from 'node:assert/strict'
import { isNonName } from './labelReader/candidates.ts'
for (const t of ['Home', 'HOME', 'Home Delivery', 'SANS', 'SAN5', 'DRIVE', 'Drive.', 'CYCLE 1', 'SIGNATURE']) assert.equal(isNonName(t), true, t)
for (const t of ['Homero Ejemplo', 'BOXLY KARLA MODELO PRUEBA', 'Karla', 'Sansores Prueba', 'Homer', 'Driver Muestra']) assert.equal(isNonName(t), false, t)
console.log('ok - label words are not names')
