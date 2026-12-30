<template>
  <!-- One box's photos, one at a time. Packing (`from` BoxPhotoFlow): take it off, or again. -->
  <Teleport to="body">
    <div ref="root" role="dialog" aria-modal="true" :aria-label="t.see" tabindex="-1" class="fixed inset-0 z-[110] bg-white text-gray-900 outline-none" style="padding-top: env(safe-area-inset-top); padding-bottom: max(0.5rem, env(safe-area-inset-bottom))" @keydown.esc="emit('close')" @keydown.left="strip?.go(-1)" @keydown.right="strip?.go(1)">
      <div class="mx-auto flex h-full w-full max-w-xl flex-col px-5">
        <header class="flex items-start justify-between gap-3 pb-3 pt-4">
          <div class="min-w-0">
            <h2 class="truncate text-[22px] font-extrabold leading-tight">{{ order.customer }}</h2>
            <p v-if="under" class="truncate text-base font-semibold text-gray-500">{{ under }}</p>
          </div>
          <button type="button" class="-mr-2 -mt-1.5 grid h-12 w-12 shrink-0 place-items-center rounded-full text-gray-500 hover:bg-gray-100" :aria-label="t.close" @click="emit('close')"><XMarkIcon class="h-7 w-7" /></button>
        </header>

        <p v-if="loading" class="grid min-h-0 flex-1 place-items-center text-gray-500" role="status">{{ t.loading }}</p>
        <div v-else-if="failed" class="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center" role="alert"><p class="text-lg font-semibold">{{ failed }}</p><button type="button" class="h-14 rounded-2xl bg-gray-100 px-8 text-lg font-bold" @click="load">{{ t.retry }}</button></div>
        <p v-else-if="!photos.length" class="grid min-h-0 flex-1 place-items-center text-lg font-semibold text-gray-500">{{ note ? '' : t.noPhotos }}</p>
        <BoxPhotoStrip v-else ref="strip" v-model:at="at" soft :photos="photos" :name="boxTitle(number, total, lang)" :lang="lang" :local="local" :renew="read" />

        <div class="flex h-9 items-center justify-center gap-2">
          <template v-if="photos.length > 1 && photos.length < 9"><i v-for="(p, i) in photos" :key="p.id" class="h-2 w-2 rounded-full" :class="i === at ? 'bg-primary-500' : 'bg-gray-300'" /></template>
          <span v-else-if="photos.length > 1" class="text-[15px] font-semibold tabular-nums text-gray-500">{{ at + 1 }} / {{ photos.length }}</span>
          <button v-if="photo && canRetake && !asks && !proof && !from" type="button" class="-my-1 grid h-11 w-11 place-items-center rounded-full text-gray-500 hover:bg-gray-100" :aria-label="t.takeMore" @click="emit('add', number)"><PlusIcon class="h-6 w-6" /></button>
        </div>

        <!-- what just happened, else when it was taken -->
        <p v-if="problem" role="alert" class="flex min-h-[44px] items-center justify-center text-center text-[17px] font-semibold text-red-700">{{ problem }}</p>
        <p v-else-if="removed" role="status" class="flex min-h-[44px] items-center justify-center text-[17px] font-semibold">{{ t.removed }}<button type="button" class="h-11 shrink-0 px-3 font-bold text-primary-600" @click="emit('undo')">{{ t.undo }}</button></p>
        <p v-else-if="note" role="status" class="flex min-h-[44px] items-center justify-center text-[17px] font-semibold">{{ noteText }}<button v-if="note.undo" type="button" :disabled="saving" class="h-11 shrink-0 px-3 font-bold text-primary-600" @click="note.undo()">{{ t.undo }}</button></p>
        <p v-else-if="photo" class="flex min-h-[44px] items-center justify-center text-base" :class="wrong ? 'font-semibold text-red-700' : 'text-gray-500'">{{ wrong || when }}</p>

        <footer v-if="photo" class="pt-2">
          <div v-if="asking" role="alert">
            <p class="text-center text-[17px] font-semibold">{{ t.sureDelete }}</p>
            <div class="mt-3 grid grid-cols-2 gap-3"><button type="button" class="h-[64px] rounded-[20px] bg-gray-100 text-lg font-bold" @click="asking = false">{{ t.keepShot }}</button><button type="button" class="h-[64px] rounded-[20px] bg-red-600 text-lg font-bold text-white" @click="remove">{{ t.del }}</button></div>
          </div>
          <!-- from the camera: off it goes. From all of them: again, or off -->
          <template v-else-if="from">
            <button v-if="from === 'grid' && canRetake" type="button" :disabled="saving" class="h-[68px] w-full rounded-[20px] bg-primary-500 text-[21px] font-bold text-white hover:bg-primary-600 disabled:opacity-50" @click="retaking = photo">{{ proof ? t.takeAnother : t.retake }}</button>
            <button v-if="!proof" type="button" :disabled="saving" class="w-full rounded-[20px] font-bold" :class="from === 'grid' ? 'mt-3 h-[58px] bg-slate-100 text-lg' : 'h-[68px] bg-slate-100 text-[21px]'" @click="emit('remove', photo)">{{ t.del }}</button>
          </template>
          <template v-else>
            <!-- a photo without a box: the one question -->
            <template v-if="asks">
              <h3 class="text-center text-[22px] font-extrabold">{{ t.whichBox }}</h3>
              <div class="mt-3 grid gap-3" :class="whole.boxes.length > 2 && 'grid-cols-2'"><button v-for="b in whole.boxes" :key="b.number" type="button" :disabled="saving" class="h-[64px] rounded-[20px] bg-primary-500 px-3 text-lg font-bold text-white hover:bg-primary-600 disabled:opacity-50" @click="assign(b)">{{ boxTitle(b.number, 0, lang) }}<span class="font-medium"> · {{ sizeOf(whole, b.number) }}</span></button></div>
            </template>
            <button v-else-if="canRetake" type="button" :disabled="saving" class="h-[68px] w-full rounded-[20px] bg-primary-500 text-[21px] font-bold text-white hover:bg-primary-600 disabled:opacity-50" @click="retaking = photo">{{ proof ? t.takeAnother : t.retake }}</button>
            <button v-if="!proof" type="button" :disabled="saving" class="mt-1 h-12 w-full text-base font-semibold text-gray-500" @click="photo.local ? (asking = true) : remove()">{{ t.del }}</button>
          </template>
        </footer>
      </div>
    </div>
  </Teleport>
  <BoxPhotoCamera v-if="retaking" :order="whole" :number="number" :replaces="retaking" :lang="lang" :source="source" @close="retaking = null; root?.focus()" @taken="retaken" />
