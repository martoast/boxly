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
