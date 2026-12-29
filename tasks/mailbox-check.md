# Cuadre del buzón — PO box notices and charges against San Diego scans (Alex 2026-12-28)

Contract: the API's /admin|employee/mailbox-check (one chapter per pickup; the API matches, the screen only shows).

- [x] utils/mailboxCheck.ts + test: verdict in words, lists, reasons, San Diego times, WhatsApp text for the PO box
- [x] components/admin/AdminMailboxCheck.vue (both pages), row / pickup / import sheets
- [x] MailboxCheckCard on the label-scans screen (San Diego only)
- [x] Sidebar, command palette, employee tab (San Diego only), employee middleware
- [x] Screenshots of every state at 390 and 1280 against a fake API kept outside the repo

## Review
- One screen, three views in the URL (this pickup / ?v=history / ?v=flags; ?c=<chapter> opens one), so the phone's back button works.
- The employee side is in English like the rest of the warehouse's screens; the admin side follows the language switch.
- Every minute it reads again while visible. If the list being read would change, it waits behind a "Hay cambios" button.
- Search covers what is loaded; the other pickups are read one by one only when asked (the API has no search by number).
- layouts/employee.vue: a page can ask for more width (definePageMeta wide), used here for the table.

## After the review (2026-12-28)
- Notices without a number and no charge yet: neutral "Falta el conteo cobrado" with the button to add it, never amber (needsCharge). The API's level is not changed.
- "+ Recolección" is about today's scans when nobody registered their pickup; a time that would not join them warns first (joinedBy repeats the API's 3 h / 24 h rule).
- Totals only: opens on Escaneados, blank notices are one line, and nobody is asked about a package without a number.
- Phones: the list comes right under the verdict; search waits behind the magnifier, and results replace the verdict.
- Pendientes counts the ones to confirm too (unresolved.probable, else the loaded pickups), has a red dot when only a charge is open, and lists those pickups.
- "Quizá en la próxima" has its own list (Próxima), so "Por revisar" says the same number in the title and the tab.

## Run against the real API (2026-12-28, local MySQL 8, made-up data)
- A charge no missing package explains has "Ya explicado" (MailboxGapSheet): saved on the pickup as gap_settled + gap_note, with undo. It covers that many packages; what is listed as missing is left out, each of those is settled on its own.
- "Por confirmar": both numbers one under the other, what differs marked. "No es el mismo" is saved on the scan as `other`, so the announced package counts as missing.
- Import: filled / new / still blank / reopened, the time-zone warning, and no saving until the sender is known or chosen.
- One line when a receipt is missing. A receipt with only its amount counts as charged ($1 each) and is not asked for again.
- joinedBy follows the API when the scans before a pickup already have one of their own.
- Search finds either number of a pair to confirm.

## Round 2: receipts by email (2026-12-28)
- The API says why a pickup is not right (`reasons`); the screen words it. "Esperando el recibo" (gray, a day after the last scan), then "No llegó el recibo" (amber), never green without one.
- Several receipts scanned together: each with its date, charged and announced; its scanned and missing only when the notices have numbers, else "Escaneados juntos". Also as lines under the pickup in Anteriores.
- "Registrar recolección a mano" is a link at the bottom: receipts come by themselves.
- The alert mail links to ?c=p<pickup id>: it keeps opening the pickup when its key changes, and says so when the pickup is gone.

## How many to pick up (2026-12-29, branch mailbox-to-pick-up)
- Última starts, on a phone, with "Unos 12 por recoger" (toPickUp): the open chapter's notices, since the last receipt. A guide, so always "unos". Same line on the label-scans card.
- Never a 0 when the notices stopped: 3 working days without one (noticesStale, now the alert email's own rule), or a last pickup that was charged and never announced.
- Scanned and its receipt not here: the count starts at the first scan, and the small line says it may hold some already picked up.

## Reached Tijuana (2026-12-29)
- `in_tijuana`: San Diego did not scan it and Tijuana did (the API decides, whole numbers only). Its own list, "Llegó a Tijuana, 12 dic", nothing to settle. When it is all that is left, the pickup is amber and says so.
- The API leaves the label's photo out for San Diego staff: the name is printed on it.
