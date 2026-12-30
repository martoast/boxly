<template>
  <!-- The order page: this order's box photos, per box. Full screen, move, hide, delete and the main photo are in the viewer -->
  <section id="fotos" class="scroll-mt-56 overflow-hidden rounded-xl border bg-white shadow-sm" :class="held.length ? 'border-red-300' : 'border-gray-200'" :aria-label="t.panel">
    <h2 class="border-b border-gray-100 px-4 py-3 text-base font-semibold text-gray-900 sm:px-6 sm:text-lg">{{ order?.boxes.length > 1 ? t.panelMany : t.panel }}</h2>

    <p v-if="loading" class="px-4 py-8 text-center text-[15px] text-gray-600" role="status">{{ t.loading }}</p>
    <div v-else-if="failed" class="px-4 py-6 text-center" role="alert"><p class="text-[15px] font-medium text-gray-900">{{ failed }}</p><button type="button" class="mt-3 h-11 rounded-xl bg-gray-900 px-5 text-sm font-semibold text-white" @click="load">{{ t.retry }}</button></div>
    <template v-else>
      <div v-if="tell" class="flex min-h-[48px] items-center gap-2 border-b border-gray-100 py-0.5 pl-4 pr-2 text-sm sm:pl-6 sm:pr-4">
        <component :is="tell.kind === 'told' ? CheckCircleIcon : ['blocked', 'hold'].includes(tell.kind) ? BellSlashIcon : BellIcon" class="h-5 w-5 shrink-0" :class="tell.kind === 'told' ? 'text-green-600' : 'text-gray-500'" aria-hidden="true" />
        <p class="min-w-0 flex-1 py-1.5 leading-tight text-gray-800">{{ tell.text }}</p>
        <button v-if="tell.action" type="button" :disabled="saving" class="h-11 shrink-0 px-2 font-semibold text-primary-600" @click="block(tell.action === 'block')">{{ tell.action === 'block' ? t.block : t.unblock }}</button>
      </div>
      <BoxPhotoQueueBar class="mx-4 mt-3 empty:hidden sm:mx-6" :lang="lang" @choose="choosing = $event" />

      <ul class="divide-y divide-gray-100">
        <li v-for="g in groups" :key="g.number ?? 'x'" class="px-4 py-4 sm:px-6">
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h3 class="min-w-0 text-base font-bold text-gray-900">{{ boxTitle(g.number, order.boxes.length, lang) }}<span v-if="g.label" class="ml-2 text-[13px] font-normal text-gray-600">{{ g.label }}</span></h3>
            <BoxPhotoMark v-if="!g.photos.length || unfinished(g)" :text="g.photos.length ? t.unfinished : t.noPhotos" />
          </div>

          <p v-if="finishedBy(g)" class="text-[13px] text-gray-600">{{ finishedBy(g) }}</p>
          <p v-for="was in lostBoxes(g)" :key="was" class="mt-1 text-sm font-semibold text-amber-900">{{ t.checkBox(was) }}</p>
          <div v-for="h in marks(g)" :key="h.id" class="mt-2 rounded-xl px-3 py-2.5 text-sm" :class="h.resolved_at ? 'bg-gray-50 text-gray-700' : 'bg-red-50 text-red-900'">
            <p class="flex items-start gap-2 font-bold"><FlagIcon class="mt-0.5 h-4 w-4 shrink-0" :class="h.resolved_at ? 'text-gray-500' : 'text-red-600'" aria-hidden="true" />{{ h.resolved_at ? resolutionText(h.resolution, lang) : t.holdMark }}</p>
            <p class="mt-0.5 break-words">{{ [reasonText(h.reason, lang), h.resolved_at ? h.resolution_note : h.note].filter(Boolean).join('. ') }}</p>
            <p class="mt-0.5 text-[13px] opacity-80">{{ h.waiting ? t.goingHold : h.resolved_at ? t.holdBy(h.resolved_by, clock(h.resolved_at, lang)) : t.holdBy(h.by, h.created_at ? clock(h.created_at, lang) : '') }}</p>
            <button v-if="!h.resolved_at && !h.waiting" type="button" class="mt-2 h-11 w-full rounded-xl bg-gray-900 px-6 text-sm font-bold text-white hover:bg-gray-800 sm:w-auto" @click="error = ''; resolving = h">{{ t.decide }}</button>
          </div>

          <div class="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
            <button v-for="(p, i) in g.photos" :key="p.id" type="button" style="aspect-ratio: 1" class="relative overflow-hidden rounded-xl bg-gray-100 ring-1 ring-black/10" :aria-label="`${boxTitle(g.number, order.boxes.length, lang)}, ${i + 1}${p.hidden ? `. ${t.hidden}` : ''}`" @click="viewer = { number: g.number, start: p.id }">
              <img v-if="p.thumb_url || p.url" :src="p.thumb_url || p.url" alt="" loading="lazy" class="h-full w-full object-cover" :class="p.hidden && 'opacity-50'"><PhotoIcon v-else class="m-auto h-7 w-7 text-gray-400" />
              <span v-if="p.needs_check" class="absolute inset-x-0 bottom-0 bg-amber-300 px-1 py-0.5 text-[11px] font-bold leading-tight text-amber-950">{{ t.toCheck }}</span>
              <span v-else-if="p.on_hold" class="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-red-600 text-white"><FlagIcon class="h-4 w-4" aria-hidden="true" /></span>
              <span v-else-if="p.hidden" class="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/75 text-white"><EyeSlashIcon class="h-4 w-4" aria-hidden="true" /></span>
              <span v-else-if="p.main && g.photos.length > 1" class="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/75 text-yellow-300"><StarIcon class="h-4 w-4" aria-hidden="true" /></span>
              <span v-if="p.local" class="absolute left-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/75 text-white" :title="t.stillHere"><ArrowUpTrayIcon class="h-4 w-4" aria-hidden="true" /></span>
            </button>
            <button v-if="g.number != null || !order.boxes.length" type="button" :aria-label="g.photos.length ? t.takeMore : t.take" style="aspect-ratio: 1" class="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 px-1 text-center text-xs font-semibold leading-tight text-gray-700 min-[380px]:text-[13px] hover:bg-gray-50" @click="camera = { number: g.number, add: !!rowOf(g)?.done }"><CameraIcon class="h-7 w-7" aria-hidden="true" />{{ g.photos.length ? '' : t.take }}</button>
          </div>
          <button v-if="canHold(g)" type="button" class="-mb-2 mt-1 flex h-11 items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900" @click="holding = g"><FlagIcon class="h-5 w-5" aria-hidden="true" />{{ t.hold }}</button>
        </li>
      </ul>
      <!-- they are in the "⋯" of a photo; when none is left, here -->
      <button v-if="!total && previous" type="button" class="h-12 border-t border-gray-100 px-4 text-sm font-semibold text-gray-600 sm:px-6" @click="viewer = { number: null, past: true }">{{ t.previousPhotos(previous) }}</button>
    </template>

    <template v-if="order">
      <BoxPhotoFlow v-if="camera" :key="camera.number ?? 'x'" :order="order" :number="camera.number" :add="camera.add" :next="next" :lang="lang" :ns="ns" source="admin" @next="camera = { number: next.number }" @close="camera = null; read()" @changed="read()" />
      <BoxPhotoViewer v-if="viewer" :key="viewer.past" :order="order" :number="viewer.number" :start="viewer.start" :past="viewer.past" office source="admin" :detail="detail" :lang="lang" :ns="ns" @close="viewer = null" @changed="read()" @add="(n) => { viewer = null; camera = { number: n } }" @past="viewer = { number: viewer.number, past: true }" />
      <BoxPhotoMoveSheet :open="!!choosing" :order="choosing ? orderOfPhoto(choosing, [order]) : null" :number="choosing?.box_number ?? null" :lang="lang" :ns="ns" @close="choosing = null" @move="(to) => { const p = choosing; choosing = null; queue.move(p.id, to) }" />
    </template>
    <BoxPhotoHoldSheet v-if="order" :open="!!holding" :order="order" :number="holding?.number ?? null" :photos="holding?.photos || []" :lang="lang" @close="holding = null" @saved="holding = null; toast.show({ message: t.holdSaid, type: 'success' }); read()" />
    <BoxPhotoResolveSheet :hold="resolving" :lang="lang" :saving="saving" :error="error" @close="resolving = null" @save="resolve" />
  </section>