</template>

<script setup>
import { PlusIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import BoxPhotoStrip from '~/components/BoxPhotoStrip.vue'
import BoxPhotoCamera from '~/components/admin/BoxPhotoCamera.vue'
import { boxTitle, boxTotal, errorText, openHolds, photoGroups, readDetail, sizeOf, whenText, withHolds, withSent } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  order: { type: Object, required: true }, // DayOrder
  number: { type: Number, default: null },
  start: { type: [Number, String], default: null }, // the photo that was tapped; else the newest
  detail: { type: Object, default: null }, // the order page already has them
  from: { type: String, default: null }, // camera | grid: BoxPhotoFlow, which takes photos off and gives them back
  show: { type: Function, default: () => true },
  removed: Boolean, // one was just taken off, and can come back
  problem: { type: String, default: '' },
  source: { type: String, default: 'app' },
  ns: { type: String, required: true },
  lang: { type: String, required: true },
})
const emit = defineEmits(['close', 'changed', 'add', 'assigned', 'remove', 'undo'])
const { $customFetch } = useNuxtApp()
const queue = useBoxPhotoQueue()
const t = computed(() => WORDS[props.lang])

const detail = shallowRef(props.detail)
const loading = ref(!props.detail)
// the order with ALL its boxes: the list of earlier days only brings the ones without photos
const whole = computed(() => (detail.value && !partial.value ? { ...props.order, boxes: readDetail(detail.value).boxes } : props.order))
const failed = ref('')
// no signal: what is on this phone can still be seen, moved and deleted, with the boxes the list knew
const partial = ref(false)
const total = computed(() => boxTotal(whole.value))
const group = computed(() => (detail.value ? photoGroups(detail.value, queue.waiting.value, props.order.order_id).find((g) => g.number === props.number) : null))
const photos = computed(() => (group.value?.photos || []).filter(props.show))
const at = ref(0)
const photo = computed(() => photos.value[at.value] || null)
watch(() => photos.value.length, (n) => { if (at.value >= n) at.value = Math.max(0, n - 1); asking.value = false; if (props.from) nextTick(() => strip.value?.go(0, 'instant')) })
/** A photo that has no box while the order has some: which one is all there is to say. */
const asks = computed(() => props.number == null && whole.value.boxes.length > 0)
const under = computed(() => [total.value > 1 && props.number != null ? boxTitle(props.number, total.value, props.lang) : '', props.order.twin ? props.order.order_number : ''].filter(Boolean).join(' · '))
watch(at, () => { asking.value = false; if (!saving.value && !(note.value?.on && queue.idOf(note.value.on) === queue.idOf(photo.value?.id))) note.value = null })
let looking = null // the photo on screen, until the next one is
watch(photo, (p) => { looking = p?.id ?? null }, { flush: 'post' })
/** The open mark this photo belongs to: named in it, or the box's own when it names none. */
const held = computed(() => {
  if (!detail.value || !photo.value) return null
  return openHolds(withHolds(readDetail(detail.value), queue.holds.value)).find((h) => h.photo_ids.includes(photo.value.id) || (!h.photo_ids.length && h.box_number === props.number)) || null
})
const when = computed(() => (asks.value && photo.value.was_box ? t.value.wasIn(photo.value.was_box) : whenText(photo.value, props.lang)))
/** Only when something is not as it should be. */
const wrong = computed(() => {
  const p = photo.value
  return p.state === 'refused' ? t.value.notSaved : held.value ? (proof.value ? t.value.proofStays : t.value.inReview) : p.local && queue.summary.value?.stuck ? t.value.stillHere : ''
})

