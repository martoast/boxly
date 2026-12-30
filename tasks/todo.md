# Box estimator v2 — just say it (Alex 2026-12-10)

"Make it super simple… with AI where you just say in natural language… think about phones (Facebook / WhatsApp traffic)."

## Plan
- [x] server/api/box-estimate.post.ts (public): text (≤ 400 chars) → the cheap aux model (aiProvider) returns items
      [{ name, quantity, archetype }] → sizes come from boxMath (itemUnits / itemKg / isUnboxable), never from the model.
      No AI key / limit reached / model error → a plain parser ("10 playeras, 3 sudaderas y una mochila" → numbers + boxMath's
      name rules), so it always answers. Per-IP limit (20 / 10 min) so a bot can't burn the key.
- [x] utils/boxEstimate.ts: estimateLines(lines) — same maths as today, on free-form lines instead of the 14 tiles.
- [x] BoxEstimator.vue, phone-first:
      1. One big box: "¿Qué vas a comprar?" + example chips to tap ("8 playeras y 2 tenis", "5 sudaderas y una mochila", …).
      2. Answer: the filling box (as now) + "Caja M · 68% llena · $4,400" + "te caben ~12 playeras más".
      3. What it understood as chips: "3 × Sudadera" with − / + / ×, so a wrong guess is fixed with a tap (no AI call).
      4. "Agregar algo más" adds to the list. Things no box takes (colchón, alberca) → "escríbenos por WhatsApp".
      Replaces the 14 tiles.
- [x] boxly.mx/caja — the estimator alone, a short link to share on WhatsApp / Facebook ads.
- [x] Tests: parser + estimateLines; endpoint run locally with a few real phrases; screenshots at 390 px.
- [ ] Push, check deploy — WAITING for Alex to see the screenshots (Conductor asked for that too).

## Review
- server/api/box-estimate.post.ts (new, public): the aux model only splits the words (name, quantity, archetype); volume and kg
  come from boxMath via lineFor(). Per-IP 20/10 min; no key / limit / error → parseItems(). ~1.1 s per call locally.
  Checked: "10 playeras, 3 sudaderas, 2 pares de tenis y una mochila", kids' clothes, bowling ball + colchón (freight) + velas,
  perfumes + body mist, "a PS5, 2 controllers and 5 hoodies" — all right.
- utils/boxEstimate.ts: EstimateLine, lineFor, estimateLines (freight reported, not packed), estimate(counts) now wraps it,
  parseItems (numbers, number words, "pares de", English; mochila/bolsa bulky as the AI says). 24/24 tests.
- BoxEstimator.vue: text box (16 px, no iOS zoom) + example chips → filling box → editable lines (− / + / ×) → "O elige de la
  lista" opens the 14 tiles (Conductor). On phones the box scrolls into view after an answer. Freight → WhatsApp link.
- pages/caja.vue: boxly.mx/caja, the estimator alone with share title/description for WhatsApp / Facebook.

# Box photos: "Volver a tomar" (Alex 2026-12-29)
## Plan
- [x] Queue: `replaces` travels with the photo (no signal, reload); the old photo stays until the API has the new one
- [x] Viewer: first action, one shot, "Usar esta" / "Otra vez", "Foto cambiada, Deshacer"; gallery too
- [x] Order page: "Fotos anteriores" with who and when; day list says "Agregar o cambiar fotos"
### Review
- BoxPhotoCamera has a retake mode (`replaces`), opened by BoxPhotoViewer. The API decides (photo.retake: replaced, or why not) and one restore undoes both.
- Tests: npm run test:box-photos.
- Simpler (Alex: "way too many options"): packing screens have one thing to do each. Retake is one tap with undo; the box's other tools (share, change box, hide, main, gallery, no avisar, fotos anteriores) are only on the order page, behind the "⋯" of a photo (BoxPhotoViewer `office`).

# Box photos: everything that went inside (Alex 2026-12-29)
- [x] BoxPhotoFlow: everything on the table (camera) → "¿Está todo aquí?" (all the photos) → the packed box → "Caja 1 lista" → next. Goes on where it was left
- [x] One tap takes a photo off, in the camera's last photo or in the review, with undo; none left = from the start
- [x] A box is done only when somebody said "Sí, es todo" and there is a photo of it packed; the list, the marks and the customer's notice follow that
- [x] "Sí, es todo" waits on the phone for its photos (queue), also without signal
### Review
- BoxPhotoCamera is only the camera now; what comes before and after is in BoxPhotoFlow. Nothing is said about telling the customer while the API says messages_on is false. npm run test:box-photos.

# Release of box photos and guided pickup together (2026-12-29)
- [x] The customer's paid order says what is true (utils/orderPaid): being packed, packed, and after its ship date only the date; photos first; "#order number" as its name everywhere in the account
- [x] "Llegaron N paquetes" only with one box; "Volver a la lista" after an order's last box, "Todas las cajas listas" after the day's
- [x] "No se puede enviar" on each box of the order page and on an open photo (marked and first in the sheet); the "⋯" keeps five things; "No avisar" sits next to when the customer is told
- [x] Cuadre del buzón: one card while a pickup runs, every 4 s
- [x] The packed box first, for everybody (photoGroups, and the API); no more "Sin foto de llegada"
- [x] OpenCV from public/vendor (same version and bytes as jsDelivr's), and one line when it does not load
- [x] pickupFlow is "admins" by default; PICKUP_FLOW=1 everybody, 0 nobody
### Review
- Tests: npm run test:box-photos, test:pickup, test:order-paid. Run together with the real API and MySQL.
