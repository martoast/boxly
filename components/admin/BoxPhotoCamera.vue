<template>
  <!-- Full screen while shooting: whose box on top, always; the shutter where the thumb is, always in the same place; one green button for what comes next -->
  <Teleport to="body">
    <div ref="root" role="dialog" aria-modal="true" :aria-label="replaces ? t.retake : t.take" tabindex="-1" class="fixed inset-0 z-[110] flex select-none flex-col bg-black text-white outline-none" style="padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)" @keydown.esc="preview ? closePreview() : holding || finish()">
      <header class="flex items-start justify-between gap-3 px-5 pb-3 pt-4" aria-live="polite">
        <div class="min-w-0">
          <h2 class="line-clamp-2 text-[26px] font-extrabold leading-tight">{{ order.customer }}</h2>
          <p v-if="under" class="text-lg font-semibold leading-tight text-white/80">{{ under }}</p>
        </div>
        <button type="button" :disabled="finishing" class="-mr-2 -mt-1 grid h-12 w-12 shrink-0 place-items-center rounded-full text-white/80 hover:bg-white/15" :aria-label="t.close" @click="finish"><XMarkIcon class="h-7 w-7" /></button>
      </header>

      <!-- the whole frame is visible: what is on screen is what the photo has -->
      <div class="relative min-h-0 flex-1 overflow-hidden">
        <video v-show="!failed" ref="video" class="absolute inset-0 h-full w-full object-contain" playsinline muted autoplay />
        <div v-if="flash" class="absolute inset-0 bg-white/80" />
        <p v-if="!live && !failed && !paused" class="absolute inset-0 grid place-items-center text-base text-white/80" role="status">{{ t.starting }}</p>
        <button v-if="paused" type="button" class="absolute inset-0 grid place-items-center px-8 text-center text-lg font-semibold" @click="startCamera">{{ t.reopen }}</button>
        <div v-if="failed" class="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center">
          <p class="text-xl font-bold">{{ t.noCamera }}</p>
          <p v-if="!mine.length" class="max-w-sm text-base text-white/80">{{ t.noCameraHint }}</p>
        </div>
        <p v-if="problem" role="alert" class="absolute inset-x-4 top-2 rounded-xl bg-red-600 px-4 py-3 text-center text-base font-semibold">{{ problem }}</p>
      </div>

      <footer class="px-5 pb-3">
        <!-- one line at most: what went wrong, else the one thing to remember before the first photo. The space is always there, so nothing under it moves -->
        <div class="flex h-11 items-center justify-center text-center text-base font-semibold leading-tight">
          <p v-if="undo" role="status" class="flex items-center">{{ t.deleted }}<button type="button" class="h-11 px-3 font-bold text-yellow-300" @click="undoRemove">{{ t.undo }}</button></p>
          <p v-else-if="line" :role="line.red ? 'alert' : 'status'" :class="line.red ? 'rounded-lg bg-red-600 px-3 py-1' : 'text-amber-300'">{{ line.text }}</p>
          <p v-else-if="flagging" role="status">{{ t.holdShoot }}</p>
          <p v-else-if="!replaces && !count">{{ t.openBags }}</p>
        </div>
        <!-- this box's photos of this moment -->
        <div v-if="!replaces" class="flex h-[68px] items-center gap-2 overflow-x-auto px-1 [&>:first-child]:ml-auto [&>:last-child]:mr-auto" :aria-label="photosText(count, lang)">
          <button v-for="s in mine" :key="s.id" type="button" class="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl ring-[2.5px]" :class="LOOK[s.state].ring" :aria-label="`${t.see}, ${t[LOOK[s.state].say]}`" @click="openPreview(s)">
            <img v-if="s.thumb" :src="s.thumb" alt="" class="h-full w-full object-cover"><PhotoIcon v-else class="m-auto h-7 w-7 text-white/70" />
            <span v-if="LOOK[s.state].icon && (s.state !== 'waiting' || queue.summary.value?.stuck)" class="absolute bottom-0 right-0 grid h-6 w-6 place-items-center rounded-tl-lg" :class="LOOK[s.state].back"><component :is="LOOK[s.state].icon" class="h-4 w-4" aria-hidden="true" /></span>
          </button>
        </div>
        <div class="grid grid-cols-[1fr_84px_1fr] items-center gap-3 py-2">
          <label v-if="failed" class="flex h-[68px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl text-[15px] font-semibold focus-within:ring-2 focus-within:ring-white"><PhotoIcon class="h-7 w-7" aria-hidden="true" />{{ t.gallery }}<input type="file" accept="image/*" :multiple="!replaces" class="sr-only" @change="fromFiles($event)"></label>
          <span v-else />
          <label v-if="failed" class="grid h-[84px] w-[84px] cursor-pointer place-items-center rounded-full bg-primary-500 ring-4 ring-white focus-within:ring-yellow-300" :aria-label="t.phoneCamera">
            <CameraIcon class="h-10 w-10" aria-hidden="true" /><input ref="native" type="file" accept="image/*" capture="environment" class="sr-only" :aria-label="t.phoneCamera" @change="fromFiles($event, true)">
          </label>
          <button v-else type="button" :disabled="!live || preparing >= most" class="grid h-[84px] w-[84px] place-items-center rounded-full border-4 border-white disabled:opacity-40" :aria-label="t.shutter" @click="shoot"><span class="h-[66px] w-[66px] rounded-full bg-white transition-transform motion-reduce:transition-none" :class="flash && 'scale-90'" /></button>
          <button v-if="mine.length" type="button" :disabled="finishing" class="h-[68px] w-full rounded-[20px] bg-green-600 px-2 text-lg font-bold leading-tight disabled:opacity-50" @click="next ? goNext() : finish()">{{ next ? t.nextBox : t.done }}</button>
        </div>
        <div v-if="!replaces" class="flex h-11 items-center justify-center text-base font-semibold text-white/70">
          <p v-if="row?.hold" class="flex items-center gap-1.5 text-red-400"><FlagIcon class="h-5 w-5" aria-hidden="true" />{{ t.inReview }}</p>
          <button v-else type="button" class="h-11 px-4" @click="flagging ? (flagging = false) : flag()">{{ flagging ? t.holdCancel : t.hold }}</button>
        </div>
      </footer>

      <!-- one photo of this moment, as in the viewer: again, or off -->
      <div v-if="preview" class="absolute inset-0 z-10 flex flex-col bg-white px-5 text-gray-900" style="padding-top: env(safe-area-inset-top); padding-bottom: max(0.5rem, env(safe-area-inset-bottom))">
        <header class="flex items-start justify-between gap-3 pb-3 pt-4">
          <div class="min-w-0"><h2 class="truncate text-[22px] font-extrabold leading-tight">{{ order.customer }}</h2><p v-if="many" class="text-base font-semibold text-gray-500">{{ title }}</p></div>
          <button type="button" class="-mr-2 -mt-1.5 grid h-12 w-12 shrink-0 place-items-center rounded-full text-gray-500" :aria-label="t.close" @click="closePreview"><XMarkIcon class="h-7 w-7" /></button>
        </header>
        <div class="grid min-h-0 flex-1 place-items-center"><img :src="previewUrl || preview.thumb" alt="" class="max-h-full min-h-0 max-w-full rounded-3xl object-contain"></div>
        <button type="button" class="mt-4 h-[68px] rounded-[20px] bg-primary-500 text-[21px] font-bold text-white" @click="removeShot">{{ t.retake }}</button>
        <button type="button" class="mt-1 h-12 text-base font-semibold text-gray-500" @click="removeShot">{{ t.del }}</button>
      </div>
      <BoxPhotoHoldSheet :open="holding" quick :order="order" :number="number" :photos="mineAsPhotos" :picked="picked" :lang="lang" @close="holding = false" @saved="holding = false; picked = []" />
      <!-- iPhones have no vibration for web pages; a switch gives the same small tap (LabelCameraScanner) -->
      <label ref="haptic" class="sr-only" aria-hidden="true"><input type="checkbox" switch tabindex="-1"></label>
    </div>
  </Teleport>
