<template>
  <!-- One box's photos, full screen: swipe, see when and who, move, share, delete with undo -->
  <Teleport to="body">
    <div ref="root" role="dialog" aria-modal="true" :aria-label="t.see" tabindex="-1" class="fixed inset-0 z-[110] flex flex-col bg-gray-950 text-white outline-none" style="padding-top: env(safe-area-inset-top); padding-bottom: max(0.75rem, env(safe-area-inset-bottom))" @keydown.esc="emit('close')" @keydown.left="strip?.go(-1)" @keydown.right="strip?.go(1)">
      <header class="flex items-center justify-between gap-3 py-2 pl-4 pr-2">
        <div class="min-w-0">
          <h2 class="truncate text-xl font-extrabold leading-tight">{{ total > 1 || number == null ? boxTitle(number, total, lang) : order.customer }}</h2>
          <p class="truncate text-sm text-white/80"><template v-if="photos.length > 1"><b class="tabular-nums text-white">{{ at + 1 }} {{ t.of }} {{ photos.length }}</b> · </template>{{ [total > 1 || number == null ? order.customer : '', order.order_number, group?.label].filter(Boolean).join(' · ') }}</p>
        </div>
        <button type="button" class="grid h-12 w-12 shrink-0 place-items-center rounded-full hover:bg-white/15" :aria-label="t.close" @click="emit('close')"><XMarkIcon class="h-7 w-7" /></button>
      </header>

      <p v-if="held" class="mx-4 mb-2 flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-[15px] font-semibold"><FlagIcon class="h-5 w-5 shrink-0" aria-hidden="true" /><span>{{ t.holdMark }}<span class="block font-normal">{{ [reasonText(held.reason, lang), held.note].filter(Boolean).join('. ') }}</span></span></p>

      <p v-if="partial" role="status" class="mx-4 mb-2 rounded-xl bg-white/15 px-4 py-2 text-[15px]">{{ t.othersLater }}</p>
      <p v-if="loading" class="grid min-h-0 flex-1 place-items-center text-white/80" role="status">{{ t.loading }}</p>
      <div v-else-if="failed" class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center" role="alert"><p class="text-lg font-semibold">{{ t.failed }}</p><p class="text-white/80">{{ failed }}</p><button type="button" class="h-12 rounded-xl bg-white px-6 font-bold text-gray-900" @click="load">{{ t.retry }}</button></div>
      <p v-else-if="!photos.length" class="grid min-h-0 flex-1 place-items-center text-lg font-semibold">{{ t.noneLeft }}</p>
      <BoxPhotoStrip v-else ref="strip" v-model:at="at" :photos="photos" :name="boxTitle(number, total, lang)" :lang="lang" :local="local" :renew="read" />

      <footer class="mx-auto w-full max-w-xl px-4 pt-3">
        <div v-if="note" class="mb-3 flex min-h-[48px] items-center justify-between gap-3 rounded-xl bg-white pl-4 pr-2 text-[15px] font-semibold text-gray-900" role="status"><span class="py-2">{{ noteText }}</span><button v-if="note.undo" type="button" :disabled="saving" class="h-11 shrink-0 px-3 font-bold text-primary-600" @click="note.undo()">{{ t.undo }}</button></div>
        <template v-if="photo">
          <p class="min-h-[24px] text-[15px] leading-snug"><b class="font-semibold">{{ photo.taken_at ? t.takenAt : t.savedAt }} {{ photoTime(photo, lang) || t.noTime }}</b>{{ photo.by ? ` ${t.by} ${photo.by}` : '' }}</p>
          <p v-if="photo.local" class="text-sm font-semibold text-amber-300">{{ photo.state === 'refused' ? t.notSaved : t.stillHere }}</p>
          <p v-if="photo.changing" class="text-sm font-semibold text-amber-300">{{ t.changing }}</p>
          <p v-if="past && photo.replaced" class="text-sm font-semibold text-amber-300">{{ t.changedBy(photo.replaced.by, clock(photo.replaced.at, lang)) }}</p>
          <p v-if="photo.needs_check" class="text-sm font-semibold text-amber-300">{{ t.checkBox(photo.was_box) }}</p>
          <p v-if="tags" class="flex items-center gap-1.5 text-sm font-semibold text-white/80"><EyeSlashIcon v-if="photo.hidden" class="h-4 w-4" aria-hidden="true" /><StarIcon v-else class="h-4 w-4 text-yellow-300" aria-hidden="true" />{{ tags }}</p>
          <p v-if="photo.note" class="break-words text-sm text-white/80">{{ photo.note }}</p>
          <div v-if="asking" class="mt-3" role="alert">
            <p class="text-[15px]">{{ t.sureDelete }}</p>
            <div class="mt-2 grid grid-cols-2 gap-2"><button type="button" class="h-14 rounded-2xl bg-red-600 text-base font-bold" @click="remove">{{ t.del }}</button><button type="button" class="h-14 rounded-2xl bg-white/15 text-base font-bold" @click="asking = false">{{ t.keepShot }}</button></div>
          </div>
          <button v-if="!asking && canRetake" type="button" :disabled="saving" class="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white text-base font-bold text-gray-900 hover:bg-gray-100 disabled:opacity-50" @click="retaking = photo"><CameraIcon class="h-6 w-6" aria-hidden="true" />{{ t.retake }}</button>
          <div v-if="!asking && !past" class="mt-2 grid auto-cols-fr grid-flow-col gap-2 text-[13px] font-semibold min-[380px]:text-sm">
            <button v-for="a in actions" :key="a.label" type="button" :disabled="saving" class="flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/10 px-1 text-center leading-tight hover:bg-white/20 disabled:opacity-50" @click="a.go"><component :is="a.icon" class="h-6 w-6" aria-hidden="true" />{{ a.label }}</button>
          </div>
        </template>
      </footer>
    </div>
  </Teleport>
  <BoxPhotoCamera v-if="retaking" :order="whole" :number="number" :replaces="retaking" :proof="proof" :lang="lang" :ns="ns" :source="source" @close="retaking = null; root?.focus()" @retaken="retaken" />
  <BoxPhotoMoveSheet :open="moving" :order="whole" :number="number" :lang="lang" :ns="ns" :saving="saving" :error="error" @close="moving = false" @move="move" />
  <MailboxSheet :open="more" :title="t.more" :close-label="t.close" @close="more = false">
    <button v-for="a in extra" :key="a.label" type="button" class="mt-2 flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-gray-200 px-4 py-2 text-left text-base font-semibold hover:bg-gray-50" :class="a.red ? 'text-red-700' : 'text-gray-900'" @click="more = false; a.go()"><component :is="a.icon" class="h-6 w-6 shrink-0" aria-hidden="true" />{{ a.label }}</button>
  </MailboxSheet>
  <BoxPhotoHoldSheet :open="holding" :order="whole" :number="number" :photos="photos" :picked="photo ? [photo.id] : []" :lang="lang" @close="holding = false" @saved="holding = false; note = { text: t.holdSaid }; emit('changed')" />
  <BoxPhotoShareSheet :open="sharing" :order="whole" :groups="group ? [group] : []" :lang="lang" @close="sharing = false" />
