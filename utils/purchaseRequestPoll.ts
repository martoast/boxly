// What the order card needs from GET /purchase-requests/{id}, and when it is worth asking again (utils/sharedPoll.ts polls it,
// once per request however many cards show it). Pure: the test runs it without Vue.
import { quoteInFlight, type StoreQuote } from './storeQuotes.ts'

// Once every store settled, the invoice follows within seconds (Stripe); a request still unquoted after about a minute went
// to the team's manual quote. (Was "8 polls at 8 s"; with the backoff the poll count no longer tracks time.)
export const INVOICE_WAIT_MS = 60_000

export function prWorking(r: any): boolean {
  const quotes: StoreQuote[] = r?.store_quotes ?? []
  return !r || (r.status === 'pending_review' && (!quotes.length || quotes.some(quoteInFlight)))
}
export function prSettledWithoutInvoice(r: any): boolean {
  const quotes: StoreQuote[] = r?.store_quotes ?? []
  return r?.status === 'pending_review' && quotes.length > 0 && !quotes.some(quoteInFlight)
}
/** Poll again: while the agent works, then up to INVOICE_WAIT_MS more for the invoice. */
export function prPollMore(r: any, settledSince: number | null, now: number): boolean {
  if (!r || prWorking(r)) return true
  return prSettledWithoutInvoice(r) && (settledSince == null || now - settledSince < INVOICE_WAIT_MS)
}