</template>

<script setup>
// TAKING THE PHOTOS OF A BOX (Alex 2026-12-29). The camera inside the page, not the phone's own: one tap per photo with no
// "use this photo" in between, and "Caja 2 de 3" on screen the whole time. If it cannot open (permission, old phone), the same
// screen works with the phone's camera. Each photo goes to the queue at once (utils/boxPhotoQueue.ts).
import { ArrowUpTrayIcon, CameraIcon, ExclamationTriangleIcon, FlagIcon, PhotoIcon } from '@heroicons/vue/24/solid'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import BoxPhotoHoldSheet from '~/components/admin/BoxPhotoHoldSheet.vue'
import { boxRows, boxTitle, boxTotal, namesBox, errorText, nextBox, photosText, sizeOf } from '~/utils/boxPhotos'
import { frameFromVideo, photoFromFile, photoFromFrame } from '~/utils/boxPhotoImage'
import { MAX_PREPARING, shotLine, shotState } from '~/utils/boxPhotoShots'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  order: { type: Object, required: true },
  number: { type: Number, default: null },
  lang: { type: String, required: true },
  ns: { type: String, required: true },
  source: { type: String, default: 'app' },
  files: { type: Object, default: null }, // already taken with the phone's camera, from the list
  replaces: { type: Object, default: null }, // "volver a tomar": one tap, and back
})
const emit = defineEmits(['close', 'update:number', 'no-camera', 'removed', 'retaken'])
const { $customFetch } = useNuxtApp()
const queue = useBoxPhotoQueue()
const t = computed(() => WORDS[props.lang])

