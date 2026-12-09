# Receipts on an order at any stage — customer and admin (Alex 2026-12-09)

## Plan
- [x] API: customer POST /orders/{id}/proofs at any status, 25 MB per PDF; customer DELETE stays before processing (enforced).
      Admin POST/DELETE /admin/orders/{id}/proofs (any status) already live.
- [x] components/OrderProofs.vue: list + "Agregar recibo (PDF)" + remove; one file per request; PDF only, ≤25 MB.
- [x] Customer order page and admin order page use it (the read-only lists showed only when files existed).

## Review
- The customer's items page keeps its own upload (unchanged). Removing a receipt is hidden for customers once the order is
  processed (same rule as the API); admins can always remove.

# Compra asistida: the search survives going to an order and back (Alex 2026-12-09)

## Plan
- [x] Admin + employee (shopping) purchase-request lists: search, status, source and page read from and written to the URL
      (router.replace), so the browser back button returns to the same list.
- [x] The list remembers its URL (useState); the detail page's back arrow and its after-delete redirect go there (they linked
      to the bare list URL, which dropped the search even with the URL fix).

## Review
- Root cause: the filters lived only in the page's memory; the detail page's arrow pointed at the plain list URL.

# Admin orders: "Pago Pendiente" is slow (Alex 2026-12-09)

## Plan
- [x] API: Order::scopePendingPayment (same rule as the page: not paid_at, boxes' prices or box_price minus amount_paid > 0),
      in SQL; GET /admin/orders?pending_payment=1 pages normally; the CSV export uses the same scope.
- [x] pages/app/admin/orders/index.vue: send pending_payment, drop the 500-order fetch + browser filter + manual paging.

## Review
- Root cause: the filter downloaded the newest 500 orders with items, boxes and customer, then filtered in the browser —
  slow, and any unpaid order older than the newest 500 never appeared.

# Label scans: Alex's first live scans (2026-12-08)

## Plan
- [x] Camera shot without a tracking number → "toma otra foto", not saved (junk rows "VIRGINIA AE", "SHARK", "Fernando").
- [x] Scanner list: a pending "¿De quién?" shows "?" instead of the green ✓ (✓ only meant "saved").
- [x] API 3129e36: a name people confirmed 3+ times for one customer (never another) is sure even with a second possible
      customer (Fernando Garcia: two customers share the name, the frequent one needed a tap on every package).

# Label scans: the phone reads the label — OpenAI path removed (Alex 2026-12-08)

## Plan
- [x] utils/labelReader/: Neon's browser reader (vendored src only; onnxruntime-web 1.31.1, single-thread WASM self-hosted by
      the build). Models come from the API (private Spaces, staff only): det/cls stock, rec fine-tuned on our labels.
- [x] utils/labelReaderClient.ts: one reader per page; warmed when the camera opens or photos are picked.
- [x] AdminLabelScans.vue: readLocally() replaces /api/label-read: barcodes → tracking (assignTracking), reader → passes of
      name lines → upload; the API matches (sure = assigned; likely / ambiguous / none → "¿De quién es?" card). Reads one at a time.
- [x] utils/labelBarcodePasses.ts + labelPhoto.ts: extra zxing passes (CLAHE; 1.5× + unsharp) when no tracking / USPS only.
- [x] Deleted server/api/label-read.post.ts and server/utils/labelRead.ts (OpenAI prompt, schema, printed-read fallback).

