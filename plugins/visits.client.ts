// Page views for the admin's Telemetry → Visitors (server/api/track.post.ts → the API's site_visits). A random visitor id kept in
// this browser (localStorage) and a session that ends after 30 minutes without a page; no cookie, nothing about the person. Staff
// pages (/app/admin, /app/employee) are not counted, nor a browser that asks not to be tracked.
const SKIP = /^\/app\/(admin|employee)(\/|$)/

const id = () => (crypto?.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`)

export default defineNuxtPlugin(() => {
  if (navigator.doNotTrack === '1') return
  const router = useRouter()
  const user = useUser()
  let first = true

  const send = (path: string) => {
    if (SKIP.test(path)) return
    try {
      let visitor = localStorage.getItem('bx-visitor')
      if (!visitor) { visitor = id(); localStorage.setItem('bx-visitor', visitor) }
      const now = Date.now()
      const last = Number(sessionStorage.getItem('bx-seen') || 0)
      let session = sessionStorage.getItem('bx-session')
      const landing = !session || now - last > 30 * 60 * 1000
      if (landing) { session = id(); sessionStorage.setItem('bx-session', session) }
      sessionStorage.setItem('bx-seen', String(now))
      const q = new URLSearchParams(location.search)
      const click = ['fbclid', 'gclid', 'ttclid'].find((k) => q.has(k))
      const body = {
        visitor_id: visitor, session_id: session, is_landing: landing, path,
        referrer: first ? document.referrer : location.origin,
        utm_source: q.get('utm_source') || undefined, utm_medium: q.get('utm_medium') || undefined, utm_campaign: q.get('utm_campaign') || undefined,
        click, user_id: user.value?.id || undefined,
      }
      first = false
      fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {})
    } catch {}
  }

  // the first page once (whichever comes first: the router settling, or its first navigation), then every new page
  let last: string | null = null
  const view = (path: string) => { if (path !== last) { last = path; send(path) } }
  router.isReady().then(() => view(router.currentRoute.value.path))
  router.afterEach((to) => view(to.path))
})
