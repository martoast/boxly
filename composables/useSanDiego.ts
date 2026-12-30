import type { Overview } from '~/utils/warehouseHome'
import { visibleInterval } from '~/utils/sharedPoll'

/** San Diego as it is now (no amounts): every 5 s while a pickup is going on and this screen is looked at, else every 20 s. */
export function useSanDiego() {
  const { $customFetch } = useNuxtApp() as any
  const data = useState<Overview | null>('san-diego', () => null) // the last look is there at once on the other page, also without a signal
  const failed = ref(false)
  let asked = 0, busy = false
  const look = async () => {
    if (busy) return
    busy = true
    asked = Date.now()
    try { data.value = await $customFetch('/employee/mailbox-check/overview', { timeout: 15_000 }); failed.value = false } catch (e: any) { failed.value = true; console.warn('[san diego]', e?.status) } finally { busy = false }
  }
  let stop = () => {}
  const back = () => { if (!document.hidden) void look() }
  onMounted(() => {
    void look()
    stop = visibleInterval(() => { if (data.value?.visits.length || failed.value || Date.now() - asked > 18_000) void look() }, 5000)
    window.addEventListener('online', back)
    document.addEventListener('visibilitychange', back)
  })
  onBeforeUnmount(() => { stop(); window.removeEventListener('online', back); document.removeEventListener('visibilitychange', back) })
  return { data, failed, look }
}
