<template>
  <section :class="isEmployee ? '' : 'min-h-full bg-gray-50'">
    <div :class="isEmployee ? '' : 'mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8'">
      <header class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="whitespace-nowrap text-lg font-extrabold leading-tight min-[380px]:text-xl text-gray-900 sm:text-3xl">{{ t.title }}</h1>
          <p class="mt-1 hidden text-sm text-gray-500 sm:block">{{ t.subtitle }}</p>
        </div>
        <button v-if="!searching" type="button" class="inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-800 min-[380px]:text-[15px] hover:bg-gray-50" @click="searching = true"><MagnifyingGlassIcon class="h-5 w-5" aria-hidden="true" />{{ t.search }}</button>
      </header>

      <BoxPhotoSearch v-if="searching" class="mt-3 max-w-xl" :ns="ns" :lang="lang" autofocus closable @found="found = $event" @close="searching = false; found = []" />

      <!-- the day -->
      <nav v-if="!found.length" class="mt-3 flex items-center rounded-2xl border border-gray-200 bg-white" :aria-label="t.pickDay">
        <button type="button" class="grid h-12 w-12 shrink-0 place-items-center text-gray-700" :aria-label="t.previous" @click="goDay(shiftDay(date, -1))"><ChevronLeftIcon class="h-6 w-6" /></button>
        <label class="relative flex h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg text-[15px] font-bold text-gray-900 focus-within:ring-2 focus-within:ring-primary-500"><span class="truncate">{{ dayTitle(date, lang, today) }}</span><CalendarDaysIcon v-if="date === today" class="h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" /><input type="date" :value="date" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" :aria-label="t.pickDay" @click="$event.target.showPicker?.()" @change="isDay($event.target.value) && goDay($event.target.value)"></label>
        <button v-if="date !== today" type="button" class="h-11 shrink-0 px-2 text-sm font-semibold text-primary-600" @click="goDay(today)">{{ t.goToday }}</button>
        <button type="button" class="grid h-12 w-12 shrink-0 place-items-center text-gray-700" :aria-label="t.next" @click="goDay(shiftDay(date, 1))"><ChevronRightIcon class="h-6 w-6" /></button>
      </nav>

      <BoxPhotoQueueBar class="mt-3" :lang="lang" @choose="choosing = $event" />

      <p v-if="staleAt" role="status" class="mt-3 flex items-center justify-between gap-3 rounded-xl bg-gray-100 pl-4 text-sm text-gray-700">{{ t.offlineList(clock(staleAt, lang)) }}<button type="button" class="h-11 px-3 font-semibold text-primary-600" @click="load()">{{ t.retry }}</button></p>

      <!-- an order that is not in the day's list -->
      <div v-if="found.length" class="mt-3 space-y-3 lg:columns-2 lg:gap-3">
        <BoxPhotoCard class="break-inside-avoid" v-for="o in foundNow" :key="o.order_id" v-bind="card(o)" :date="o.date ? dayTitle(o.date, lang, today) : ''" @shoot="(n) => shoot(o, n)" @view="(n) => view(o, n)" @taken="(n, f) => shoot(o, n, f)" @broken="broken.add($event)" @block="(b) => block(o, b)" />
      </div>

      <template v-else>
        <div v-if="loading" class="mt-4 space-y-3" role="status">
          <span class="sr-only">{{ t.loading }}</span>
          <div v-for="i in 4" :key="i" class="h-[88px] rounded-2xl bg-gray-200/70" />
        </div>
        <div v-else-if="failed" class="mt-4 rounded-2xl border border-gray-200 bg-white p-8 text-center" role="alert">
          <p class="text-lg font-semibold text-gray-900">{{ t.failed }}</p>
          <p class="mt-1 text-[15px] text-gray-600">{{ failed }}</p>
          <button type="button" class="mt-4 h-12 rounded-2xl bg-gray-900 px-6 text-base font-bold text-white" @click="load()">{{ t.retry }}</button>
        </div>
        <template v-else>
          <!-- 3 de 6 cajas con fotos -->
          <div v-if="count.total" class="mt-4" role="status">
            <p class="flex items-center gap-2 text-lg font-extrabold leading-tight tabular-nums" :class="allSaved ? 'text-green-800' : 'text-gray-900'"><CheckCircleIcon v-if="allSaved" class="h-6 w-6 shrink-0 text-green-600" aria-hidden="true" />{{ allSaved ? t.allDone : progressText(count, lang) }}</p>
            <p v-if="count.onlyHere" class="mt-0.5 text-[15px] font-semibold text-gray-700">{{ t.onlyHere(count.onlyHere) }}</p>
            <p v-if="count.check" class="mt-0.5 flex items-center gap-1.5 text-[15px] font-bold text-amber-900"><ExclamationTriangleIcon class="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />{{ t.checkN(count.check) }}</p>
            <div class="mt-2 h-2 overflow-hidden rounded-full bg-gray-200" aria-hidden="true"><div class="h-full rounded-full bg-green-600 transition-[width] motion-reduce:transition-none" :style="{ width: `${(count.done / count.total) * 100}%` }" /></div>
          </div>
          <div v-else class="mt-4 rounded-2xl border border-gray-200 bg-white p-8 text-center">
            <p class="text-lg font-semibold text-gray-900">{{ t.empty }}</p>
            <p class="mx-auto mt-1 max-w-sm text-[15px] text-gray-600">{{ t.emptyHint }}</p>
          </div>

          <div class="mt-3 space-y-3 lg:columns-2 lg:gap-3">
            <BoxPhotoCard class="break-inside-avoid" v-for="o in ordersNow" :key="o.order_id" v-bind="card(o)" @shoot="(n) => shoot(o, n)" @view="(n) => view(o, n)" @taken="(n, f) => shoot(o, n, f)" @broken="broken.add($event)" @block="(b) => block(o, b)" />
          </div>

          <!-- the days before: closed, so today comes first -->
          <details v-if="date === today && pendingNow.length" class="group mt-6" :open="!orders.length || undefined">
            <summary class="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2 text-[15px] font-bold text-amber-900 [&::-webkit-details-marker]:hidden"><span class="flex items-center gap-2"><ExclamationTriangleIcon class="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />{{ t.pending(pendingCount) }}</span><ChevronDownIcon class="h-5 w-5 shrink-0 group-open:rotate-180" aria-hidden="true" /></summary>
            <div class="mt-3 space-y-3 lg:columns-2 lg:gap-3">
              <BoxPhotoCard class="break-inside-avoid" v-for="o in pendingNow" :key="o.order_id" v-bind="card(o)" :date="o.date ? dayTitle(o.date, lang, today) : ''" @shoot="(n) => shoot(o, n)" @view="(n) => view(o, n)" @taken="(n, f) => shoot(o, n, f)" @broken="broken.add($event)" @block="(b) => block(o, b)" />
            </div>
          </details>
        </template>
      </template>
    </div>

    <BoxPhotoCamera v-if="camera" :order="live(camera.order)" :number="camera.number" :files="camera.files" :lang="lang" :ns="ns" source="app" @update:number="camera = { ...camera, number: $event, files: null }" @close="camera = null" @no-camera="native = true" @removed="load(true)" />
    <BoxPhotoViewer v-if="viewer" :order="live(viewer.order)" :number="viewer.number" :lang="lang" :ns="ns" @close="viewer = null" @changed="fresh(viewer.order.order_id)" />
    <!-- a photo the API refused: which box is it, then? -->
    <BoxPhotoMoveSheet :open="!!choosing" :order="choosing ? orderOf(choosing) : null" :number="choosing?.box_number ?? null" :lang="lang" :ns="ns" @close="choosing = null" @move="rescue" />
  </section>
