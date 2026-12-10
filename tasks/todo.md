# Box estimator — "¿Qué caja necesito?" (Alex 2026-12-10)

Customers read "XL ~100 prendas" and pack sweatpants, hoodies and backpacks. Goal: they tap what they have, a box on screen
fills up, and it names the box (and how much room is left). Smart about volume AND weight.

## What exists
- server/utils/boxMath.ts — the AI search's calibrated model (shoe-units, ~8 L each; S 4.5 · M 10 · L 14.5 · XL 21.5 usable,
  15/25/35/50 kg; fitTier = smallest box by volume (15% squeeze) and weight). Pure TS, no imports → the page can use it as is.
  One model for the chat and the estimator, never a copy.
- BoxPricing.vue (landing + /precios) and pages/app/pricing/index.vue show the 4 cards with hard-coded "~100 prendas / ~30 pares".

## Found on the way
- L dimensions on the site say 52×42×40 (same volume as M). Stripe says **67×42×40** — the site is wrong.
- The cards disagree with the model: XL = ~71 playeras / ~47 sudaderas o jeans / ~14 pares de tenis en caja (cards: 100 / 30).
- Stripe Small max_weight = 10 kg; site + model say 15 kg. (Not changing — ask Alex which is right.)

## Plan
- [x] components/BoxEstimator.vue (new, self-contained):
      - ~12 tap tiles with +/− : Playera/blusa, Leggings/shorts, Jeans/pantalón, Pants deportivo, Sudadera, Chamarra ligera,
        Abrigo grueso, Tenis (en su caja), Mochila, Bolsa/bolso, Perfume/maquillaje, Crema/body mist, Vela, Termo/Stanley.
        Each maps to a boxMath archetype (mochila/bolsa/abrigo → bulky_soft: they keep their shape).
      - Box visual: SVG box drawn to each size's real proportions, filling with colored layers per item, smooth animation;
        overflow spills over the rim in red.
      - Picks the smallest box with boxMath.fitTier on S/M/L/XL; tabs to view the others. Shows "Caja M · 68% llena",
        "te caben ~12 playeras más", says when WEIGHT is the limit, price from useBoxPrices(), and "necesitas 2 cajas" past XL.
- [x] Put it under the cards in BoxPricing.vue (landing + /precios) and pages/app/pricing/index.vue.
- [x] Fix L dimensions to 67 × 42 × 40 cm in both card lists.
- [x] Card capacity numbers from the same model so the cards and the estimator never disagree
      (e.g. XL: "Playeras ~70 · Sudaderas/jeans ~45 · Tenis en caja ~14") — Alex OK'd 2026-12-10.
- [x] Test: small node test that each tile maps to the archetype intended and S/M/L/XL picks are right for a few mixes.
- [x] Build, check on phone width + desktop with screenshots, push, check deploy.

## Review
- utils/boxEstimate.ts (new): the 14 tap items → boxMath archetypes, the four shown boxes with Stripe dimensions, estimate()
  (box that fits, % full by volume or weight, overflow, "N cajas" past XL, room left in playeras) and boxCapacity() for the cards.
  Imports server/utils/boxMath.ts directly — one model for chat, cards and estimator.
- components/BoxEstimator.vue (new): tiles + an SVG box drawn to each size's proportions at one scale, colored layers that ease up,
  red dashed rim + pile over the top when a smaller size is viewed; sticky on phones so the box stays in view while tapping.
- BoxPricing.vue (landing, /precios) and pages/app/pricing/index.vue: cards read boxCapacity() → S 15/10/3 · M 30/20/6 ·
  L 45/30/9 · XL 70/45/14 (playeras / sudaderas o jeans / pares en caja); "≈ $ por playera"; estimator under the cards (#que-caja).
- L dimensions 52×42×40 → 67×42×40 (Stripe) on both pages and in the chat's box guide.
- Not changed: Small weight limit (Stripe 10 kg vs site 15 kg) — waiting on Alex.
- utils/boxEstimate.test.mjs 15/15, test:box-fit 109/109, build OK, screenshots checked at 390 px and 1280 px.
