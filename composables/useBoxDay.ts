import type { Ref } from 'vue'
import { boxRows, countSent, errorText, goneText, missingFirst, neededRows, nextBox, nextText, progress, readDay, refreshed, sentTo, todayIn, withConfirms, withHolds, withTwins, type DayOrder, type Lang } from '~/utils/boxPhotos'
import { visibleInterval } from '~/utils/sharedPoll'

const KEEP = 'boxly-box-photos-day' // the last list, for opening the page without signal
const saved = () => { try { return JSON.parse(localStorage.getItem(KEEP) || 'null') } catch { return null } }

/**
 * THE BOXES OF A DAY with what this phone still has to send, and the box being photographed with the one after it: the list (AdminBoxPhotos)
 * and the home of who oversees both warehouses (warehouse/WarehouseHome). `late`: which orders of earlier days count (all of them unless it says).
 */
export function useBoxDay({ ns, lang, date, today, late = () => true }: { ns: Ref<string>, lang: Ref<Lang>, date: Ref<string>, today: Ref<string>, late?: (o: DayOrder) => boolean }) {
  const { $customFetch } = useNuxtApp() as any
  const queue = useBoxPhotoQueue()
  const orders = ref<DayOrder[]>([])
  const pending = ref<DayOrder[]>([])
  const found = ref<DayOrder[]>([])
  const loading = ref(true)
  const failed = ref('')
  const staleAt = ref<number | null>(null)
  const broken = new Set<string>() // pictures whose address expired

  let run = 0, shownDay = '', loadedAt = Date.now()
  const load = async (quiet = false) => {
    const mine = ++run
    const day = date.value
    if (shownDay !== day) { orders.value = []; pending.value = []; loading.value = true }
    if (!quiet) failed.value = ''
    try {
      const d = readDay(await $customFetch(`${ns.value}/box-photos/day`, { query: { date: day }, timeout: 20_000 }))
      if (mine !== run) return
      orders.value = shownDay === day ? refreshed(orders.value, d.orders, broken) : missingFirst(d.orders)
      pending.value = shownDay === day ? refreshed(pending.value, d.pending, broken) : d.pending
      broken.clear()
      shownDay = day
      staleAt.value = null
      failed.value = ''
      try { localStorage.setItem(KEEP, JSON.stringify({ day, at: Date.now(), orders: d.orders, pending: d.pending })) } catch {}
    } catch (e) {
      if (mine !== run) return
      if (shownDay !== day) {
        const kept = saved()
        if (kept?.day === day) { orders.value = missingFirst(kept.orders); pending.value = kept.pending; shownDay = day; staleAt.value = kept.at } else failed.value = errorText(e, lang.value)
      } else staleAt.value ||= loadedAt
    } finally {
      if (mine === run) { loading.value = false; if (!staleAt.value) loadedAt = Date.now() }
    }
  }
  watch(date, () => load())

  // ---- what the phone has and the API does not yet ----
  const every = computed(() => [...orders.value, ...pending.value, ...found.value])
  const live = (o: DayOrder) => withTwins([withConfirms(withHolds(every.value.find((x) => x.order_id === o.order_id) || o, queue.holds.value as any), queue.confirms.value as any)], every.value)[0]
  const ordersNow = computed(() => orders.value.map(live))
  // an order of an earlier day leaves this list when its boxes are done and nothing of it is still going up
  const pendingNow = computed(() => pending.value.filter((o) => late(o) && !orders.value.some((x) => x.order_id === o.order_id)).map(live))
  const count = computed(() => progress(ordersNow.value, queue.waiting.value))
  /** Read again, with this order's pictures as they are now: the same number of photos does not mean the same ones. */
  const fresh = (order_id: number) => {
    for (const o of every.value) if (o.order_id === order_id) for (const x of [o.unassigned_thumb, ...o.boxes.map((b) => b.thumb)]) if (x) broken.add(x)
    return load(true)
  }

  // ---- the box on the camera, and after it: the next one of the same order, else the next order of the list that is not finished ----
  const camera = ref<{ order: DayOrder, number: number | null, files: any } | null>(null)
  const shoot = (order: DayOrder, number: number | null, files: any = null) => { camera.value = { order, number, files } }
  const open = (o: DayOrder) => neededRows(o, queue.waiting.value).filter((r) => !r.done)
  const toDo = (o: DayOrder) => !goneText(o, lang.value) && open(o).length > 0
  /** The first box that is not finished; null: they all are. */
  const first = computed(() => { const o = [...ordersNow.value, ...pendingNow.value].find(toDo); return o ? { order: o, number: open(o)[0].number } : null })
  const next = computed(() => {
    if (!camera.value) return null
    const here = live(camera.value.order)
    const same = nextBox(boxRows(here, queue.waiting.value), camera.value.number)
    const day = ordersNow.value, at = day.findIndex((o) => o.order_id === here.order_id)
    const order = same ? here : [...day.slice(at + 1), ...day.slice(0, at + 1), ...pendingNow.value].find((o) => o.order_id !== here.order_id && toDo(o))
    if (!order) return null
    const number = same ? same.number : open(order)[0].number
    return { order, number, other: !same, text: nextText(order, number, lang.value) }
  })

  const off = [
    queue.onSent((photo, p) => {
      if (p.replaces) return void fresh(p.order_id) // one for another: the count is the same, the picture is not
      const at = sentTo(photo, p)
      if (!at) return
      for (const l of [orders, pending, found]) l.value = countSent(l.value, at.order_id, at.box_number, photo.thumb_url || p.thumb, photo.kind)
      // the last one is up: what the API says now (its times, the customer's message)
      if (!camera.value && !queue.waiting.value.length) load(true)
    }),
    queue.onHold(() => load(true)),
    queue.onConfirm((c) => fresh(c.order_id)),
  ]
  let stop = () => {}
  onMounted(() => {
    queue.start()
    load()
    // an open camera is left alone: the list is read again when it closes
    stop = visibleInterval(() => { today.value = todayIn(); if (!camera.value) load(true) }, 60_000)
  })
  // the signal is back: the list too
  watch(queue.online, (on) => { if (on && !camera.value) load(true) })
  watch(camera, (c) => { if (!c) load(true) })
  onBeforeUnmount(() => { run++; stop(); off.forEach((fn) => fn()) })

  return { orders, pending, found, loading, failed, staleAt, broken, load, fresh, live, ordersNow, pendingNow, count, camera, shoot, first, next }
}
