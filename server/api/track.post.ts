/**
 * One page view (plugins/visits.client.ts) → the API's site_visits (Alex 2026-12-19: "track the visitors like Google Analytics —
 * where they come from, mobile or desktop"). This route only adds what the browser cannot say about itself: its country and
 * region (Netlify's geo header) and its user agent. Never fails the page: always 204.
 */
const API_BASE = (process.env.API_URL || 'https://api.boxly.mx').replace(/\/$/, '')

function geo(event: any): { country?: string, region?: string } {
  try {
    const raw = getHeader(event, 'x-nf-geo')
    if (raw) {
      const g = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'))
      return { country: g?.country?.code, region: g?.subdivision?.name }
    }
  } catch {}
  const c = getHeader(event, 'x-country')
  return c ? { country: c } : {}
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null)
  setResponseStatus(event, 204)
  if (!body || typeof body !== 'object' || !body.visitor_id || !body.path) return null
  const pick = (k: string, n: number) => (typeof body[k] === 'string' ? body[k].slice(0, n) : undefined)
  await $fetch(`${API_BASE}/track/visit`, {
    method: 'POST',
    headers: { accept: 'application/json' },
    body: {
      visitor_id: pick('visitor_id', 40), session_id: pick('session_id', 40), is_landing: !!body.is_landing,
      path: pick('path', 1000), referrer: pick('referrer', 1000),
      utm_source: pick('utm_source', 200), utm_medium: pick('utm_medium', 200), utm_campaign: pick('utm_campaign', 200),
      click: ['fbclid', 'gclid', 'ttclid'].includes(body.click) ? body.click : undefined,
      user_id: Number.isInteger(body.user_id) ? body.user_id : undefined,
      ua: (getHeader(event, 'user-agent') || '').slice(0, 600),
      ...geo(event),
    },
    timeout: 4000,
  }).catch(() => {})
  return null
})
