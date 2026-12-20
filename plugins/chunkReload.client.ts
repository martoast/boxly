// A page opened BEFORE a deploy asks for the old build's JavaScript files when it moves to another page; Netlify has replaced
// them, so the move fails silently (Safari: "Importing a module script failed." on /login — the login button "did nothing",
// Alex 2026-12-19). Then load the page fresh instead: the new build has the files. At most once a minute per page, so a real
// outage can never become a reload loop.
const CHUNK = /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Unable to preload CSS|Loading chunk .* failed/i

export default defineNuxtPlugin(() => {
  let going = false // the first reload wins (a failed page move also surfaces as an unhandled rejection right after)
  const reload = (path: string) => {
    if (going) return false
    try {
      const key = `chunk-reload:${path}`
      const last = Number(sessionStorage.getItem(key) || 0)
      if (Date.now() - last < 60_000) return false
      sessionStorage.setItem(key, String(Date.now()))
    } catch {}
    going = true
    window.location.assign(path)
    return true
  }
  const router = useRouter()
  // a move to another page whose code could not load: go there with a full page load
  router.onError((error: any, to) => {
    if (CHUNK.test(String(error?.message || error))) reload(to?.fullPath || location.href)
  })
  // the same failure outside a page move (a component loaded later): reload this page. (vite:preloadError is left alone: during
  // a page move it reaches router.onError above, which knows where the person was going.)
  window.addEventListener('unhandledrejection', (e: any) => {
    if (CHUNK.test(String(e?.reason?.message || e?.reason || ''))) reload(location.pathname + location.search)
  })
})