</template>

<script setup>
import { ArrowUpTrayIcon, BellIcon, BellSlashIcon, CameraIcon, CheckCircleIcon, EyeSlashIcon, FlagIcon, PhotoIcon } from '@heroicons/vue/24/outline'
import { StarIcon } from '@heroicons/vue/24/solid'
import BoxPhotoFlow from '~/components/admin/BoxPhotoFlow.vue'
import BoxPhotoHoldSheet from '~/components/admin/BoxPhotoHoldSheet.vue'
import BoxPhotoMark from '~/components/admin/BoxPhotoMark.vue'
import BoxPhotoMoveSheet from '~/components/admin/BoxPhotoMoveSheet.vue'
import BoxPhotoQueueBar from '~/components/admin/BoxPhotoQueueBar.vue'
import BoxPhotoResolveSheet from '~/components/admin/BoxPhotoResolveSheet.vue'
import BoxPhotoViewer from '~/components/admin/BoxPhotoViewer.vue'
import { boxRows, boxTitle, clock, errorText, nextBox, nextText, notice, openHolds, orderOfPhoto, photoGroups, readDetail, reasonText, replacedPhotos, resolutionText, withConfirms, withHolds, withSent } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'
import { visibleInterval } from '~/utils/sharedPoll'

const props = defineProps({ orderId: { type: Number, required: true }, orderNumber: { type: String, default: '' }, customer: { type: String, default: '' } })
const ns = '/admin'
const { $customFetch } = useNuxtApp()
const toast = useToast()
const { language: lang } = useLanguage()
const queue = useBoxPhotoQueue()
const t = computed(() => WORDS[lang.value])