</template>

<script setup>
// FOTOS DE CAJAS (Alex 2026-12-29): the boxes that ship today, a row each. The whole row opens the camera, so from this page to the
// first photo is one tap. Photos are kept on the phone until the API has them (utils/boxPhotoQueue.ts).
import { CalendarDaysIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import { CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/vue/24/solid'
import BoxPhotoCamera from '~/components/admin/BoxPhotoCamera.vue'
import BoxPhotoCard from '~/components/admin/BoxPhotoCard.vue'
import BoxPhotoMoveSheet from '~/components/admin/BoxPhotoMoveSheet.vue'
import BoxPhotoQueueBar from '~/components/admin/BoxPhotoQueueBar.vue'
import BoxPhotoSearch from '~/components/admin/BoxPhotoSearch.vue'
import BoxPhotoViewer from '~/components/admin/BoxPhotoViewer.vue'
import { clock, countSent, dayTitle, errorText, isDay, missingFirst, neededRows, orderOfPhoto, progress, progressText, readDay, refreshed, sentTo, shiftDay, todayIn, withHolds } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'
import { visibleInterval } from '~/utils/sharedPoll'

const { $customFetch } = useNuxtApp()
const route = useRoute()
const toast = useToast()
const { language } = useLanguage()
const queue = useBoxPhotoQueue()

const isEmployee = computed(() => route.path.includes('/employee/'))
const ns = computed(() => (isEmployee.value ? '/employee' : '/admin'))
const lang = computed(() => (isEmployee.value ? 'en' : language.value)) // the warehouse's screens are in English
const t = computed(() => WORDS[lang.value])

// ---- the day's list ----
const today = ref(todayIn())
const date = computed(() => (isDay(route.query.d) ? route.query.d : today.value))
const goDay = (d) => navigateTo({ query: d === today.value ? {} : { d } }, { replace: true })
const orders = ref([])
const pending = ref([])
const found = ref([])
const searching = ref(false)
const loading = ref(true)
const failed = ref('')
const staleAt = ref(null)
const now = ref(Date.now())
const broken = new Set() // pictures whose address expired
const KEEP = 'boxly-box-photos-day' // the last list, for opening the page without signal

let run = 0, shownDay = ''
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
let loadedAt = Date.now()
const saved = () => { try { return JSON.parse(localStorage.getItem(KEEP) || 'null') } catch { return null } }
watch(date, () => load())

// ---- what the phone has and the API does not yet ----
const live = (o) => withHolds([...orders.value, ...pending.value, ...found.value].find((x) => x.order_id === o.order_id) || o, queue.holds.value)
const ordersNow = computed(() => orders.value.map((o) => withHolds(o, queue.holds.value)))
const foundNow = computed(() => found.value.map((o) => withHolds(o, queue.holds.value)))
// an order of an earlier day leaves this list when its boxes are done and nothing of it is still going up
const pendingNow = computed(() => pending.value.filter((o) => !orders.value.some((x) => x.order_id === o.order_id)).map((o) => withHolds(o, queue.holds.value)))
const pendingCount = computed(() => pendingNow.value.flatMap((o) => neededRows(o, queue.waiting.value)).filter((r) => !r.done).length)
const count = computed(() => progress(orders.value, queue.waiting.value))
const allSaved = computed(() => !count.value.missing && !count.value.onlyHere && !count.value.check)
const card = (o) => ({ order: o, waiting: queue.waiting.value, lang: lang.value, stuck: !!queue.summary.value?.stuck, native: native.value, now: now.value, blocking: blocking.value === o.order_id })
/** Read again, with this order's pictures as they are now: the same number of photos does not mean the same ones. */
const fresh = (order_id) => {
  for (const o of [...orders.value, ...pending.value, ...found.value]) if (o.order_id === order_id) for (const x of [o.unassigned_thumb, ...o.boxes.map((b) => b.thumb)]) if (x) broken.add(x)
  return load(true)
}
const off = [
  queue.onSent((photo, p) => {
    if (p.replaces) return fresh(p.order_id) // one for another: the count is the same, the picture is not
    const at = sentTo(photo, p)
    if (!at) return
    for (const l of [orders, pending, found]) l.value = countSent(l.value, at.order_id, at.box_number, photo.thumb_url || p.thumb)
    // the last one is up: what the API says now (its times, the customer's message)
    if (!camera.value && !queue.waiting.value.length) load(true)
  }),
  queue.onHold(() => load(true)),
]

// ---- actions ----
const camera = ref(null) // { order, number, files }
const viewer = ref(null) // { order, number }
const native = ref(false) // the camera cannot open inside the page: the rows open the phone's own
const choosing = ref(null)
const shoot = (order, number, files = null) => { camera.value = { order, number, files } }
const view = (order, number) => { viewer.value = { order, number } }
useBackCloses(() => !!(camera.value || viewer.value), () => { camera.value = null; viewer.value = null })
const orderOf = (p) => orderOfPhoto(p, [...orders.value, ...pending.value.filter((o) => !o.partial), ...found.value])
const rescue = async (to) => { const p = choosing.value; choosing.value = null; await queue.move(p.id, to) }

const blocking = ref(null)
const block = async (o, on, undo = true) => {
  blocking.value = o.order_id
  try {
    await $customFetch(`${ns.value}/orders/${o.order_id}/box-photos/settings`, { method: 'PATCH', body: { message_blocked: on } })
    for (const l of [orders, pending, found]) l.value = l.value.map((x) => (x.order_id === o.order_id ? { ...x, blocked: on } : x))
    toast.show({ message: `${on ? t.value.blockSaid : t.value.unblockSaid}: ${o.customer}`, type: 'success', duration: 5000, action: undo ? { label: t.value.undo, callback: () => block(o, !on, false) } : null })
  } catch (e) { toast.show({ message: errorText(e, lang.value), type: 'error' }) } finally { blocking.value = null }
}

let stop = () => {}
onMounted(() => {
  queue.start()
  load()
  // an open camera is left alone: the list is read again when it closes
  stop = visibleInterval(() => { now.value = Date.now(); today.value = todayIn(); if (!camera.value) load(true) }, 60_000)
})
// the signal is back: the list too. A photo to put in another box: with the boxes the order has now
watch(queue.online, (on) => { if (on && !camera.value) load(true) })
watch(choosing, (p) => { if (p) load(true) })
watch(camera, (c) => { if (!c) { now.value = Date.now(); load(true) } })
onBeforeUnmount(() => { run++; stop(); off.forEach((fn) => fn()) })
</script>
