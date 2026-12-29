<template>
  <!-- Full screen while shooting: which box on top, always; the shutter where the thumb is, always in the same place -->
  <Teleport to="body">
    <div ref="root" role="dialog" aria-modal="true" :aria-label="t.take" tabindex="-1" class="fixed inset-0 z-[110] flex select-none flex-col bg-black text-white outline-none" style="padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)" @keydown.esc="preview ? closePreview() : holding || emit('close')">
      <header class="flex items-start justify-between gap-3 px-4 pb-3 pt-3">
        <div class="min-w-0" aria-live="polite">
          <h2 class="truncate text-[28px] font-extrabold leading-tight">{{ many ? title : order.customer }}</h2>
          <p class="truncate text-[15px] text-white/80">{{ [many ? order.customer : title === t.box ? '' : title, row?.label || (many ? '' : order.order_number)].filter(Boolean).join(' · ') }}</p>
        </div>
        <p v-if="row?.hold" class="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-[13px] font-semibold"><FlagIcon class="h-5 w-5" aria-hidden="true" />{{ t.inReview }}</p>
        <button v-else type="button" class="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-left text-[13px] font-semibold leading-tight" @click="flag"><FlagIcon class="h-5 w-5 shrink-0" aria-hidden="true" /><span class="max-w-[5.5rem]">{{ t.hold }}</span></button>
      </header>

      <!-- the whole frame is visible: what is on screen is what the photo has -->
      <div class="relative min-h-0 flex-1 overflow-hidden">
        <video v-show="!failed" ref="video" class="absolute inset-0 h-full w-full object-contain" playsinline muted autoplay />
        <div v-if="flash" class="absolute inset-0 bg-white/80" />
        <p v-if="!live && !failed && !paused" class="absolute inset-0 grid place-items-center text-base text-white/80" role="status">{{ t.starting }}</p>
        <button v-if="paused" type="button" class="absolute inset-0 grid place-items-center px-8 text-center text-lg font-semibold" @click="startCamera">{{ t.reopen }}</button>
        <div v-if="failed" class="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <p class="text-xl font-bold">{{ t.noCamera }}</p>
          <p class="max-w-sm text-[15px] text-white/80">{{ t.noCameraHint }}</p>
        </div>
        <button v-if="torchable" type="button" class="absolute bottom-3 right-3 grid h-12 w-12 place-items-center rounded-full" :class="torchOn ? 'bg-yellow-300 text-black' : 'bg-black/50'" :aria-label="t.torch" :aria-pressed="torchOn" @click="toggleTorch"><BoltIcon class="h-6 w-6" /></button>
        <p v-if="problem" role="alert" class="absolute inset-x-4 top-2 rounded-xl bg-red-600 px-4 py-3 text-center text-[15px] font-semibold">{{ problem }}</p>
        <div v-else-if="flagging" role="status" class="absolute inset-x-3 top-2 flex items-center justify-between gap-2 rounded-xl bg-red-600 py-1 pl-4 pr-1 text-[15px] font-semibold"><span class="py-2">{{ t.holdShoot }}</span><button type="button" class="h-11 shrink-0 px-3 underline" @click="flagging = false">{{ t.holdCancel }}</button></div>
      </div>

      <footer class="px-4 pb-4">
        <!-- this box's photos of this moment. The space is always there, so nothing under it moves -->
        <div class="flex h-[76px] items-center gap-2 overflow-x-auto px-1" :aria-label="photosText(count, lang)">
          <p v-if="!mine.length" class="w-full text-center text-[15px] leading-snug text-white"><b class="block text-balance font-semibold">{{ t.openBags }}</b><span v-if="seen" class="block text-sm text-white/80">{{ t.customerSees }}</span></p>
          <button v-for="s in mine" :key="s.id" type="button" class="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg ring-2" :class="s.photo_id ? 'ring-green-400' : 'ring-white/50'" :aria-label="t.see" @click="openPreview(s)">
            <img v-if="s.thumb" :src="s.thumb" alt="" class="h-full w-full object-cover"><PhotoIcon v-else class="m-auto h-7 w-7 text-white/70" />
          </button>
        </div>
        <div class="mb-3 h-12">
          <button v-if="next && row?.done" type="button" class="h-12 w-full rounded-xl bg-white/15 text-base font-bold" @click="emit('update:number', next.number)">{{ t.nextBox(next.number) }}</button>
          <p v-else class="grid h-full place-items-center text-[15px] tabular-nums text-white/80" role="status">{{ count ? photosText(count, lang) + (seen && mine.length ? `. ${t.customerSees}` : '') : '' }}</p>
        </div>
        <div class="grid grid-cols-3 items-center">
          <label class="flex h-[84px] w-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl text-sm font-semibold focus-within:ring-2 focus-within:ring-white">
            <PhotoIcon class="h-8 w-8" aria-hidden="true" />{{ t.gallery }}
            <input type="file" accept="image/*" multiple class="sr-only" @change="fromFiles($event)">
          </label>
          <label v-if="failed" class="mx-auto grid h-[84px] w-[84px] cursor-pointer place-items-center rounded-full bg-primary-500 ring-4 ring-white focus-within:ring-yellow-300" :aria-label="t.phoneCamera">
            <CameraIcon class="h-10 w-10" aria-hidden="true" /><input ref="native" type="file" accept="image/*" capture="environment" class="sr-only" :aria-label="t.phoneCamera" @change="fromFiles($event, true)">
          </label>
          <button v-else type="button" :disabled="!live" class="mx-auto grid h-[84px] w-[84px] place-items-center rounded-full border-4 border-white disabled:opacity-40" :aria-label="t.shutter" @click="shoot"><span class="h-[66px] w-[66px] rounded-full bg-white transition-transform motion-reduce:transition-none" :class="busy && 'scale-90'" /></button>
          <button type="button" class="ml-auto h-[60px] min-w-[84px] rounded-2xl px-4 text-lg font-bold" :class="shots.length ? 'bg-green-600' : 'bg-white/15'" @click="emit('close')">{{ shots.length ? t.done : t.close }}</button>
        </div>
      </footer>

      <!-- one photo of this moment, to check it or take it off -->
      <div v-if="preview" class="absolute inset-0 z-10 flex flex-col bg-black" style="padding-top: env(safe-area-inset-top); padding-bottom: max(1rem, env(safe-area-inset-bottom))">
        <img :src="previewUrl || preview.thumb" alt="" class="min-h-0 flex-1 object-contain">
        <div class="grid grid-cols-2 gap-3 px-4 pt-4">
          <button type="button" class="h-14 rounded-2xl bg-white/15 text-base font-bold" @click="removeShot">{{ t.removeShot }}</button>
          <button type="button" class="h-14 rounded-2xl bg-white text-base font-bold text-gray-900" @click="closePreview">{{ t.keepShot }}</button>
        </div>
      </div>
      <BoxPhotoHoldSheet :open="holding" :order="order" :number="number" :photos="mineAsPhotos" :picked="picked" can-shoot :lang="lang" @close="holding = false" @shoot="(ids) => { picked = ids; holding = false; flagging = true }" @saved="holding = false; picked = []" />
      <!-- iPhones have no vibration for web pages; a switch gives the same small tap (LabelCameraScanner) -->
      <label ref="haptic" class="sr-only" aria-hidden="true"><input type="checkbox" switch tabindex="-1"></label>
    </div>
  </Teleport>
