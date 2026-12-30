<template>
  <!-- One box, from the table to the closed box. One thing to do on each screen -->
  <BoxPhotoCamera v-if="step === 'table' || step === 'packed'" :key="step" :order="order" :number="number" :kind="step" :hint="gone || problem ? '' : step === 'packed' ? t.nowPacked : count ? '' : t.layOut" :count="step === 'table' ? count : 0" :last="last" :files="files && !used ? files : null" :lang="lang" :source="source"
    @shot="used = true; settle()" @taken="step === 'packed' && go('end')" @open="open = { id: shown.at(-1)?.id ?? null, from: 'camera' }" @done="go(row?.done && !again ? 'look' : 'review')" @close="emit('close')" @no-camera="emit('no-camera')" />

  <Teleport v-else to="body">
    <div ref="root" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1" class="fixed inset-0 z-[110] bg-white text-gray-900 outline-none" style="padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom)" @keydown.esc="emit('close')">
      <div class="mx-auto flex h-full w-full max-w-[480px] flex-col px-6 pb-[30px] pt-[22px]">
        <header class="flex h-9 shrink-0 items-center justify-between gap-3 text-[15px] font-semibold text-gray-500"><template v-if="step !== 'end'"><span class="truncate">{{ order.customer }}</span><span class="shrink-0">{{ under }}</span></template></header>

        <template v-if="step === 'end'">
          <div class="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
            <span class="mb-[30px] grid h-[132px] w-[132px] place-items-center rounded-full bg-green-100 text-green-700"><CheckIcon class="h-[70px] w-[70px] stroke-[3.4]" aria-hidden="true" /></span>
            <h2 class="text-[33px] font-extrabold leading-tight tracking-tight" :class="allDone && 'text-green-700'">{{ title }}</h2>
            <p role="status" class="mt-3 text-[19px]" :class="unsafe ? 'font-semibold text-red-700' : 'text-gray-500'">{{ unsafe ? t.shotUnsafe(unsafe) : saved }}</p>
          </div>
          <button type="button" class="h-[68px] shrink-0 rounded-[20px] bg-primary-500 px-4 text-[21px] font-bold text-white" @click="emit(next ? 'next' : 'close')"><span class="line-clamp-2 leading-tight">{{ next ? next.text : t.done }}</span></button>
          <!-- this order is finished: he may stop here -->
          <button v-if="next?.other" type="button" class="mt-1 h-12 shrink-0 text-base font-semibold text-gray-500" @click="emit('close')">{{ back || t.backToList }}</button>
        </template>

        <template v-else>
          <h2 class="shrink-0 pt-3.5 text-center text-[33px] font-extrabold leading-tight tracking-tight">{{ title }}</h2>
          <p v-if="under2" class="mt-2 shrink-0 text-center text-[19px] text-gray-500">{{ under2 }}</p>
          <div class="-mx-2 mb-3 mt-5 min-h-0 flex-1 overflow-y-auto px-2 pb-1">
            <p v-if="!loaded && !failed" class="py-8 text-center text-gray-500" role="status">{{ t.loading }}</p>
            <div v-else-if="failed" class="py-4 text-center" role="alert"><p class="font-semibold">{{ failed }}</p><button type="button" class="mt-2 h-12 px-6 text-lg font-bold text-primary-600" @click="read">{{ t.retry }}</button></div>
            <div class="grid grid-cols-3 gap-2">
              <div v-for="(p, i) in shown" :key="photoKey(p)" class="relative" style="aspect-ratio: 1">
                <button type="button" class="block h-full w-full overflow-hidden rounded-xl bg-gray-100" :class="p.state === 'refused' && 'ring-[3px] ring-red-600'" :aria-label="`${t.see} ${i + 1}`" @click="open = { id: p.id, from: 'grid' }"><img v-if="p.thumb_url || p.url" :src="p.thumb_url || p.url" alt="" class="h-full w-full object-cover"><PhotoIcon v-else class="m-auto h-8 w-8 text-gray-400" /></button>
                <!-- the circle is small, what can be touched is not -->
                <button v-if="!proof(p)" type="button" class="absolute -right-1 -top-1 grid h-11 w-11 place-items-center" :aria-label="`${t.removeIt} ${i + 1}`" @click="remove(p)"><span class="grid h-[26px] w-[26px] place-items-center rounded-full bg-black/60 text-white"><XMarkIcon class="h-4 w-4 stroke-[2.5]" aria-hidden="true" /></span></button>
              </div>
            </div>
          </div>
          <button type="button" class="h-[68px] shrink-0 rounded-[20px] bg-primary-500 text-[21px] font-bold text-white disabled:opacity-50" :disabled="saying" @click="step === 'look' ? emit('close') : yes()">{{ step === 'look' ? t.done : t.allOfIt }}</button>
          <button type="button" class="mt-3 h-[58px] shrink-0 rounded-[20px] bg-slate-100 text-lg font-semibold" @click="go('table')">{{ t.more1 }}</button>
        </template>
      </div>
    </div>
  </Teleport>

  <BoxPhotoViewer v-if="open" :order="order" :number="number" :start="open.id" :from="open.from" :show="seen" :detail="loaded ? detail : null" :lang="lang" :ns="ns" :source="source" @close="open = null" @changed="read(); emit('changed')" :removed="!!gone" :problem="problem" @remove="remove" @undo="undo" />

  <!-- above the buttons; an open photo says it in its own line -->
  <Teleport to="body">
    <p v-if="(gone || problem) && !open" class="pointer-events-none fixed inset-x-4 z-[115] text-center text-[17px] font-semibold text-white" style="bottom: calc(184px + env(safe-area-inset-bottom))"><span class="pointer-events-auto inline-flex min-h-[48px] items-center rounded-full px-5" :class="problem ? 'bg-red-600' : 'bg-gray-900'" :role="problem ? 'alert' : 'status'">{{ problem || t.removed }}<button v-if="!problem" type="button" class="-mr-3 ml-1 h-12 px-3 font-bold text-yellow-300" @click="undo">{{ t.undo }}</button></span></p>
  </Teleport>
