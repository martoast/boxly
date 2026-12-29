<template>
  <div class="fixed inset-0 z-[100] bg-black text-white flex flex-col select-none" style="padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom)" @pointerdown="resumeAudio()">
    <!-- top bar -->
    <div class="flex items-center justify-between px-4 py-3">
      <button type="button" class="p-2 -ml-2 rounded-full bg-white/10" :aria-label="t.close" @click="close">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
      <p class="text-sm font-semibold text-center">
        <span v-if="place" class="inline-block mb-0.5 px-2 py-0.5 rounded-full bg-white/15 text-xs">📍 {{ place }}</span>
        <span class="block">{{ capturedCount }} {{ t.scanned }}<span v-if="sending" class="text-white/60"> · {{ sending }} {{ t.sending }}</span></span>
      </p>
      <button v-if="torchSupported" type="button" class="p-2 -mr-2 rounded-full" :class="torchOn ? 'bg-yellow-400 text-black' : 'bg-white/10'" :aria-label="t.torch" @click="toggleTorch">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
      </button>
      <span v-else class="w-10" />
    </div>

    <!-- camera + guide frame -->
    <div ref="stage" class="relative flex-1 overflow-hidden">
      <video ref="video" class="absolute inset-0 w-full h-full object-cover" playsinline muted autoplay @click="focusAt" />
      <div v-if="ring" class="absolute w-20 h-20 -ml-10 -mt-10 rounded-xl border-2 border-yellow-300 pointer-events-none animate-ping" :style="{ left: `${ring.x}px`, top: `${ring.y}px` }" />
      <div class="absolute inset-4 rounded-3xl border-4 transition-colors duration-150 pointer-events-none" :class="frameClass" />
      <div v-if="flash" class="absolute inset-0 bg-green-400/40 pointer-events-none" />
      <div class="absolute top-4 inset-x-0 flex justify-center px-6 pointer-events-none">
        <span class="px-4 py-2 rounded-2xl text-sm font-semibold text-center backdrop-blur-sm" :class="pillClass">{{ statusText }}</span>
      </div>
      <button v-if="error" type="button" class="absolute inset-x-6 top-1/3 text-center text-base bg-black/70 rounded-2xl p-4" @click="resumeCamera">{{ error }}<span class="block mt-2 text-sm text-white/70">{{ t.retryCamera }}</span></button>
    </div>

    <!-- recent results + manual shutter -->
    <div class="px-4 pt-3 pb-4 space-y-3">
      <ul class="space-y-1 min-h-[4.5rem]">
        <li v-for="item in recent" :key="item.id" class="flex items-center gap-2 text-sm">
          <span v-if="item.ask?.length" class="text-amber-400 font-bold">?</span>
          <span v-else-if="item.status === 'done' && !item.result?.needs_check" class="text-green-400">✓</span>
          <span v-else-if="item.status === 'retake'" class="text-red-400">↻</span>
          <span v-else-if="item.status === 'duplicate'" class="text-sky-400">=</span>
          <span v-else-if="item.status === 'done' || item.status === 'failed'" class="text-amber-400">!</span>
          <span v-else class="inline-block w-3 h-3 rounded-full border-2 border-white/60 border-t-transparent animate-spin" />
          <span class="truncate">{{ item.status === 'retake' ? t.retakeShort : item.result?.name || item.name }}</span>
          <button v-if="item.ask?.length" type="button" class="ml-auto shrink-0 px-2.5 py-1 rounded-full bg-amber-400 text-black text-xs font-bold" @click="emit('ask', item.ask[0])">{{ t.whose }}</button>
          <span v-else class="ml-auto font-mono text-xs text-white/50 shrink-0">{{ item.result?.tracking || '' }}</span>
        </li>
      </ul>
      <div class="flex items-center justify-center gap-6">
        <button type="button" class="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center active:scale-95" :aria-label="t.shutter" @click="capture()">
          <span class="w-12 h-12 rounded-full bg-white" />
        </button>
      </div>
      <p class="text-center text-xs text-white/50">{{ t.hint }}</p>
    </div>

    <!-- iOS haptic: Safari has no vibrate(); toggling an iOS 18 switch input fires the system haptic -->
    <label ref="haptic" class="absolute w-px h-px overflow-hidden opacity-0 pointer-events-none" aria-hidden="true"><input type="checkbox" switch tabindex="-1"></label>
  </div>