</template>

<script setup>
// TAKING THE PHOTOS OF A BOX (Alex 2026-12-29). The camera inside the page, not the phone's own: one tap per photo with no
// "use this photo" in between, and "Caja 2 de 3" on screen the whole time. If it cannot open (permission, old phone), the same
// screen works with the phone's camera. Each photo goes to the queue at once (utils/boxPhotoQueue.ts).
import { BoltIcon, CameraIcon, FlagIcon, PhotoIcon } from '@heroicons/vue/24/solid'
import BoxPhotoHoldSheet from '~/components/admin/BoxPhotoHoldSheet.vue'
import { boxRows, boxTitle, boxTotal, namesBox, errorText, nextBox, photosText } from '~/utils/boxPhotos'
import { photoFromFile, photoFromVideo } from '~/utils/boxPhotoImage'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  order: { type: Object, required: true },
  number: { type: Number, default: null },
  lang: { type: String, required: true },
  ns: { type: String, required: true },
  source: { type: String, default: 'app' },
  files: { type: Object, default: null }, // already taken with the phone's camera, from the list
})
const emit = defineEmits(['close', 'update:number', 'no-camera', 'removed'])
const { $customFetch } = useNuxtApp()
const queue = useBoxPhotoQueue()
const t = computed(() => ({ ...WORDS[props.lang], box: boxTitle(1, 1, props.lang) }))