</template>

<script setup>
// EVIDENCE OF EVERYTHING THAT WENT INSIDE (Alex 2026-12-29): everything on the table, photographed until it is all there; a person says so; one
// photo of the packed box; done. Left halfway, it goes on where it was. Any photo comes off with one tap, and back with another.
import { CheckIcon, PhotoIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import BoxPhotoCamera from '~/components/admin/BoxPhotoCamera.vue'
import BoxPhotoViewer from '~/components/admin/BoxPhotoViewer.vue'
import { boxRows, boxTitle, boxTotal, errorText, firstName, namesBox, photoGroups, photoKey, readDetail, withHolds, withSent } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  order: { type: Object, required: true }, // DayOrder, with what this phone still has to send
  number: { type: Number, default: null },
  add: Boolean, // straight to the camera
  files: { type: Object, default: null },
  next: { type: Object, default: null }, // { text, other }: the box after this one; other: of another order
  allDone: Boolean, // it was the last one of the day
  back: { type: String, default: '' }, // where closing leads, when it is not the list
  lang: { type: String, required: true },
  ns: { type: String, required: true },
  source: { type: String, default: 'app' },
})
const emit = defineEmits(['close', 'next', 'changed', 'no-camera'])
const { $customFetch } = useNuxtApp()
const queue = useBoxPhotoQueue()
const t = computed(() => WORDS[props.lang])
const row = computed(() => boxRows(props.order, queue.waiting.value).find((r) => r.number === props.number))

