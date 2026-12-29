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
- "Probable" can only be confirmed: the API has no reason for "not the same package", and any other reason would hide a missing one.
- layouts/employee.vue: a page can ask for more width (definePageMeta wide), used here for the table.
