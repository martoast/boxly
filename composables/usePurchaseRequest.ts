// The order card's purchase request, polled ONCE per request however many cards show it (utils/sharedPoll.ts: one poller
// per id, 4 s → 8 s → 15 s while nothing changes, nothing while the tab is hidden).
import { ref, onBeforeUnmount, getCurrentInstance } from 'vue'
import { createPollRegistry } from '~/utils/sharedPoll'
import { prPollMore, prSettledWithoutInvoice } from '~/utils/purchaseRequestPoll'

// when each request was first seen with every store settled and no invoice yet (shared by its cards)
const settledSince = new Map<string, number>()
// requests read once, not polled (the team flow: the personal-shopping team quotes it, maybe hours later)
const readOnce = new Set<string>()
let registry: ReturnType<typeof createPollRegistry<any>> | null = null
function pollRegistry() {
  if (registry) return registry
  const { $customFetch } = useNuxtApp() as any
  registry = createPollRegistry<any>({
    fetch: async (id) => { const r = await $customFetch(`/purchase-requests/${id}`); return r?.data ?? r },
    more: (r, _state, key) => {
      if (readOnce.has(key)) return !r
      if (prSettledWithoutInvoice(r)) { if (!settledSince.has(key)) settledSince.set(key, Date.now()) } else settledSince.delete(key)
      return prPollMore(r, settledSince.get(key) ?? null, Date.now())
    },
  })
  return registry
}

export function usePurchaseRequest(id: number | string, onUpdate?: (r: any) => void, opts: { once?: boolean } = {}) {
  if (opts.once) readOnce.add(String(id))
  const request = ref<any>(null)
  const loadError = ref(false)
  // The invoice wait is over (stores settled a minute ago, no invoice): the team's manual quote.
  const invoiceWaitOver = ref(false)
  const release = pollRegistry().subscribe(id, (s) => {
    request.value = s.value
    loadError.value = s.error
    invoiceWaitOver.value = !prPollMore(s.value, settledSince.get(String(id)) ?? null, Date.now()) && prSettledWithoutInvoice(s.value)
    onUpdate?.(s.value)
  })
  if (getCurrentInstance()) onBeforeUnmount(release)
  return { request, loadError, invoiceWaitOver, refresh: () => pollRegistry().refresh(id), release }
}
