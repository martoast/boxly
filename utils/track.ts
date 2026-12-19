// Telemetry from the browser (Alex 2026-12-19): page views (plugins/visits.client.ts) and a short fixed list of named moments —
// the API keeps only its own list (SiteEventController::NAMES). Both go through /api/track (server/api/track.post.ts), which adds
// the country and the user agent. A random visitor id kept in this browser, a session that ends after 30 minutes without a page;
// no cookie, nothing about the person. Never throws, never waits.

const rid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`)

/** This browser's visitor id and the current session; `view` = a page view (it may start a new session). */
export function trackIds(view = false): { visitor: string, session: string, landing: boolean } {
  let visitor = localStorage.getItem('bx-visitor')
  if (!visitor) { visitor = rid(); localStorage.setItem('bx-visitor', visitor) }
  const now = Date.now()
  let session = sessionStorage.getItem('bx-session')
  const landing = !session || now - Number(sessionStorage.getItem('bx-seen') || 0) > 30 * 60 * 1000
  if (landing && (view || !session)) { session = rid(); sessionStorage.setItem('bx-session', session) }
  sessionStorage.setItem('bx-seen', String(now))
  return { visitor, session: session as string, landing: view && landing }
}

// the signed-in account, given by plugins/visits.client.ts (an event can fire outside a component, where useState is not reachable)
let currentUserId: () => number | undefined = () => undefined
export const setTrackUser = (get: () => number | undefined) => { currentUserId = get }

export const trackingOff = () => typeof navigator === 'undefined' || navigator.doNotTrack === '1'

export function trackSend(body: Record<string, any>): void {
  try {
    fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {})
  } catch {}
}

/** A named moment: trackEvent('signup_submitted'), trackEvent('signup_failed', { fields: ['email'] }). */
export function trackEvent(name: string, props?: Record<string, any>): void {
  if (import.meta.server || trackingOff()) return
  try {
    const { visitor, session } = trackIds()
    trackSend({ type: 'event', name, visitor_id: visitor, session_id: session, path: location.pathname, props, user_id: currentUserId() || undefined })
  } catch {}
}
