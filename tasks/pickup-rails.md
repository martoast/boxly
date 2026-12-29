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
- Two settings: PICKUP_FLOW=1 here (the start page, the links) and the API's MAILBOX_RAILS (on | admins). With only the first one on, the page sends people to today's screens.
- label_scans.timing gets green_ms: from the photo to the answer on the screen.
- Search is on the phone (utils/customerSearch.ts), from GET label-scans/customers, in memory only; without the list it asks the API.
- Not measured here: the reader's own time (no model work on that machine). Real phones will say with green_ms.