const many = computed(() => namesBox(props.order))
const title = computed(() => boxTitle(props.number, boxTotal(props.order), props.lang))
// which box it is: its number and size when there are several; the order's number only when this customer has two of them
const under = computed(() => [many.value ? title.value : '', many.value && !props.replaces ? sizeOf(props.order, props.number) : '', props.order.twin ? props.order.order_number : ''].filter(Boolean).join(' · '))
// one taken off a moment ago can still come back; it does not count meanwhile
const waiting = computed(() => queue.waiting.value.filter((p) => p.id !== undo.value?.id))
const rows = computed(() => boxRows(props.order, waiting.value))
const row = computed(() => rows.value.find((r) => r.number === props.number))
const count = computed(() => (row.value ? row.value.photos + row.value.waiting : 0))
const next = computed(() => nextBox(rows.value, props.number))

// ---- the photos of this moment ----
const shots = ref([]) // { id, number, thumb, photo_id, url }
const mine = computed(() => shots.value.filter((s) => s.number === props.number).map((s) => ({ ...s, state: shotState(s, waiting.value) })).reverse())
const LOOK = {
  saved: { ring: 'ring-green-400', icon: null, say: 'stateSaved' }, waiting: { ring: 'ring-white/50', back: 'bg-black/80', icon: ArrowUpTrayIcon, say: 'stateWaiting' },
  refused: { ring: 'ring-red-500', back: 'bg-red-600', icon: ExclamationTriangleIcon, say: 'stateRefused' }, unsafe: { ring: 'ring-red-500', back: 'bg-red-600', icon: ExclamationTriangleIcon, say: 'stateUnsafe' },
}
/** Only what is wrong, in one line. */
const line = computed(() => {
  if (props.replaces) return null
  const unsafe = waiting.value.filter((p) => p.unsafe && p.state !== 'refused').length, left = row.value?.waiting || 0, stuck = queue.summary.value?.stuck
  if (unsafe && stuck) return { red: true, text: t.value.shotUnsafe(unsafe) }
  if (row.value?.refused) return { red: true, text: t.value.shotRefused(row.value.refused) }
  return said.value || (left && stuck) ? { text: said.value || t.value.stillHere } : null
})
const off = queue.onSent((photo, p) => { if (photo.duplicate_of && shots.value.some((x) => x.id === p.id)) said.value = t.value.twice; const s = shots.value.find((x) => x.id === p.id) || (undo.value?.id === p.id && undo.value); if (s) { s.photo_id = photo.id; s.url = photo.url; s.thumb ||= photo.thumb_url /* a HEIC this browser cannot open */ } })
// ---- "no se puede enviar": with a photo of this moment, or the next one ----
const flagging = ref(false) // the next photo is the proof
const holding = ref(false)
const picked = ref([])
const mineAsPhotos = computed(() => [...mine.value].reverse().map((s) => ({ id: s.photo_id || s.id, thumb_url: s.thumb })))
const flag = () => { if (mine.value.length) { picked.value = [mineAsPhotos.value.at(-1).id]; holding.value = true } else { picked.value = []; flagging.value = true } }
const problem = ref('')
const flash = ref(false)
const said = ref('') // about the last one
const preparing = ref(0) // taken, and not in the queue yet
const haptic = ref(null)
/** The box on screen at the tap: by the time the photo is ready another one may be. */
const target = () => {
  const b = props.order.boxes.find((x) => x.number === props.number)
  return { order_id: props.order.order_id, order_number: props.order.order_number, customer: props.order.customer, box_number: props.number, box_label: b?.label || null, box_ref: b?.ref || null }
}
let taken = false // the retake is done: this screen is on its way out
const most = computed(() => (props.replaces ? 1 : MAX_PREPARING))
const getting = shotLine({
  onChange: (n) => { preparing.value = n },
  async keep(to, { ready, proof }) {
    if (props.replaces) { const p = await queue.add(to, ready, props.source, queue.idOf(props.replaces.id)); taken = true; return emit('retaken', p.id) } // nothing to confirm: it can be undone
    const p = await queue.add(to, ready, props.source)
    const id = queue.idOf(p.id)
    shots.value.push({ id: p.id, number: to.box_number, thumb: ready.thumb, photo_id: typeof id === 'number' ? id : null, url: null })
    if (proof) { picked.value = [...picked.value.map(queue.idOf), id]; holding.value = true }
  },
})
/** `make`: the photo's bytes. The first one after "no se puede enviar" is its proof. */
const take = (to, make, proof) => getting.add(to, async () => ({ ready: await make(), proof })).catch((e) => {
  if (proof) flagging.value = true
  const why = { video: t.value.video, not_photo: t.value.notPhoto, too_big: t.value.tooBig }[e.message]
  if (!why) console.error(e)
  problem.value = why || t.value.shotFailed
})
const proofNow = () => { const is = flagging.value; flagging.value = false; return is }
const shoot = () => {
  if (!live.value || preparing.value >= most.value || taken) return
  problem.value = said.value = ''
  flash.value = true
  setTimeout(() => { flash.value = false }, 120)
  try { navigator.vibrate?.(40); haptic.value?.click() } catch {}
  const frame = frameFromVideo(video.value) // copied now; made into a photo when the ones before it are
  frame.catch(() => {})
  void take(target(), async () => photoFromFrame(await frame), proofNow())
}
const useFiles = (files, now) => {
  problem.value = said.value = ''
  const to = target()
  for (const f of files) void take(to, () => photoFromFile(f, now), proofNow())
}
/** The one after, with every photo of this one already in the queue. */
const goNext = async () => { await getting.idle(); if (!holding.value && next.value) emit('update:number', next.value.number) }
/** Nothing half done is left behind: it closes when the last photo is in the queue. */
const finishing = ref(false)
const finish = async () => {
  if (finishing.value) return
  finishing.value = true
  await getting.idle()
  finishing.value = false
  if (!holding.value && !taken) emit('close') // that photo was the proof: why it cannot be shipped comes first
}
const fromFiles = (e, now = false) => { const files = [...e.target.files]; e.target.value = ''; useFiles(files, now) }