</template>

<script setup>
import { trackingsFrom } from '~/utils/labelTracking'

/**
 * Label camera that takes the photo BY ITSELF (Alex, 2026-10-07: "it needs to fast check
 * and when it passes the check then it takes the image"). ~9 times a second it finds the
 * label by its printing (utils/labelQuad) and checks, in order:
 *   a LABEL in view (a barcode-shaped block, not just any printing) → close (the printing spans most of the screen — Alex wants it up
 *   close so the text is big) → sharp. That's all: the name has to be legible, nothing
 *   more (no stillness check — a hand-held phone shakes, and real blur fails "sharp").
 * Both passing for STEADY_FRAMES frames in a row = capture; the frame turns green.
 * No traced outline and no "back up / straighten": tracing label edges failed on white
 * bags and stickers (2026-10-08) and told Mau false things. After a capture it waits for
 * the next label (this one leaves the view, or the view changes a lot) before arming.
 *
 * The shutter button always works (a label the finder can't see, or OpenCV failed to load).
 * The AI still judges every photo; a bad one whose read came back incomplete is marked
 * 'retake' by the parent — shown as a red prompt with a double buzz, and the finder re-arms
 * at once so the same label can be shot again.
 */
const props = defineProps({
  items: { type: Array, default: () => [] }, // the parent's queue: shows the last few results coming back
  english: { type: Boolean, default: false },
  place: { type: String, default: '' }, // the warehouse these scans are saved to (admin), shown so it is never a surprise
  paused: { type: Boolean, default: false }, // a "whose box is this?" card is open over the camera: never shoot meanwhile
})
const emit = defineEmits(['capture', 'close', 'ask'])

const t = computed(() => (props.english
  ? {
      close: 'Close', scanned: 'scanned', sending: 'sending', torch: 'Flashlight', shutter: 'Take photo',
      loading: 'Starting scanner…', manual: 'Take the photo with the button',
      find: 'Point at the label',
      closer: 'Get closer — fill the screen with the label',
      focus: 'Focusing… tap the label if it stays blurry',
      hold: 'Got it…',
      captured: 'Got it ✓', next: 'Got it ✓ — next label', duplicate: 'Already scanned',
      retakeShort: 'Take it again', whose: 'Whose box?', ask: 'Whose box is this? Tap the yellow button below',
      retake: {
        tilted: 'Photo tilted — hold the phone flat over the label and take another',
        blurry: 'Blurry — tap the label to focus and take another',
        far: 'Too far — get closer to the label and take another',
        glare: 'Glare on the label — tilt it away from the light and take another',
        cut_off: 'Label cut off — fit the whole label in the frame and take another',
        no_label: 'No label seen — take another',
        other: 'Couldn’t read it — take another',
      },
      hint: 'Get close until the label fills the screen — it takes the photo by itself when the text is sharp. Or use the button.',
      noCamera: 'Camera not available. Allow camera access for this site and try again.',
      retryCamera: 'Tap to turn the camera back on',
    }
  : {
      close: 'Cerrar', scanned: 'escaneadas', sending: 'enviando', torch: 'Linterna', shutter: 'Tomar foto',
      loading: 'Preparando escáner…', manual: 'Toma la foto con el botón',
      find: 'Apunta a la etiqueta',
      closer: 'Acércate — que la etiqueta llene la pantalla',
      focus: 'Enfocando… toca la etiqueta si no se aclara',
      hold: '¡Ahí está!',
      captured: '¡Listo! ✓', next: 'Listo ✓ — siguiente etiqueta', duplicate: 'Ya escaneada',
      retakeShort: 'Toma otra foto', whose: '¿De quién?', ask: '¿De quién es esta caja? Toca el botón amarillo abajo',
      retake: {
        tilted: 'Foto inclinada — pon el teléfono de frente a la etiqueta y toma otra',
        blurry: 'Salió borrosa — toca la etiqueta para enfocar y toma otra',
        far: 'Muy lejos — acércate a la etiqueta y toma otra',
        glare: 'Reflejo en la etiqueta — gírala para quitar la luz y toma otra',
        cut_off: 'Etiqueta cortada — que salga completa en la foto y toma otra',
        no_label: 'No se ve la etiqueta — toma otra',
        other: 'No se pudo leer — toma otra',
      },
      hint: 'Acércate hasta que la etiqueta llene la pantalla — se toma sola cuando el texto se ve nítido. O usa el botón.',
      noCamera: 'No hay acceso a la cámara. Permite la cámara para este sitio e intenta de nuevo.',
      retryCamera: 'Toca aquí para volver a encender la cámara',
    }))

