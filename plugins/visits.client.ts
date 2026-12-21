// Page views and the moments any page can have (utils/track.ts): a WhatsApp or payment link opened, an error in the page, how long
// the first page took to load. Staff pages (/app/admin, /app/employee) are not counted, nor a browser that asks not to be tracked.
import { setTrackUser, trackEvent, trackIds, trackingOff, trackSend } from '~/utils/track'

const SKIP = /^\/app\/(admin|employee)(\/|$)/

export default defineNuxtPlugin(() => {
  if (trackingOff()) return
  const router = useRouter()
  const user = useUser()
  setTrackUser(() => user.value?.id)
  let first = true
  let last: string | null = null
  const staffPage = () => SKIP.test(location.pathname)

  const view = (path: string) => {
    if (path === last || SKIP.test(path)) return
    last = path
    try {
      const { visitor, session, landing } = trackIds(true)
      const q = new URLSearchParams(location.search)
      trackSend({
        type: 'view', visitor_id: visitor, session_id: session, is_landing: landing, path,
        referrer: first ? document.referrer : location.origin,
        utm_source: q.get('utm_source') || undefined, utm_medium: q.get('utm_medium') || undefined, utm_campaign: q.get('utm_campaign') || undefined,
        utm_content: q.get('utm_content') || undefined, utm_term: q.get('utm_term') || undefined, sc: q.get('sc') || undefined, // sc: Suite's lead bot links
        click: ['fbclid', 'gclid', 'ttclid'].find((k) => q.has(k)), user_id: user.value?.id || undefined,
      })
      first = false
    } catch {}
  }
  // the first page once (whichever comes first: the router settling, or its first navigation), then every new page
  router.isReady().then(() => view(router.currentRoute.value.path))
  router.afterEach((to) => view(to.path))

  // links opened: WhatsApp, and payment (Stripe invoices / checkout)
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
    if (!a || staffPage()) return
    const host = (() => { try { return new URL(a.href).hostname } catch { return '' } })()
    if (/(^|\.)wa\.me$|whatsapp\.com$/.test(host)) trackEvent('whatsapp_clicked')
    else if (/^(invoice|checkout|buy|pay)\.stripe\.com$/.test(host)) trackEvent('pay_clicked', { host })
  }, { capture: true })

  // errors in the page: at most 5 per page load, the same message once
  const seen = new Set<string>()
  const report = (message: string, source?: string) => {
    if (staffPage() || seen.size >= 5 || !message || seen.has(message) || /extension:\/\/|ResizeObserver loop/.test(`${message} ${source || ''}`)) return
    seen.add(message)
    trackEvent('js_error', { message: message.slice(0, 300), source: (source || '').slice(0, 200) })
  }
  window.addEventListener('error', (e) => report(e.message, e.filename ? `${e.filename}:${e.lineno}` : undefined))
  window.addEventListener('unhandledrejection', (e: any) => report(String(e.reason?.message || e.reason || 'unhandled rejection'), e.reason?.stack?.split('\n')[1]?.trim()))

  // how long the first page took (once per load)
  const perf = () => setTimeout(() => {
    try {
      const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      if (n && !staffPage()) trackEvent('page_perf', { load_ms: Math.round(n.loadEventEnd || n.duration), ttfb_ms: Math.round(n.responseStart) })
    } catch {}
  }, 0)
  if (document.readyState === 'complete') perf(); else window.addEventListener('load', perf, { once: true })
})
