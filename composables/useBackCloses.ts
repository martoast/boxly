/** A full-screen view the phone's back gesture closes, instead of leaving the page (the camera, the photo viewer).
 * While it is open the address carries ?ver=1; back takes it off, and so does closing it with its own button. */
export const useBackCloses = (open: () => boolean, close: () => void) => {
  const route = useRoute()
  const router = useRouter()
  let pushed = false
  const without = () => { const { ver, ...rest } = route.query; return rest }
  watch(open, async (on) => {
    if (on && !pushed) { pushed = true; await router.push({ query: { ...route.query, ver: '1' } }) }
    else if (!on && pushed) { pushed = false; if (route.query.ver) router.back() }
  })
  watch(() => route.query.ver, (v) => { if (!v && pushed) { pushed = false; close() } })
  // reloaded with it open: there is nothing to show
  onMounted(() => { if (route.query.ver && !pushed) router.replace({ query: without() }) })
}
