// The label scanner pages are cross-origin isolated (nuxt.config routeRules: COOP + COEP) so the on-phone reader can use several
// threads. Isolation belongs to the document, so moving in and out of those pages inside the app would carry the wrong state:
// into the scanner without it (the reader stays on 1 thread), or out of it WITH it (other pages' images from other sites would not
// load). Crossing that line is a full page load instead — once per page per session, so a host that ever drops the headers can
// never put the app in a reload loop (it just runs on 1 thread, as before).
const SCANNER = /^\/app\/(admin|employee)\/label-scans\/?$/

export default defineNuxtPlugin(() => {
  const router = useRouter()
  router.beforeEach((to, from) => {
    if (!from.matched.length || to.path === from.path) return // first page of this load, or the same page (a filter, a query)
    const into = SCANNER.test(to.path)
    const isolated = !!globalThis.crossOriginIsolated
    if (into === isolated) return
    const key = `coi-load:${into ? 'in' : 'out'}:${to.path}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch { return }
    window.location.assign(to.fullPath)
    return false
  })
})