</template>

<script setup>
import { ArrowsRightLeftIcon, CameraIcon, EllipsisHorizontalIcon, EyeIcon, EyeSlashIcon, FlagIcon, ShareIcon, StarIcon, TrashIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import BoxPhotoStrip from '~/components/BoxPhotoStrip.vue'
import BoxPhotoCamera from '~/components/admin/BoxPhotoCamera.vue'
import BoxPhotoHoldSheet from '~/components/admin/BoxPhotoHoldSheet.vue'
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import BoxPhotoMoveSheet from '~/components/admin/BoxPhotoMoveSheet.vue'
import BoxPhotoShareSheet from '~/components/admin/BoxPhotoShareSheet.vue'
import { boxTitle, boxTotal, clock, errorText, openHolds, photoGroups, photoTime, readDetail, reasonText, replacedPhotos, withHolds, withSent } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  order: { type: Object, required: true }, // DayOrder
  number: { type: Number, default: null },
  start: { type: [Number, String], default: null }, // the photo that was tapped; else the newest
  detail: { type: Object, default: null }, // the order page already has them
  past: Boolean, // the ones that were taken again: only to look at
  source: { type: String, default: 'app' },
  ns: { type: String, required: true },
  lang: { type: String, required: true },
})
const emit = defineEmits(['close', 'changed'])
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
const group = computed(() => (props.past ? { number: props.number, label: null, photos: replacedPhotos(detail.value).filter((p) => p.box_number === props.number) } : detail.value ? photoGroups(detail.value, queue.waiting.value, props.order.order_id).find((g) => g.number === props.number) : null))
const photos = computed(() => group.value?.photos || [])
const at = ref(0)
const photo = computed(() => photos.value[at.value] || null)
watch(() => photos.value.length, (n) => { if (at.value >= n) at.value = Math.max(0, n - 1); asking.value = false })
watch(at, () => { asking.value = false; if (!saving.value && !(note.value?.on && queue.idOf(note.value.on) === queue.idOf(photo.value?.id))) note.value = null })
let looking = null // the photo on screen, until the next one is
watch(photo, (p) => { looking = p?.id ?? null }, { flush: 'post' })
/** The open mark this photo belongs to: named in it, or the box's own when it names none. */
const held = computed(() => {
  if (!detail.value || !photo.value) return null
  return openHolds(withHolds(readDetail(detail.value), queue.holds.value)).find((h) => h.photo_ids.includes(photo.value.id) || (!h.photo_ids.length && h.box_number === props.number)) || null
})
const tags = computed(() => (photo.value?.hidden ? t.value.hidden : photo.value?.main && photos.value.length > 1 ? t.value.main : ''))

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
  if (note.value?.on === sent.id) note.value.text = t.value.retakeKept[p.retake?.kept] || t.value.retaken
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
const moving = ref(false)
const sharing = ref(false)
const more = ref(false)
const holding = ref(false)
const asking = ref(false)
// a photo still on this phone can be moved, shared, reported or deleted; the rest needs the API to have it
const canHide = computed(() => !photo.value?.local && props.number != null && !photo.value?.needs_check)
const actions = computed(() => [
  { label: t.value.share, icon: ShareIcon, go: () => { sharing.value = true } },
  { label: t.value.move, icon: ArrowsRightLeftIcon, go: () => { error.value = ''; moving.value = true } },
  canHide.value && (photo.value.hidden ? { label: t.value.unhide, icon: EyeIcon, go: () => hide(false) } : { label: t.value.hide, icon: EyeSlashIcon, go: () => hide(true) }),
  { label: t.value.more, icon: EllipsisHorizontalIcon, go: () => { more.value = true } },
].filter(Boolean))
const extra = computed(() => [
  canHide.value && !photo.value.main && !photo.value.hidden && photos.value.length > 1 && { label: t.value.makeMain, icon: StarIcon, go: makeMain },
  !held.value && { label: t.value.hold, icon: FlagIcon, go: () => { holding.value = true } },
  { label: t.value.del, icon: TrashIcon, red: true, go: () => { if (photo.value.local) asking.value = true; else remove() } },
].filter(Boolean))
const change = async (work, done) => {
  saving.value = true
  error.value = ''
  try {
    await work()
    note.value = done
    moving.value = false
    emit('changed')
    await read().catch(() => {})
    nextTick(() => strip.value?.go(0, 'instant'))
  } catch (e) {
    error.value = errorText(e, props.lang)
    if (!moving.value) note.value = { text: error.value }
  } finally { saving.value = false }
}
const call = (id, method, path = '', body) => $customFetch(`${props.ns}/box-photos/${id}${path}`, { method, body })
const set = (id, body) => call(id, 'PATCH', '', body)
const hide = (hidden) => {
  const p = photo.value
  return change(() => set(p.id, { hidden }), { text: hidden ? t.value.hiddenSaid : t.value.shownSaid, undo: () => change(() => set(p.id, { hidden: !hidden }), { text: hidden ? t.value.shownSaid : t.value.hiddenSaid }) })
}