const read = async () => { detail.value = await $customFetch(`${props.ns}/orders/${props.order.order_id}/box-photos`); partial.value = false }
const load = async () => {
  loading.value = true
  failed.value = ''
  try { await read(); showStart() } catch (e) {
    if (e?.response?.status == null && queue.waiting.value.some((p) => p.order_id === props.order.order_id)) {
      detail.value = { boxes: props.order.boxes.map((b) => ({ ...b, photos: [] })), unassigned: [], holds: props.order.holds }
      partial.value = true
      showStart()
    } else failed.value = errorText(e, props.lang)
  } finally { loading.value = false }
}
watch(queue.online, (on) => { if (on && (partial.value || failed.value)) load() })
const off = [queue.onSent((p, sent) => {
  const here = looking === sent.id
  detail.value = withSent(detail.value, p, props.order.order_id)
  if (here) show(p.id)
  if (note.value?.on === sent.id) say({ ...note.value, text: t.value.retakeKept[p.retake?.kept] || t.value.retaken })
  if (sent.replaces) read().catch(() => {})
}), queue.onHold(() => { read().catch(() => {}) })]
const root = ref(null)
const strip = ref(null)
const show = (id) => { const i = photos.value.findIndex((p) => p.id === id); if (i >= 0) { at.value = i; nextTick(() => strip.value?.go(0, 'instant')) } }
const showStart = () => { const i = photos.value.findIndex((p) => p.id === props.start); at.value = i >= 0 ? i : Math.max(0, photos.value.length - 1) }

// photos still on the phone: their own file, not the small picture
const local = reactive({})
watch(photos, async (list) => { for (const p of list) if (p.local && !local[p.id]) { const b = await queue.blob(p.id); if (b) local[p.id] = URL.createObjectURL(b) } }, { immediate: true })

