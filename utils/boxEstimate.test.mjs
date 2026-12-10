// The public box estimator reads the AI search's box model — these pin the answers a customer sees.
import assert from 'node:assert/strict'
import { estimate, boxCapacity, ESTIMATE_ITEMS, SHOWN_BOXES } from './boxEstimate.ts'
let pass = 0; const ok = (n, c) => { assert.ok(c, n); console.log('  ✓ ' + n); pass++ }

ok('the four shown sizes, no XS and no half sizes', SHOWN_BOXES.map((b) => b.key).join() === 'S,M,L,XL')
ok('every tile has a box-model archetype', ESTIMATE_ITEMS.every((i) => typeof i.arch === 'string'))
ok('nothing tapped: smallest box, empty', estimate({}).box.key === 'S' && estimate({}).pct === 0)

// The complaint: "XL fits 100 prendas" — with hoodies and sweatpants it does not.
ok('100 playeras do not fit one XL', estimate({ tee: 100 }).boxes === 2)
ok('70 playeras fit an XL', estimate({ tee: 70 }).box.key === 'XL' && estimate({ tee: 70 }).boxes === 1)
ok('50 sudaderas need an XL, not an L', estimate({ hoodie: 50 }).box.key === 'XL')
ok('a few things fit the small box', estimate({ tee: 6, jeans: 2, shoes: 1 }).box.key === 'S')
ok('10 pairs of boxed sneakers need an L, 12 an XL', estimate({ shoes: 10 }).box.key === 'L' && estimate({ shoes: 12 }).box.key === 'XL')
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
ok('L card shows the Stripe dimensions', boxCapacity('L').dims === '67 × 42 × 40 cm')
ok('S card: ~15 playeras, 3 pares', boxCapacity('S').tees === 15 && boxCapacity('S').pairs === 3)
console.log(`\n${pass} passed`)