// ---- taken again: the old one stays until the API has the new one ----
const retaking = ref(null)
const canRetake = computed(() => !props.past && !props.order.gone && !photo.value.changing)
/** A review is, or was, about this photo: it is evidence, so the new one is only added. */
const proof = computed(() => !!detail.value && !!photo.value && withHolds(readDetail(detail.value), queue.holds.value).holds.some((h) => h.photo_ids.includes(photo.value.id)))
const noteText = computed(() => {
  const p = note.value.on && queue.waiting.value.find((x) => x.id === note.value.on)
  return !p ? note.value.text : p.state === 'refused' ? p.error : queue.summary.value?.stuck ? t.value.retakeWaits : t.value.retaking
})
const retaken = (id) => {
  const old = retaking.value.id
  retaking.value = null
  note.value = { on: id, text: t.value.retaken, undo: () => undoRetake(id, old) }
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
const makeMain = () => { const p = photo.value; return change(() => set(p.id, { main: true }), { text: t.value.mainSaid }) }
const remove = () => {
  const p = photo.value
  asking.value = false
  if (p.local) return change(() => queue.remove(p.id), { text: t.value.deleted })
  return change(() => call(p.id, 'DELETE'), { text: t.value.deleted, undo: () => change(() => call(p.id, 'POST', '/restore'), { text: t.value.restored }) })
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
onBeforeUnmount(() => { off.forEach((fn) => fn()); for (const u of Object.values(local)) URL.revokeObjectURL(u) })
</script>
