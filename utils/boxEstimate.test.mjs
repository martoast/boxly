// The public box estimator reads the AI search's box model — these pin the answers a customer sees.
import assert from 'node:assert/strict'
import { estimate, estimateLines, parseItems, lineFor, boxCapacity, saidShoeBoxes, ESTIMATE_ITEMS, SHOWN_BOXES, ALL_BOXES } from './boxEstimate.ts'
let pass = 0; const ok = (n, c) => { assert.ok(c, n); console.log('  ✓ ' + n); pass++ }

ok('the four shown sizes, no XS and no half sizes', SHOWN_BOXES.map((b) => b.key).join() === 'S,M,L,XL')
ok('every tile has a box-model archetype', ESTIMATE_ITEMS.every((i) => typeof i.arch === 'string'))
ok('nothing tapped: smallest box, empty', estimate({}).box.key === 'S' && estimate({}).pct === 0)

// The complaint: "XL fits 100 prendas" — with hoodies and sweatpants it does not.
ok('100 playeras do not fit one XL: a Jumbo', estimate({ tee: 100 }).box.key === 'JUMBO' && estimate({ tee: 100 }).boxes === 1)
ok('70 playeras fit an XL', estimate({ tee: 70 }).box.key === 'XL' && estimate({ tee: 70 }).boxes === 1)
ok('50 sudaderas need an XL, not an L', estimate({ hoodie: 50 }).box.key === 'XL')
ok('a few things fit the small box', estimate({ tee: 6, jeans: 2, shoes: 1 }).box.key === 'S')
ok('boxed sneakers: 8 pairs an M Extendida, 10 an L Extendida, 14 an XL', estimate({ shoes: 8 }, null, true).box.key === 'EM' && estimate({ shoes: 10 }, null, true).box.key === 'EL' && estimate({ shoes: 14 }, null, true).box.key === 'XL')
ok('8 playeras y 2 pares de tenis: S without the shoe boxes, S Extendida with them (Alex 2026-12-30)', estimate({ tee: 8, shoes: 2 }).box.key === 'S' && estimate({ tee: 8, shoes: 2 }, null, true).box.key === 'ES')
ok('the shoe boxes only change the shoes', estimate({ tee: 30 }).units === estimate({ tee: 30 }, null, true).units)
ok('said in the words: already answered', saidShoeBoxes('2 pares de tenis con su caja') === true && saidShoeBoxes('tenis sin las cajas') === false && saidShoeBoxes('sneakers without boxes') === false && saidShoeBoxes('sneakers in their boxes') === true)
ok('not said: asked', saidShoeBoxes('8 playeras y 2 pares de tenis') === null)
ok('backpacks count as bulky: 10 need an M', estimate({ backpack: 10 }).box.key === 'M')

// Weight is the other lid: 20 candles are small but 16 kg.
{
  const e = estimate({ candle: 20 })
  ok('20 candles go past the small box by weight', e.box.key === 'M' && e.limitedBy === 'weight')
}
// Looking at a smaller box than needed shows it overflowing.
{
  const e = estimate({ tee: 30 }, 'S')
  ok('viewing S for 30 playeras overflows', e.box.key === 'S' && !e.fits && e.pct > 100 && e.fit.key === 'M')
}
ok('room left is said in playeras', estimate({}).teesLeft === 15)

// Cards read the same model, rounded down.
ok('XL card: ~70 playeras, ~45 sudaderas, ~14 pares', JSON.stringify(boxCapacity('XL')).includes('"tees":70,"bulky":45,"pairs":14'))
ok('L card: 66 × 40 × 38 cm (Alex 2026-12-11)', boxCapacity('L').dims === '66 × 40 × 38 cm')
ok('S card: ~15 playeras, 3 pares', boxCapacity('S').tees === 15 && boxCapacity('S').pairs === 3)
// The plain parser (when the AI cannot answer): numbers, number words, "pares de", English.
{
  const p = parseItems('10 playeras, 3 sudaderas y una mochila')
  ok('parser: three lines with their quantities', p.map((l) => `${l.quantity} ${l.name}`).join(' | ') === '10 Playeras | 3 Sudaderas | 1 Mochila')
  ok('parser: sizes come from boxMath', p[0].arch === 'flat_soft' && p[1].arch === 'medium_soft')
  ok('parser: a backpack is bulky, as the AI says', p[2].arch === 'bulky_soft')
  const q = parseItems('quiero 2 pares de tenis y dos jeans')
  ok('parser: "2 pares de tenis" is 2 boxed pairs', q[0].quantity === 2 && q[0].arch === 'shoes' && q[1].quantity === 2)
  ok('parser: English too', parseItems('5 hoodies and two sneakers').map((l) => l.quantity).join() === '5,2')
  ok('parser: an empty text is nothing', parseItems('  ').length === 0)
}
// Lines: freight is not in the box, weight still counts, the AI's archetype is used unless the name is freight.
{
  const e = estimateLines([lineFor('Colchón matrimonial', 1, 'bulky_soft'), lineFor('Playera', 4, 'flat_soft')])
  ok('a mattress is reported, not packed', e.freight.length === 1 && e.box.key === 'S' && e.units < 2)
  ok('a bowling ball weighs 7 kg even when called small', lineFor('Bowling ball', 1, 'rigid_small').kg === 7)
  ok('tile counts and lines give the same box', estimate({ hoodie: 50 }).box.key === estimateLines([lineFor('Sudadera', 50, 'medium_soft')]).box.key)
}
// The unlisted boxes, only when a load lands on one.
ok('just over an S: S Extendida, 42 cm tall', estimate({ tee: 19 }).box.key === 'ES' && estimate({ tee: 19 }).box.dims.h === 42)
ok('past the S Extendida: an M', estimate({ tee: 25 }).box.key === 'M')
ok('too heavy for an M Extendida: an L', estimateLines([lineFor('Mancuerna', 1, 'rigid_small')].map((l) => ({ ...l, kg: 30 }))).box.key === 'L')
ok('past the Jumbo: Jumbos counted', estimate({ tee: 300 }).boxes === 2 && estimate({ tee: 300 }).box.key === 'JUMBO')
ok('every box is roomier and no lighter-duty than the one before it', ALL_BOXES.every((b, i) => !i || (b.usable >= ALL_BOXES[i - 1].usable && b.max_kg >= ALL_BOXES[i - 1].max_kg)))
console.log(`\n${pass} passed`)