// ---- what can be done with it ----
const saving = ref(false)
const error = ref('')
const note = ref(null) // { text, undo, on: the new photo it is about }
const NOTE_MS = 8000
let noteTimer = null
/** Said for a few seconds; as long as it takes while the new photo is still on this phone. */
const say = (n) => {
  clearTimeout(noteTimer)
  note.value = n
  if (n && !(n.on && queue.waiting.value.some((p) => p.id === n.on))) noteTimer = setTimeout(() => { note.value = null; if (!photos.value.length && !loading.value) emit('close') }, NOTE_MS)
}
const asking = ref(false)
const change = async (work, done) => {
  saving.value = true
  error.value = ''
  try {
    await work()
    say(done)
    emit('changed')
    await read().catch(() => {})
    nextTick(() => strip.value?.go(0, 'instant'))
  } catch (e) {
    error.value = errorText(e, props.lang)
    say({ text: error.value })
  } finally { saving.value = false }
}
const call = (id, method, path = '', body) => $customFetch(`${props.ns}/box-photos/${id}${path}`, { method, body })
const set = (id, body) => call(id, 'PATCH', '', body)

// ---- taken again: the old one stays until the API has the new one ----
const retaking = ref(null)
const canRetake = computed(() => !props.order.gone)
/** A review is, or was, about this photo: it is evidence, so the new one is only added. */
const proof = computed(() => !!detail.value && !!photo.value && withHolds(readDetail(detail.value), queue.holds.value).holds.some((h) => h.photo_ids.includes(photo.value.id)))
const noteText = computed(() => {
  const p = note.value.on && queue.waiting.value.find((x) => x.id === note.value.on)
  return !p || !(p.state === 'refused' || queue.summary.value?.stuck) ? note.value.text : p.state === 'refused' ? t.value.notSaved : t.value.stillHere
})
const retaken = (id) => {
  const old = retaking.value.id
  retaking.value = null
  say({ on: id, text: t.value.retaken, undo: () => undoRetake(id, old) })
  show(queue.idOf(id))
  root.value?.focus()
}
const undoRetake = async (id, old) => {
  await change(async () => {
    const n = queue.idOf(id)
    if (typeof n !== 'number') return queue.remove(id) // still here, or on its way: the queue undoes it
    const find = () => photos.value.find((p) => p.id === n)
    if (!find()) await read()
    const was = find()?.retake
    return was?.done ? call(was.of, 'POST', '/restore') : call(n, 'DELETE')
  }, { text: t.value.retakeUndone })
  show(queue.idOf(old))
}
const remove = () => {
  const p = photo.value
  asking.value = false
  if (p.local) return change(() => queue.remove(p.id), { text: t.value.deleted })
  return change(() => call(p.id, 'DELETE'), { text: t.value.deleted, undo: () => change(() => call(p.id, 'POST', '/restore'), { text: t.value.restored }) })
}
/** "¿De qué caja es?" answered: the next one, or back to the list, where it can still be undone. */
const assign = async (b) => {
  const p = photo.value, from = { order_id: props.order.order_id, order_number: props.order.order_number, customer: props.order.customer }, last = photos.value.length === 1
  await move({ ...from, box_number: b.number, box_label: b.label, total: total.value })
  if (last && !photos.value.length) { emit('assigned', { text: note.value.text, undo: () => (p.local ? queue.move(p.id, { ...from, box_number: null, box_label: null }) : set(p.id, { ...from, box_number: null })) }); emit('close') }
}
const move = (to) => {
  const p = photo.value, from = { order_id: props.order.order_id, box_number: props.number, box_label: group.value?.label || null }
  const where = [to.order_id !== from.order_id ? to.customer : '', boxTitle(to.box_number, to.total, props.lang)].filter(Boolean).join(', ')
  const put = (x) => (p.local ? queue.move(p.id, x) : call(p.id, 'PATCH', '', { order_id: x.order_id, box_number: x.box_number }))
  return change(() => put({ order_id: to.order_id, order_number: to.order_number, customer: to.customer, box_number: to.box_number, box_label: to.box_label }), {
    text: t.value.moved(where),
    undo: () => change(() => put({ ...from, order_number: props.order.order_number, customer: props.order.customer }), { text: t.value.moved(boxTitle(from.box_number, total.value, props.lang)) }),
  })
}

onMounted(() => { root.value?.focus(); if (props.detail) showStart(); else load() })
onBeforeUnmount(() => { clearTimeout(noteTimer); off.forEach((fn) => fn()); for (const u of Object.values(local)) URL.revokeObjectURL(u) })
</script>