const video = ref(null)
const stage = ref(null)
const haptic = ref(null)
const retakeIssue = ref('')
const capturedCount = ref(0)
const { status, flash, ring, error, torchSupported, torchOn, show, buzz, feedback, retakeFeedback, rearm, capture, focusAt, resumeCamera, toggleTorch, stop, resumeAudio } = useLabelCamera({
  video, stage, haptic,
  paused: () => props.paused,
  noCamera: () => t.value.noCamera,
  onShot: (shot, captureMs) => {
    const codes = trackingsFrom(shot.barcodes)
    const main = codes.find((c) => c.carrier === 'ups') || codes[0]
    capturedCount.value++
    show('captured', 1200)
    feedback()
    emit('capture', { ...shot, captureMs, label: main ? `${main.carrier.toUpperCase()} ${main.tracking}` : '📷' })
  },
})

const recent = computed(() => props.items.slice(-4).reverse())
const sending = computed(() => props.items.filter((i) => i.status === 'waiting' || i.status === 'working').length)
const statusText = computed(() => (status.value === 'retake'
  ? t.value.retake[retakeIssue.value] || t.value.retake.other
  : t.value[status.value]))
const GOOD = ['hold', 'captured', 'next']
// yellow = still looking / not sure yet, green = good shot (Alex, 2026-10-08)
const frameClass = computed(() => (status.value === 'retake' ? 'border-red-500' : status.value === 'duplicate' ? 'border-sky-400' : GOOD.includes(status.value) ? 'border-green-400' : 'border-yellow-400'))
const pillClass = computed(() => (status.value === 'retake' ? 'bg-red-600' : status.value === 'ask' ? 'bg-amber-500 text-black' : status.value === 'duplicate' ? 'bg-sky-500' : GOOD.includes(status.value) ? 'bg-green-500' : 'bg-black/60'))

// The parent marks an item 'retake' / 'duplicate' once its read comes back: tell Mau right away.
const announced = new Set()
const askedAbout = new Set()
watch(() => props.items.map((i) => `${i.id}:${i.status}:${i.ask?.length || 0}`).join(), () => {
  for (const i of props.items) {
    // saved, but whose box it is needs a person: say so now, while it is still in hand
    if (i.ask?.length && !askedAbout.has(i.id)) {
      askedAbout.add(i.id)
      show('ask', 4000)
      buzz()
    }
    if ((i.status !== 'retake' && i.status !== 'duplicate') || announced.has(i.id)) continue
    announced.add(i.id)
    if (i.status === 'retake') {
      retakeIssue.value = i.issue || ''
      show('retake', 5000)
      retakeFeedback()
      rearm() // shoot the same label again
    } else {
      show('duplicate', 2500)
    }
  }
})

function close() {
  stop()
  emit('close')
}
</script>
