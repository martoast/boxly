// The label scanner pages are cross-origin isolated (nuxt.config routeRules: COOP + COEP) so the on-phone reader can use several
// threads. Isolation belongs to the document, so moving in and out of those pages inside the app would carry the wrong state:
// into the scanner without it (the reader stays on 1 thread), or out of it WITH it (other pages' resources from other sites may
// not load). Crossing that line is a full page load instead — every time (utils/scannerIsolation.ts).
import { needsFullLoad } from '~/utils/scannerIsolation'

export default defineNuxtPlugin(() => {
  const router = useRouter()
  router.beforeEach((to, from) => {
    if (!from.matched.length) return // the first page of this load
    let last = null
    try { last = JSON.parse(sessionStorage.getItem('coi-load') || 'null') } catch {}
    if (!needsFullLoad(to.path, from.path, !!globalThis.crossOriginIsolated, last, Date.now())) return
    try { sessionStorage.setItem('coi-load', JSON.stringify({ path: to.path, at: Date.now() })) } catch {}
    window.location.assign(to.fullPath)
    return false
  })
})
