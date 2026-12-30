<template>
  <!-- The phone's own camera, nothing else: whose box, the picture, the last photo with how many there are, the shutter, "Done" -->
  <Teleport to="body">
    <div ref="root" role="dialog" aria-modal="true" :aria-label="replaces ? t.retake : t.take" tabindex="-1" class="fixed inset-0 z-[110] flex select-none flex-col bg-black text-white outline-none" style="padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)" @keydown.esc="leave('close')">
      <header class="flex items-start justify-between gap-3 px-6 pb-4 pt-6" aria-live="polite">
        <div class="min-w-0">
          <h2 class="truncate text-[23px] font-bold leading-tight tracking-tight">{{ order.customer }}</h2>
          <p v-if="under" class="truncate text-base font-medium leading-tight text-zinc-400">{{ under }}</p>
        </div>
        <button type="button" :disabled="leaving" class="-mr-3 -mt-2.5 grid h-12 w-12 shrink-0 place-items-center text-zinc-400" :aria-label="t.close" @click="leave('close')"><XMarkIcon class="h-7 w-7" /></button>
      </header>

      <!-- the whole frame is visible: what is on screen is what the photo has -->
      <div class="min-h-0 flex-1">
      <div class="relative max-h-full w-full overflow-hidden rounded-[22px]" :style="failed ? { height: '100%' } : { aspectRatio: ratio }">
        <video v-show="!failed" ref="video" class="absolute inset-0 h-full w-full object-contain" playsinline muted autoplay @resize="ratio = $event.target.videoWidth / $event.target.videoHeight || ratio" />
        <div v-if="flash" class="absolute inset-0 bg-white/80" />
        <button v-if="paused" type="button" class="absolute inset-0 grid place-items-center px-8 text-center text-lg font-semibold" @click="startCamera">{{ t.reopen }}</button>
        <div v-if="failed" class="absolute inset-0 flex flex-col items-center justify-center gap-2 px-8 text-center">
          <p class="text-xl font-bold">{{ t.noCamera }}</p>
          <p class="max-w-sm text-base text-zinc-400">{{ t.noCameraHint }}</p>
          <label class="mt-2 grid h-12 cursor-pointer place-items-center px-4 text-lg font-bold underline focus-within:ring-2 focus-within:ring-white">{{ t.fromGallery }}<input type="file" accept="image/*" :multiple="!one" class="sr-only" @change="fromFiles($event)"></label>
        </div>
        <!-- one line: what went wrong, else what to do now -->
        <p v-if="said" class="pointer-events-none absolute inset-x-4 bottom-5 text-center text-[19px] font-bold leading-tight"><span class="inline-block rounded-3xl px-5 py-2.5" :class="said.red ? 'bg-red-600' : 'bg-black/65'" :role="said.red ? 'alert' : 'status'">{{ said.text }}</span></p>
      </div>
      </div>

      <footer class="grid h-[172px] shrink-0 grid-cols-[1fr_92px_1fr] items-center px-[26px] pb-3.5">
        <button v-if="count" type="button" class="relative h-[58px] w-[58px] rounded-[14px] bg-zinc-800" :aria-label="`${t.see}, ${photosText(count, lang)}`" @click="leave('open')">
          <img v-if="last" :src="last" alt="" class="h-full w-full rounded-[14px] object-cover"><PhotoIcon v-else class="m-auto h-7 w-7 text-white/70" />
          <b class="absolute -right-2.5 -top-2.5 grid h-[27px] min-w-[27px] place-items-center rounded-full bg-white px-[7px] text-[15px] font-extrabold tabular-nums text-black">{{ count }}</b>
        </button>
        <span v-else />
        <label v-if="failed" class="mx-auto grid h-20 w-20 cursor-pointer place-items-center rounded-full bg-white text-black ring-4 ring-white ring-offset-4 ring-offset-black focus-within:ring-primary-500" :aria-label="t.phoneCamera">
          <CameraIcon class="h-9 w-9" aria-hidden="true" /><input type="file" accept="image/*" capture="environment" class="sr-only" :aria-label="t.phoneCamera" @change="fromFiles($event, true)">
        </label>
        <button v-else type="button" :disabled="!live || preparing >= most" class="mx-auto h-[72px] w-[72px] rounded-full bg-white ring-4 ring-white ring-offset-4 ring-offset-black transition-transform disabled:opacity-40 motion-reduce:transition-none" :class="flash && 'scale-90'" :aria-label="t.shutter" @click="shoot" />
        <button v-if="count" type="button" :disabled="leaving" class="-mr-2 h-[58px] justify-self-end px-2 text-xl font-bold disabled:opacity-50" @click="leave('done')">{{ t.done }}</button>
      </footer>
      <!-- iPhones have no vibration for web pages; a switch gives the same small tap (LabelCameraScanner) -->
      <label ref="haptic" class="sr-only" aria-hidden="true"><input type="checkbox" switch tabindex="-1"></label>
    </div>
  </Teleport>
</template>