const preview = ref(null)
const previewUrl = ref('')
const openPreview = async (s) => {
  preview.value = s
  const blob = s.photo_id ? null : await queue.blob(s.id)
  if (preview.value === s) previewUrl.value = blob ? URL.createObjectURL(blob) : s.url || ''
}
const closePreview = () => { if (previewUrl.value.startsWith('blob:')) URL.revokeObjectURL(previewUrl.value); previewUrl.value = ''; preview.value = null }
// Taken off, and back with one tap. A photo the API has is deleted there at once (it can be restored); one still on this phone
// would be gone for good, so it is only deleted when the time to undo is over.
const UNDO_MS = 7000
const undo = ref(null) // the photo, with its place in `shots`
let undoTimer = null
const settleRemove = async () => {
  clearTimeout(undoTimer)
  const s = undo.value
  undo.value = null
  if (!s || s.gone) return
  const id = s.photo_id || queue.idOf(s.id)
  try { if (typeof id === 'number') { await $customFetch(`${props.ns}/box-photos/${id}`, { method: 'DELETE' }); emit('removed', s.number) } else await queue.remove(s.id) } catch (e) { problem.value = errorText(e, props.lang); shots.value.splice(s.place, 0, s) }
}
const removeShot = async () => {
  const id = preview.value.id
  closePreview()
  await settleRemove()
  const place = shots.value.findIndex((x) => x.id === id), s = shots.value[place]
  if (!s) return
  if (s.photo_id) {
    try { await $customFetch(`${props.ns}/box-photos/${s.photo_id}`, { method: 'DELETE' }); emit('removed', s.number) } catch (e) { problem.value = errorText(e, props.lang); return }
  }
  shots.value = shots.value.filter((x) => x.id !== id)
  problem.value = said.value = ''
  undo.value = { ...s, place, gone: !!s.photo_id }
  undoTimer = setTimeout(settleRemove, UNDO_MS)
}
const undoRemove = async () => {
  clearTimeout(undoTimer)
  const { place, gone, ...s } = undo.value
  if (gone) {
    try { await $customFetch(`${props.ns}/box-photos/${s.photo_id}/restore`, { method: 'POST' }); emit('removed', s.number) } catch (e) { problem.value = errorText(e, props.lang); undoTimer = setTimeout(settleRemove, UNDO_MS); return }
  }
  shots.value.splice(place, 0, s)
  undo.value = null
}