// ---- its photos: the API's and this phone's ----
const detail = shallowRef({ boxes: props.order.boxes.map((b) => ({ number: b.number, label: b.label, photos: [] })), unassigned: [], holds: [] })
const loaded = ref(false)
const failed = ref('')
const problem = ref('')
const off = ref(new Set()) // taken off here
const seen = (p) => !off.value.has(photoKey(p)) && (step.value !== 'table' || p.kind !== 'packed')
const all = computed(() => (photoGroups(detail.value, queue.waiting.value, props.order.order_id).find((g) => g.number === props.number)?.photos || []).filter((p) => !off.value.has(photoKey(p))))
const shown = computed(() => all.value.filter(seen))
const table = computed(() => all.value.filter((p) => p.kind !== 'packed'))
// no answer yet (or no signal): with the ones the list said the API has
const known = { photos: row.value?.photos || 0, table: Math.max(0, (row.value?.table || 0) - queue.waiting.value.filter((p) => p.order_id === props.order.order_id && (p.box_number === props.number || !props.order.boxes.length) && p.kind !== 'packed' && !p.replaces && p.state !== 'refused').length) }
const count = computed(() => table.value.length + (loaded.value ? 0 : known.table))
const last = computed(() => { const p = shown.value.at(-1); return p ? p.thumb_url || p.url || '' : props.order.boxes.find((b) => b.number === props.number)?.thumb || '' })
const sent = [] // saved while an answer was on its way: that answer does not have them
const read = async () => {
  const from = Date.now()
  try {
    let d = await $customFetch(`${props.ns}/orders/${props.order.order_id}/box-photos`, { timeout: 20_000 })
    for (const x of sent) if (x.at >= from) d = withSent(d, x.photo, props.order.order_id)
    detail.value = d
    loaded.value = true
    failed.value = ''
  } catch (e) { if (!loaded.value && known.photos) failed.value = errorText(e, props.lang); else loaded.value = true }
}
const listening = [queue.onSent((photo, p) => {
  if (p.order_id !== props.order.order_id) return
  sent.push({ at: Date.now(), photo })
  detail.value = withSent(detail.value, photo, props.order.order_id)
  if (p.replaces) read()
}), queue.onHold(() => read())]
watch(queue.online, (on) => { if (on && failed.value) read() })
const holds = computed(() => withHolds(readDetail(detail.value), queue.holds.value).holds)
/** It shows what cannot be shipped: it stays. */
const proof = (p) => p.on_hold || holds.value.some((h) => h.photo_ids.includes(p.id))

// ---- where he is ----
const REVIEW = 'boxly-box-photos-review', me = `${props.order.order_id}-${props.number}`
const kept = () => { try { return localStorage.getItem(REVIEW) === me } catch { return false } }
const start = () => {
  const r = row.value
  if (props.add || props.files || !r?.table) return 'table'
  return r.done ? 'look' : r.confirmed ? 'packed' : kept() ? 'review' : 'table'
}
const step = ref(start()) // table → review → packed → end; look: one that was done already
const again = ref(false) // everything was removed: what goes in now has to be looked at again
const used = ref(false)
const open = ref(null) // the photo on the full screen: { id, from }
const root = ref(null)
const go = (to) => {
  step.value = to
  try { if (to === 'review') localStorage.setItem(REVIEW, me); else if (kept()) localStorage.removeItem(REVIEW) } catch {}
  if (to !== 'table' && to !== 'packed') nextTick(() => root.value?.focus())
}
const saying = ref(false)
const yes = async () => {
  saying.value = true
  await settle()
  if (!count.value) { saying.value = false; return go('table') }
  const b = props.order.boxes.find((x) => x.number === props.number)
  await queue.addConfirm({ order_id: props.order.order_id, order_number: props.order.order_number, customer: props.order.customer, box_number: props.number, box_label: b?.label || null, box_ref: b?.ref || null })
  again.value = saying.value = false
  go(all.value.some((p) => p.kind === 'packed') ? 'end' : 'packed')
}