const many = computed(() => namesBox(props.order))
const title = computed(() => boxTitle(props.number, boxTotal(props.order), props.lang))
const rows = computed(() => boxRows(props.order, queue.waiting.value))
const row = computed(() => rows.value.find((r) => r.number === props.number))
const count = computed(() => (row.value ? row.value.photos + row.value.waiting : 0))
const seen = computed(() => props.order.customer_visible && !row.value?.hold) // the customer sees what is taken now
const next = computed(() => nextBox(rows.value, props.number))

// ---- the photos of this moment ----
const shots = ref([]) // { id, number, thumb, photo_id, url }
const mine = computed(() => shots.value.filter((s) => s.number === props.number).reverse())
const off = queue.onSent((photo, p) => { const s = shots.value.find((x) => x.id === p.id); if (s) { s.photo_id = photo.id; s.url = photo.url; s.thumb ||= photo.thumb_url /* a HEIC this browser cannot open */ } })
// ---- "no se puede enviar": with a photo of this moment, or the next one ----
const flagging = ref(false) // the next photo is the proof
const holding = ref(false)
const picked = ref([])
const mineAsPhotos = computed(() => [...mine.value].reverse().map((s) => ({ id: s.photo_id || s.id, thumb_url: s.thumb })))
const flag = () => { if (mine.value.length) { picked.value = [mineAsPhotos.value.at(-1).id]; holding.value = true } else { picked.value = []; flagging.value = true } }
const problem = ref('')
const flash = ref(false)
const busy = ref(false)
const haptic = ref(null)
const keep = async (ready) => {
  const number = props.number
  const p = await queue.add({ order_id: props.order.order_id, order_number: props.order.order_number, customer: props.order.customer, box_number: number, box_label: row.value?.label }, ready, props.source)
  shots.value.push({ id: p.id, number, thumb: ready.thumb, photo_id: typeof queue.idOf(p.id) === 'number' ? queue.idOf(p.id) : null, url: null })
  if (flagging.value) { flagging.value = false; picked.value = [...picked.value.map(queue.idOf), queue.idOf(p.id)]; holding.value = true }
}
const shoot = async () => {
  if (busy.value || !live.value) return
  busy.value = true
  problem.value = ''
  flash.value = true
  setTimeout(() => { flash.value = false }, 120)
  try { navigator.vibrate?.(40); haptic.value?.click() } catch {}
  try { await keep(await photoFromVideo(video.value)) } catch (e) { console.error(e); problem.value = t.value.shotFailed } finally { busy.value = false }
}
const useFiles = async (files, now) => {
  problem.value = ''
  for (const f of files) {
    try { await keep(await photoFromFile(f, now)) } catch (e) { if (!['video', 'not_photo', 'too_big'].includes(e.message)) console.error(e); problem.value = { video: t.value.video, not_photo: t.value.notPhoto, too_big: t.value.tooBig }[e.message] || t.value.shotFailed }
  }
}
const fromFiles = async (e, now = false) => { const files = [...e.target.files]; e.target.value = ''; await useFiles(files, now) }

const preview = ref(null)
const previewUrl = ref('')
const openPreview = async (s) => {
  preview.value = s
  const blob = s.photo_id ? null : await queue.blob(s.id)
  if (preview.value === s) previewUrl.value = blob ? URL.createObjectURL(blob) : s.url || ''
}
const closePreview = () => { if (previewUrl.value.startsWith('blob:')) URL.revokeObjectURL(previewUrl.value); previewUrl.value = ''; preview.value = null }
const removeShot = async () => {
  const s = preview.value
  try {
    if (s.photo_id) { await $customFetch(`${props.ns}/box-photos/${s.photo_id}`, { method: 'DELETE' }); emit('removed', s.number) } else await queue.remove(s.id)
    shots.value = shots.value.filter((x) => x !== s)
  } catch (e) { problem.value = errorText(e, props.lang) }
  closePreview()
}

// ---- the camera ----
const root = ref(null)
const video = ref(null)
const native = ref(null)
const live = ref(false)
const failed = ref(false)
const paused = ref(false)
const torchable = ref(false)
const torchOn = ref(false)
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
    torchable.value = !!track.getCapabilities?.().torch
    torchOn.value = false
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
const toggleTorch = async () => { try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: !torchOn.value }] }); torchOn.value = !torchOn.value } catch {} }
const onVisible = () => { if (document.hidden) stopCamera(); else startCamera() }

onMounted(() => {
  queue.start()
  root.value?.focus()
  document.addEventListener('visibilitychange', onVisible)
  if (props.files) { failed.value = true; useFiles(props.files, true) } else startCamera()
})
onBeforeUnmount(() => { closed = true; off(); stopCamera(); closePreview(); document.removeEventListener('visibilitychange', onVisible) })
</script>