const detail = shallowRef(null)
const loading = ref(true)
const failed = ref('')
const now = ref(Date.now())
const read = async () => { try { detail.value = await $customFetch(`${ns}/orders/${props.orderId}/box-photos`); now.value = Date.now() } catch (e) { if (!detail.value) throw e; console.error(e) } }
const load = async () => { failed.value = ''; loading.value = true; try { await read() } catch (e) { failed.value = errorText(e, lang.value) } finally { loading.value = false } }

const order = computed(() => {
  if (!detail.value) return null
  const o = readDetail(detail.value)
  return withConfirms(withHolds({ ...o, order_id: props.orderId, order_number: o.order_number || props.orderNumber, customer: o.customer || props.customer }, queue.holds.value), queue.confirms.value)
})
const groups = computed(() => (detail.value ? photoGroups(detail.value, queue.waiting.value, props.orderId) : []))
const previous = computed(() => replacedPhotos(detail.value).length)
const total = computed(() => groups.value.reduce((n, g) => n + g.photos.length, 0))
const held = computed(() => (order.value ? openHolds(order.value) : []))
const tell = computed(() => (order.value ? notice(order.value, queue.waiting.value, lang.value, now.value) : null))
/** A box's marks, the open one first; those of a box that no longer exists sit with the photos without a box, or on the first group. */
const marks = (g) => {
  const known = groups.value.map((x) => x.number)
  return order.value.holds.filter((h) => h.box_number === g.number || (!known.includes(h.box_number) && g === groups.value.at(-1))).sort((a, b) => Number(!!a.resolved_at) - Number(!!b.resolved_at))
}

const rows = computed(() => (order.value ? boxRows(order.value, queue.waiting.value) : []))
const rowOf = (g) => rows.value.find((r) => r.number === g.number && (g.number != null || !order.value.boxes.length))
const unfinished = (g) => { const r = rowOf(g); return !!r && !r.done }
/** Who said that everything is there, and when. */
const finishedBy = (g) => { const b = g.number == null ? detail.value.no_box : detail.value.boxes.find((x) => Number(x.number) === g.number); return b?.done ? t.value.doneBy(b.confirmed_by, clock(b.confirmed_at, lang.value)) : '' }
const next = computed(() => { const r = camera.value && nextBox(rows.value, camera.value.number); return r ? { number: r.number, text: nextText(order.value, r.number, lang.value) } : null })

/** Where the photos that lost their box were, each place once: the pictures are too small for it. */
const lostBoxes = (g) => [...new Set(g.photos.filter((p) => p.needs_check).map((p) => p.was_box))]

const camera = ref(null)
const viewer = ref(null)
const choosing = ref(null)
const resolving = ref(null)
const holding = ref(null) // the box that may not be shippable
const canHold = (g) => g.photos.length > 0 && (g.number != null || !order.value.boxes.length) && !order.value.gone && !order.value.cancelled && !marks(g).some((h) => !h.resolved_at)
useBackCloses(() => !!(camera.value || viewer.value), () => { camera.value = null; viewer.value = null; read() })

const saving = ref(false)
const error = ref('')
const save = async (work, done) => {
  saving.value = true
  error.value = ''
  try { const res = await work(); await read(); done(res) } catch (e) { error.value = errorText(e, lang.value); if (!resolving.value) toast.show({ message: error.value, type: 'error' }) } finally { saving.value = false }
}
const block = (on, undo = true) => save(() => $customFetch(`${ns}/orders/${props.orderId}/box-photos/settings`, { method: 'PATCH', body: { message_blocked: on } }), () => toast.show({ message: on ? t.value.blockSaid : t.value.unblockSaid, type: 'success', duration: 5000, action: undo ? { label: t.value.undo, callback: () => block(!on, false) } : null }))
const resolve = (body) => save(() => $customFetch(`${ns}/box-photos/holds/${resolving.value.id}`, { method: 'PATCH', body }), (res) => { resolving.value = null; toast.show({ message: res?.others_visible ? t.value.resolvedOthers(res.others_visible) : t.value.resolved, type: 'success', duration: res?.others_visible ? 9000 : 4000 }) })

watch(choosing, (p) => { if (p) read() })
const off = [queue.onSent((photo) => { detail.value = withSent(detail.value, photo, props.orderId); if (!camera.value) read() }), queue.onHold((h) => { if (h.order_id === props.orderId) read() }), queue.onConfirm((c) => { if (c.order_id === props.orderId) read() })]
let stop = () => {}
onMounted(() => {
  queue.resume()
  // the review mail's link comes for the photos
  load().then(() => { if (useRoute().hash === '#fotos') nextTick(() => document.getElementById('fotos')?.scrollIntoView()) })
  stop = visibleInterval(() => { now.value = Date.now(); if (!camera.value && !viewer.value) read() }, 60_000)
})
onBeforeUnmount(() => { stop(); off.forEach((fn) => fn()) })
</script>