// ---- words ----
const under = computed(() => [namesBox(props.order) ? boxTitle(props.number, boxTotal(props.order), props.lang) : '', props.order.twin ? props.order.order_number : ''].filter(Boolean).join(' · '))
const title = computed(() => (step.value === 'review' ? t.value.isAll : step.value === 'end' && props.allDone ? t.value.allDone : t.value.boxDone(namesBox(props.order) ? props.number : null)))
const total = computed(() => all.value.length + (loaded.value ? 0 : known.photos))
const here = computed(() => all.value.filter((p) => p.local))
const unsafe = computed(() => (queue.summary.value?.stuck ? queue.waiting.value.filter((p) => p.unsafe && p.order_id === props.order.order_id).length : 0))
const saved = computed(() => (here.value.length && queue.summary.value?.stuck ? t.value.photosHere(total.value) : t.value.photosSaved(total.value)))
const packages = computed(() => props.order.packages ?? detail.value.packages)
const under2 = computed(() => (step.value === 'look' ? saved.value : packages.value && !namesBox(props.order) ? t.value.arrived(packages.value, firstName(props.order.customer)) : ''))

// ---- taken off, and back ----
// One the API has is deleted there at once (it can be restored). One still on this phone would be gone for good, so it only goes when the time
// to undo is over.
const UNDO_MS = 7000
const gone = ref(null) // { photo, step, again, server }
let timer = null, saidTimer = null
const say = (text) => { problem.value = text; clearTimeout(saidTimer); saidTimer = setTimeout(() => { problem.value = '' }, 5000) }
const hide = (p, on) => { const s = new Set(off.value); if (on) s.add(photoKey(p)); else s.delete(photoKey(p)); off.value = s }
const box = { order_id: props.order.order_id, box_number: props.number }
const erase = (id) => $customFetch(`${props.ns}/box-photos/${id}`, { method: 'DELETE' })
/** What was taken off stays off. */
const settle = async () => {
  clearTimeout(timer)
  const g = gone.value
  gone.value = null
  if (!g) return
  if (g.emptied) await queue.removeConfirm(box)
  if (g.server) return
  const id = queue.idOf(photoKey(g.photo)) // it may have arrived meanwhile
  try { if (typeof id === 'number') { await erase(id); emit('changed') } else await queue.remove(id) } catch (e) { hide(g.photo, false); say(errorText(e, props.lang)) }
}
const remove = async (p) => {
  void settle()
  problem.value = ''
  hide(p, true)
  const g = { photo: p, step: step.value, again: again.value, server: false, emptied: !count.value }
  gone.value = g
  if (!shown.value.length) open.value = null
  // nothing left of what goes in: from the start. The packed box taken off: that one is missing
  if (!count.value) { again.value = true; if (step.value !== 'packed') go('table') } else if (p.kind === 'packed' && step.value === 'look') { open.value = null; go('packed') }
  const id = p.local ? null : p.id
  if (id) {
    g.server = true
    g.work = erase(id)
    try { await g.work; emit('changed') } catch (e) {
      hide(p, false)
      if (gone.value === g) { gone.value = null; clearTimeout(timer); again.value = g.again; if (step.value !== g.step) go(g.step) }
      return say(errorText(e, props.lang))
    }
    if (gone.value !== g) return
  }
  clearTimeout(timer)
  timer = setTimeout(settle, UNDO_MS)
}
const undo = async () => {
  clearTimeout(timer)
  const g = gone.value
  gone.value = null
  try {
    if (g.server) { await g.work; await $customFetch(`${props.ns}/box-photos/${g.photo.id}/restore`, { method: 'POST' }) }
    hide(g.photo, false)
    again.value = g.again
    if (step.value !== g.step) go(g.step)
    if (g.server) { await read(); emit('changed') }
  } catch (e) { say(errorText(e, props.lang)) }
}

onMounted(() => { queue.start(); read(); if (step.value === 'review' || step.value === 'look') root.value?.focus() })
onBeforeUnmount(() => { clearTimeout(saidTimer); void settle(); listening.forEach((fn) => fn()) })
</script>
