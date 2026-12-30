# The guided PO box pickup, app part (2026-12-29, branch pickup-rails)
One thing on the screen, one big button: how many wait → count them at the counter → scan them one at a time → done. Off until Alex has seen it.

## Plan
- [x] The scan step as pure code (utils/pickupScan.ts) with a test for every path
- [x] Take the camera, the reader and the two uploads out of the label scanner so both screens use the same ones; the scanner page stays as it is
- [x] The phone flow (components/pickup), San Diego's start page and the admins' button, behind PICKUP_FLOW
- [x] The admin's live card and the steps of each past pickup
- [x] Run it with a camera film against a fake API, then against the real API code with made-up data

## Review
- utils/pickupScan.ts decides, composables/usePickupScan.ts reads / sends / remembers, PickupScan.vue draws. One label at a time: the camera looks for the next one meanwhile but may only shoot when this one is settled.
- Kept scans: 3 s without an answer, or a lost connection, and he goes on ("Saved"). Only those are asked about at the end. The visit is finished on the API after they are all there, so a weak signal never looks like missing packages.
- Reload / call: the phone's memory (localStorage: numbers and label names of this visit, no photos; photos stay in the outbox as today) and the API's visit bring him back to the same step and count.
- Another screen can send a pickup's kept labels (the outbox entry carries the visit).
- utils/labelRead.ts, utils/labelUpload.ts and composables/useLabelCamera.ts are the scanner's own code, moved. Checked with the same film on main and on this branch: same messages, same requests.
- Two settings: PICKUP_FLOW here (admins by default, 1 everybody, 0 nobody: the start page, the links) and the API's MAILBOX_RAILS (admins by default, on, off). With only the first one on, the page sends people to today's screens.
- label_scans.timing gets green_ms: from the photo to the answer on the screen.
- Search is on the phone (utils/customerSearch.ts), from GET label-scans/customers, in memory only; without the list it asks the API.
- Not measured here: the reader's own time (no model work on that machine). Real phones will say with green_ms.

## App and API together (2026-12-29)
Run for real (API on MySQL 8, built app, a live fake camera, two or three browsers). What it found, all fixed:
- Signal back after a minute: what was kept waited up to another minute for its next try, and two waiting labels held both upload places, so each next one took 3 s. Now everything goes at once when anything gets through.
- "Close" tapped with no signal at the end: the finish was forgotten and the pickup stayed open. Now it is sent.
- A second person saw "Nothing to pick up" once the first label was scanned, and could not join. When the other one finished, this phone stayed at "3 of 4".
- Straight from one label to the next: up to 3 s (the camera waited to see the first one leave). Now it asks for the barcode after 0.7 s.
- Chrome's toBlob waited for an idle moment: up to 0.85 s of nothing per photo.
- "Move closer" counted from after the photo was read (5.2 s); now from when he showed it (2.7 s with an unreadable barcode: that is the barcode's own hard passes).

## After the two reviews (2026-12-29)
- [x] A double tap is one tap (nothing is taken on a screen that has just appeared, and until the tapping stops); "I'm done" is up beside the counter, only once something is scanned
- [x] The team is told on Close, after 10 s (60 s when all is scanned) or when the phone is put away, not on the tap: "I found one" / "I have one more" until then
- [x] One arrow at the top left, one step back, from the camera too while nothing is scanned; from the first question it is "started by mistake": nothing recorded, nobody told
- [x] The clerk found only some: "Not all of them" goes to the number. The numbers for the clerk are a screen of their own
- [x] A customer he chose can be changed with a tap on the name until the next label; two quick taps never answer two questions
- [x] A photo of nothing: "Take it again" deletes it. A box saved without a number that is read afterwards gets that number instead of being one more
- [x] The questions at the end are the same sheet over the photo of the label
- [x] The clerk's step and number survive a reload; the phone never counts one more than the API; one question for one package
- [x] Admin: how it ended is one line ("Escaneó 10 de 12, no encontró 2"); what he is picking up is not "por recoger" any more
- [x] Merged with main of 2026-12-29: Box photos is in the menu. A kept label's photo that comes from the API goes through /scan-photos (this page is cross-origin isolated; the photo store alone is blocked there)

Changed from the approved design, for Alex to see: no bars and no "Count" / "Finish" on top; "Move closer" is plain text ("Hold still" when the label already fills the view) and the photo is the button; "I don't know" is a button and "Not a customer's" is at the top right.