## Review
- Gold (185): phone reader 87/156 customers, 0 wrong (Neon); tracking from barcodes 137 → 143 with the extra passes (measured
  here on the phone's real decodes).
- Printed-number fallback (Neon's printed.ts), used only without a barcode number. Checked on the gold numbers: every true UPS
  (47), FedEx-12 (27), USPS (33), LaserShip (20), OnTrac (10) number passes; one-digit misreads pass 0/688 USPS, 1/270 FedEx,
  but 126/629 UPS (its check digit misses 3↔8 at even positions) and all OnTrac/LaserShip (no check digit) → those are saved
  flagged for a person (needs_check), USPS/FedEx trusted.
- End-to-end check of the vendored code in Node + the live match-text on 6 hard rows: 1 right, 0 wrong, 5 asked.
- Node timing (single-thread WASM): 1 pass 1.6–3.3 s, 4 passes 8.5–12 s. Real numbers come from the iPhone.
- Lost on purpose: two labels in one photo now give one row (the reader reads the main label).

# Label scans: the FedEx / OnTrac 2D code (Neon's run 3, 2026-12-08)

## Plan
- [x] utils/labelTracking.ts: parse the MH10.8.3 2D code ("[)>" …): tracking (FedEx Express 16 digits → first 12) + the
      recipient exactly as printed; UPS Mail Innovations (MI+18) and SwiftX (SWX+18).
- [x] server/utils/labelRead.ts: a name from the label's own 2D code beats the vision model's read.

## Review
- 44 of 1,258 scans carry the 2D code. Gold tracking 153 → 154 correct (wrong 13 → 12). Replay changes on saved rows were all
  corrections (MI numbers where the AI had invented a 1Z, FedEx 2D numbers where the linear read had a wrong digit).

# Label scans: "¿De quién es?" — fix a doubtful scan at the scanner (Alex 2026-12-08: "yea do it")

## Plan
- [x] API (boxly-api): POST label-scans/{id}/candidates {q?} → {id, name, city, phone_last4, why} (strict rule, then loose,
      then first name + one word; or a search by name / phone digits / email). Admin + employee. Never full phone/email.
- [x] API: PUT label-scans/{id} {dismiss: not_customer|return|staff} → nobody, never in the arrivals feed again.
- [x] API: arrivals leaves dismissed scans out (Suite asked: no more questions to Erick about them).
- [x] components/admin/LabelOwnerCard.vue: label photo + what was read, one-tap candidates, search, "Tomar otra foto",
      "No es cliente / Devolución / Staff". A tap = PUT user_id ('manual'): the arrival WhatsApp goes out as for any match.
- [x] AdminLabelScans.vue: a saved scan with no sure customer (or no tracking) keeps `ask`; a "¿De quién es?" list under
      the progress bar opens the card. LabelCameraScanner.vue: amber pill + buzz, a yellow "¿De quién?" button in the
      recent list, and the camera does not shoot while the card is open.

## Review
- Never an automatic pick: the card only offers; strict+loose keeps two possible customers as two buttons.
- Retake deletes that scan row and leaves the camera open for the new shot.
- Tests: API LabelScanOwnerTest (4) + full suite 546 OK; app build + label tests OK.

# Label scans: smaller photo upload (2026-12-08, Alex: scanning is slow on the warehouse signal)

## Plan
- [x] utils/labelPhoto.ts: the scan JPEG stays 1600 px (name accuracy needs it) at quality 0.70 instead of 0.85.

## Review
- Measured on 40 hand-checked label photos: same AI name reads (25/40 exact both), 376 → 123 KB per photo. The read
  upload (base64) goes ~500 → ~165 KB; the stored photo shrinks the same. Next: read on the phone (plan with Neon).

# Label scans: tracking numbers lost to unknown barcode formats (2026-12-08)

Alex asked to improve label scanning (with Neon: own reader later, measured first). Step 1, the cheap fix found in the data:
70 of 1,258 scans decoded the barcode but our parser didn't know its format, so the AI's printed read (often wrong) was used.

## Plan
- [x] utils/labelTracking.ts: patterns seen on real labels — FedEx Express 34-digit (last 12 = TRK#), Veho (17 hex),
      DashLink (DD+15, DFYNE/Radial), GOFO (GFUS+14), J&T (JT+digits), DHL eCommerce (JJD…), UPU S10 international post.
- [x] barcodeForPrinted(): an unknown carrier's barcode that matches the printed read is kept exactly (future carriers).
- [x] server/utils/labelRead.ts: use it before the printed read; a barcode number is exempt from the blurry/glare check.
- [x] Tests (labelTracking.test.mjs) + replay on all 1,258 real rows.

## Review
- 70 lost → 54 recovered (53 patterns + 1 fallback); the other 16 never decoded the main barcode (a decoding problem, next step).
- Replay on rows that already had a number: 1,025 same, 18 changed — all corrections (AI misreads replaced by the exact
  barcode; row 98 had picked another package's USPS label in the background).
- No API change: carrier is a free string (max 40).
- Gold check (185 hand-checked photos): tracking correct 118 → 153 of 182, wrong 13 → 13, missing 51 → 16. One new error
  found there and fixed: on DHL Express labels the JJD barcode is the piece number; the 10-digit barcode beside it is the
  waybill (a 10-digit code alone stays ignored — FedEx labels carry them too). All 13 left wrong are barcodes the phone
  never decoded (UPS 1Z on SurePost/Ground Saver, motion blur): the server-side decoder step.

# Admin: picking a box size fills its dimensions (Alex 2026-12-04)

"Super annoying how it makes you add the box size manually." The box products (GET /products) already carry max_length /
max_width / max_height (cm).

## Plan
- [x] utils/boxDims.ts: product → {length, width, height} (null without dimensions) + test.
- [x] AdminOrderModalConsolidate.vue: each box row's size select @change fills that row's L/W/H.
- [x] orders/[id]/edit.vue "Agregar caja" modal: the size select @change fills newBox L/W/H.

## Review
- Weight is left alone (the package's real weight). Changing the size refills L/W/H; they stay editable.
- Extended Small/Medium/Large and Jumbo have no dimensions in Stripe → nothing filled until they get max_length/width/height.

# Label scans that survive a slow warehouse connection (Alex 2026-12-02)

Erick scanned fast in San Diego (admin, camera) on a weak signal: 16 of 24 uploads failed with "[POST] …/admin/label-scans:
<no response>". The API was healthy (no restarts, CPU 14%, memory 52%) and never received them: the phone dropped them. Nothing
retried, so those packages were missing (all 10 trackings in his screenshot: not saved).

## Plan
- [x] utils/labelUploadOutbox.ts: createLimiter (2 uploads at once instead of 6 on one weak uplink), withRetry (no response /
      5xx / 408 / 429 → again after ~3 s, 10 s, 30 s, then every minute ~12 min, jittered; 422 is not retried), and an
      IndexedDB outbox so a label is kept on the phone until the API has it.
- [x] AdminLabelScans.vue: reading stays 6-parallel; each upload runs on its own (status 'uploading'), so a retrying upload
      never stalls the next reads. Camera shots go into the outbox the moment they are taken; a read label is kept with its
      packages; done/duplicate/retake removes it. On page open and when the connection comes back, what is left is sent.
      Amber "Señal débil, reenviando (n/13)" while retrying.
- [x] Tests: utils/labelUploadOutbox.test.mjs; local build against a fake API that drops every 2nd upload with no response:
      20 photos at once → 20 saved (19 drops); page reloaded mid-upload → all 20 saved, outbox empty.

## Review
- Safe to resend: the API answers a box this warehouse already has with its existing row (duplicate).
- IndexedDB needs plain copies (Vue reactive proxies made every put fail silently — found by the reload test).
- Photos picked from the gallery but not yet read when the tab dies are not kept (they are still in the phone's gallery);
  camera shots are kept from the moment they are taken.

# Team-quoted orders: the AI search builds the box, the team sends the invoice (Alex 2026-11-30)

Alex: shoppers aren't used to the fully automated checkout; they should search, build the Boxly box, and send it. That box
becomes a purchase request for the personal-shopping team, who add the real shipping, taxes and commission and send the
Stripe link. Keep the automated flow (live store checkouts → auto invoice) in the code, behind one switch, to come back to.
Decisions (Alex): nothing automated after the box is sent (no store browsers, no background quote); button "Solicitar cotización".

## Plan
API (boxly-api)
- [x] One switch: `services.order_flow` = env BOXLY_ORDER_FLOW, `team` (new default) | `automated` (today's flow).
- [x] CartController::finalize: start CartQuotes only when the flow is `automated`. In `team`: purchase request
      (pending_review) + team email + the customer's "recibimos tu solicitud" email right away (already the no-quote path).
- [x] GET /cart and POST /cart/finalize say `order_flow`, so the app words things right.
- [x] Check the customer email copy fits ("nuestro equipo te contactará con el total final").
- [x] Tests: team flow → no store_quotes, no quote job, emails sent; automated → unchanged.
App (boxly-lead)
- [x] Box card button "Solicitar cotización" and steps (Agrega · Solicita · Te contactamos · Pagas) in team flow.
- [x] AI prompt + finalize_order tool text in team flow: the request goes to the personal-shopping team, who contact the
      shopper by WhatsApp with the final total (shipping, taxes, commission) and the payment link; no live checkout promise.
- [x] Order card in team flow: "Solicitud recibida" + the items and store prices (estimate), what happens next; no live
      video, no store rows, no polling loop (one read; Pagar shows once the team sent the invoice).
- [x] Chat lines after sending: the existing team next-steps lines, right away.
- [x] Tests + build. The team's side already exists: request page → items, store total incl. shipping/tax + commission %
      → POST /quote creates and sends the Stripe invoice (AdminPurchaseRequestController::createQuote).

## Review
- API (boxly-api): `services.order_flow` (BOXLY_ORDER_FLOW, default `team`); finalize starts CartQuotes only in
  `automated`; /cart + finalize return `order_flow`. The "recibimos tu solicitud" email already says the team sends the
  final quote with shipping, taxes and fee, so it is unchanged. CartQuotesTest pins `automated`; 2 new tests; 520 pass.
- App: box card "Solicitar cotización" + steps Agrega · Solicita · Te contactamos · Pagas (no store badges); the chat
  sends `orderFlow` so the prompt swaps the Finalizar/live-checkout lines (teamFlowPrompt, test:team-flow guards the
  swaps); finalize_order answers the team flow from the API's order_flow; the order card shows "Solicitud recibida",
  the items + store prices and what happens next, read once (no polling); Pagar appears once the team sent the invoice.
- Back to the automated flow: set BOXLY_ORDER_FLOW=automated on the API (nothing else).
- Deploy order: app first, then API (an app ahead of the API still gets the automatic quote; an API ahead of the app
  would leave the old card on "Preparando…").

# One poller per order, nothing while hidden, no live-browser remount loop (Alex 2026-11-30)

Problem: boxly-api (512 MB) restarted every ~2 h on 2026-11-30. At the last crash one checkout (PR 671) was being polled
every 0.5-2 s, and live session 1928 re-read + re-minted /ticket every few seconds. Alex: "remove that looping call... we
need to be efficient with the api and workers and things scheduled".

## Plan
- [x] utils/sharedPoll.ts: one poller per key, ref-counted by its subscribers; backoff 4 s → 8 s → 15 s while the answer
      is unchanged (a change resets to 4 s); no fetch while document.hidden, one fetch on coming back; 5 errors stop it.
      visibleInterval() for plain intervals.
- [x] composables/usePurchaseRequest.ts + utils/purchaseRequestPoll.ts: the order card's GET /purchase-requests/{id}
      through the shared poller (the 'progress' and 'invoice' cards of one request share it). Invoice wait = 60 s settled.
- [x] components/CheckoutCard.vue: uses it (its own setTimeout loop removed).
- [x] Live browser remount loop: ShoppingAssistant watched cart.live_sessions[0] by OBJECT; every 8 s cart poll put an
      ENDED browser back on screen → its card + panel re-read the session and minted a ticket, again and again.
      utils/liveShown.ts: by id, and a browser this page saw end is never shown again.
- [x] admin wall (60 s) and CustomerMapScreen (120 s): visibleInterval.
- [x] Tests: `npm run test:polling`; nuxi build passes.

## Review
- Requests per open order card: was 2 GETs / 4 s for the whole checkout (+8 s polls after); now 1 GET at 4/8/15 s, and
  none in a hidden tab. The ticket loop is gone (an ended browser stays ended).
- The automated flow is unchanged otherwise (same statuses, same announcements, same manual-quote cut-off ≈1 min).