// ---- the camera ----
const root = ref(null)
const video = ref(null)
const native = ref(null)
const live = ref(false)
const failed = ref(false)
const paused = ref(false)
let stream = null, closed = false, wake = null, opening = false
const stopCamera = () => { live.value = false; stream?.getTracks().forEach((x) => x.stop()); stream = null; try { wake?.release() } catch {} wake = null }
const startCamera = async () => {
  if (opening || closed || failed.value) return
  opening = true
  paused.value = false
  stopCamera()
  try {
    // 4:3 like the phone's own camera; each phone gives the closest it has
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 4032 }, height: { ideal: 3024 } } })
    if (closed || document.hidden) return stopCamera()
    const track = stream.getVideoTracks()[0]
    // a call or another app can take the camera away
    track.addEventListener('ended', () => { if (stream?.getVideoTracks()[0] === track) { live.value = false; paused.value = true } })
    video.value.srcObject = stream
    await video.value.play()
    live.value = true
    try { wake = await navigator.wakeLock?.request('screen') } catch {}
  } catch (e) {
    console.error('[box photos]', e)
    stopCamera()
    if (closed) return
    // opened before and lost now: one tap brings it back. Never opened: the phone's own camera, from now on
    if (shots.value.length && e?.name !== 'NotAllowedError') paused.value = true
    else { failed.value = true; emit('no-camera') }
  } finally { opening = false }
}
const onVisible = () => { if (document.hidden) stopCamera(); else startCamera() }

onMounted(() => {
  queue.start()
  root.value?.focus()
  document.addEventListener('visibilitychange', onVisible)
  if (props.files) { failed.value = true; useFiles(props.files, true) } else startCamera()
})
onBeforeUnmount(() => { closed = true; void settleRemove(); off(); stopCamera(); closePreview(); document.removeEventListener('visibilitychange', onVisible) })
</script>