<script setup>
// TAKING THE PHOTOS OF A BOX (Alex 2026-12-29). The camera inside the page, not the phone's own: one tap per photo with no "use this photo" in
// between, and whose box it is on screen the whole time. If it cannot open (permission, old phone), the same screen works with the phone's
// camera. Each photo goes to the queue at once (utils/boxPhotoQueue.ts). What comes before and after: BoxPhotoFlow.
import { CameraIcon, PhotoIcon } from '@heroicons/vue/24/solid'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { boxTitle, boxTotal, namesBox, photosText } from '~/utils/boxPhotos'
import { frameFromVideo, photoFromFile, photoFromFrame } from '~/utils/boxPhotoImage'
import { MAX_PREPARING, shotLine } from '~/utils/boxPhotoShots'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  order: { type: Object, required: true },
  number: { type: Number, default: null },
  kind: { type: String, default: 'table' }, // table | packed: one photo of the full box, and on
  hint: { type: String, default: '' }, // what to do now
  count: { type: Number, default: 0 }, // the photos this box has already
  last: { type: String, default: '' },
  lang: { type: String, required: true },
  source: { type: String, default: 'app' },
  files: { type: Object, default: null }, // already taken with the phone's camera, from the list
  replaces: { type: Object, default: null }, // "volver a tomar": one tap, and back
})
const emit = defineEmits(['close', 'done', 'open', 'shot', 'taken', 'no-camera'])
const queue = useBoxPhotoQueue()
const t = computed(() => WORDS[props.lang])
// its number when there are several; the order's number only when this customer has two of them
const under = computed(() => [namesBox(props.order) ? boxTitle(props.number, boxTotal(props.order), props.lang) : '', props.order.twin ? props.order.order_number : ''].filter(Boolean).join(' · '))

const mine = computed(() => queue.waiting.value.filter((p) => p.order_id === props.order.order_id && p.box_number === props.number))
const problem = ref('')
const said = computed(() => {
  if (problem.value) return { red: true, text: problem.value }
  const unsafe = mine.value.filter((p) => p.unsafe && p.state !== 'refused').length, refused = mine.value.filter((p) => p.state === 'refused').length, stuck = queue.summary.value?.stuck
  if (unsafe && stuck) return { red: true, text: t.value.shotUnsafe(unsafe) }
  if (refused) return { red: true, text: t.value.shotRefused(refused) }
  if (props.hint) return { text: props.hint }
  return stuck && mine.value.length ? { text: t.value.stillHere } : null
})
const flash = ref(false)
const preparing = ref(0) // taken, and not in the queue yet
const haptic = ref(null)
/** The box on screen at the tap: by the time the photo is ready another one may be. */
const target = () => {
  const b = props.order.boxes.find((x) => x.number === props.number)
  return { order_id: props.order.order_id, order_number: props.order.order_number, customer: props.order.customer, box_number: props.number, box_label: b?.label || null, box_ref: b?.ref || null, kind: props.replaces ? props.replaces.kind || null : props.kind }
}
const one = computed(() => !!props.replaces || props.kind === 'packed') // a single photo, and this screen is on its way out
let taken = false
const most = computed(() => (one.value ? 1 : MAX_PREPARING))
const getting = shotLine({
  onChange: (n) => { preparing.value = n },
  async keep({ kind, ...to }, ready) {
    const p = await queue.add(to, ready, props.source, props.replaces ? queue.idOf(props.replaces.id) : null, kind)
    if (one.value) taken = true
    emit('taken', p.id)
  },
})
/** `make`: the photo's bytes. */
const take = (make) => {
  emit('shot')
  return getting.add(target(), make).catch((e) => {
    const why = { video: t.value.video, not_photo: t.value.notPhoto, too_big: t.value.tooBig }[e.message]
    if (!why) console.error(e)
    problem.value = why || t.value.shotFailed
  })
}
const shoot = () => {
  if (!live.value || preparing.value >= most.value || taken) return
  problem.value = ''
  flash.value = true
  setTimeout(() => { flash.value = false }, 120)
  try { navigator.vibrate?.(40); haptic.value?.click() } catch {}
  const frame = frameFromVideo(video.value) // copied now; made into a photo when the ones before it are
  frame.catch(() => {})
  void take(async () => photoFromFrame(await frame))
}
const useFiles = (files, now) => {
  problem.value = ''
  for (const f of one.value ? files.slice(0, 1) : files) void take(() => photoFromFile(f, now))
}
const fromFiles = (e, now = false) => { const files = [...e.target.files]; e.target.value = ''; useFiles(files, now) }
/** Nothing half done is left behind: it goes on when the last photo is in the queue. */
const leaving = ref(false)
const leave = async (where) => {
  if (leaving.value) return
  leaving.value = true
  await getting.idle()
  leaving.value = false
  if (!taken) emit(where)
}

// ---- the camera ----
const root = ref(null)
const video = ref(null)
const live = ref(false)
const ratio = ref(3 / 4) // the picture's own shape: what is written over it stays on it
const failed = ref(false)
const paused = ref(false)
let stream = null, closed = false, wake = null, opening = false, opened = false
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
    live.value = opened = true
    try { wake = await navigator.wakeLock?.request('screen') } catch {}
  } catch (e) {
    console.error('[box photos]', e)
    stopCamera()
    if (closed) return
    // opened before and lost now: one tap brings it back. Never opened: the phone's own camera, from now on
    if (opened && e?.name !== 'NotAllowedError') paused.value = true
    else { failed.value = true; emit('no-camera') }
  } finally { opening = false }
}
const onVisible = () => { if (document.hidden) stopCamera(); else startCamera() }

onMounted(() => {
  queue.start()
  root.value?.focus()
  document.addEventListener('visibilitychange', onVisible)
  if (props.files) { failed.value = true; useFiles([...props.files], true) } else startCamera()
})
onBeforeUnmount(() => { closed = true; stopCamera(); document.removeEventListener('visibilitychange', onVisible) })
</script>
