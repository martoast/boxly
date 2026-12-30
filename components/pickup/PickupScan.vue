<template>
  <section class="s dark" @pointerdown="cam.resumeAudio()">
    <div ref="stage" class="cam">
      <video ref="video" playsinline muted autoplay @click="cam.focusAt" />
      <img v-if="asking && (photo || state.now.photo)" :src="photo || scanPhotoSrc(state.now.photo)" alt="">
    </div>
    <div v-if="cam.flash.value" class="flash" />
    <div v-if="!asking" class="frame" :class="look" />
    <div v-if="cam.ring.value" class="ring" :style="{ left: `${cam.ring.value.x}px`, top: `${cam.ring.value.y}px` }" />

    <div class="hud">
      <div class="n">{{ shown(state) }} <span>{{ t.of(state.target) }}</span></div>
      <div class="bar"><i :style="{ width: `${Math.min(100, (100 * shown(state)) / Math.max(1, state.target))}%` }" /></div>
      <button v-if="canBack" type="button" class="back" :aria-label="t.back" @click="emit('back')"><ChevronLeftIcon /></button>
      <!-- not at the bottom, where the buttons of the other screens are, and only once there is something to be done with -->
      <button v-if="!asking && shown(state)" type="button" class="done" :style="{ visibility: state.phase === 'aim' && left(state) ? 'visible' : 'hidden' }" @click="emit('done')">{{ t.done }}</button>
      <button v-if="cam.torchSupported.value && !asking" type="button" class="torch" :class="{ on: cam.torchOn.value }" :aria-label="t.torch" @click="cam.toggleTorch"><BoltIcon /></button>
    </div>

    <button v-if="cam.error.value && !asking" type="button" class="nocam" @click="cam.resumeCamera">{{ cam.error.value }}<b>{{ t.retry }}</b></button>

    <PickupWhose v-if="asking" :key="state.now.id" :item="state.now" :t="t" :index="index" :ask="ask" @pick="(e) => send({ type: 'pick', ...e })" @unknown="(e) => send({ type: 'unknown', ...e })" @other="(e) => send({ type: 'other', ...e })" @retake="send({ type: 'retake' })" />

    <div v-else class="foot" aria-live="polite">
      <template v-if="state.phase === 'wrap'"><p>{{ t.wait }}</p></template>
      <template v-else-if="note?.kind === 'thanks'"><p class="say">{{ noteText }}</p><p>{{ t.first }}</p></template>
      <template v-else-if="note">
        <!-- chosen by hand: a tap on the name asks again -->
        <button v-if="note.item" type="button" class="got chosen" :class="note.kind" @click="send({ type: 'reopen' })">{{ note.kind === 'again' ? '' : '✓ ' }}{{ noteText }}<small><template v-if="note.kind === 'again' && note.name">{{ note.name }} · </template>{{ t.change }}</small></button>
        <span v-else class="got" :class="[note.kind, { long: noteText.length > 18 }]">{{ note.kind === 'again' ? '' : '✓ ' }}{{ noteText }}</span>
        <p>{{ !shown(state) ? t.first : left(state) ? t.next : '\u00a0' }}</p>
      </template>
      <template v-else-if="busy && look !== 'amber'"><span class="busy"><i /><i /><i /></span></template>
      <template v-else-if="look === 'amber'">
        <p class="say">{{ state.far ? t.closer : t.still }}</p>
        <p>{{ t.cant }}</p>
        <button v-if="offerAnyway(state, now)" type="button" class="b" @click="anyway">{{ t.anyway }}</button>
      </template>
      <template v-else>
        <p>{{ cam.status.value === 'manual' ? t.noFinder : shown(state) ? t.next : t.first }}</p>
        <button v-if="byHand" type="button" :class="cam.status.value === 'manual' ? 'b' : 'l'" @click="anyway">{{ cam.status.value === 'manual' ? t.photo : t.anyway }}</button>
      </template>
    </div>

    <!-- iOS haptic: Safari has no vibrate(); toggling an iOS 18 switch input fires the system haptic -->
    <label ref="haptic" class="haptic" aria-hidden="true"><input type="checkbox" switch tabindex="-1"></label>
  </section>
</template>

<script setup>
import { BoltIcon, ChevronLeftIcon } from '@heroicons/vue/24/solid'
import PickupWhose from '~/components/pickup/PickupWhose.vue'
import { GOT_MS, canShoot, closer, done, left, offerAnyway, shown } from '~/utils/pickupScan'
import { scanPhotoSrc } from '~/utils/scanPhoto'

/** The full-screen camera of a pickup. It draws the state (utils/pickupScan) and tells it what the camera sees; it decides nothing. */
const props = defineProps({
  state: { type: Object, required: true },
  now: { type: Number, required: true },
  photo: { type: String, default: '' }, // the still photo behind the question
  t: { type: Object, required: true },
  index: { type: Array, default: null },
  ask: { type: Function, required: true },
  send: { type: Function, required: true },
  shot: { type: Function, required: true },
  want: { type: Function, required: true },
  another: { type: Function, required: true }, // are these barcodes of a label not scanned yet?
  stays: { type: Function, required: true }, // the package just done has no number: it must leave the view first
})
const emit = defineEmits(['done', 'back'])

const BLIND_MS = 8000 // a package without a label the finder can see: he can always take the photo himself
const video = ref(null)
const stage = ref(null)
const haptic = ref(null)
const cam = useLabelCamera({
  video, stage, haptic, retryFinder: true,
  paused: () => props.state.phase === 'ask', // the camera looks on while a label is read and saved: the next one is found by then
  mayShoot: () => canShoot(props.state),
  onLook: (v, blurred) => { if (v !== 'hold') props.send({ type: 'look', view: v === 'closer' && !blurred ? 'far' : v === 'closer' || v === 'focus' ? 'blur' : v === 'find' ? 'none' : 'good' }) },
  onShot: (s, ms, byTime) => props.shot(s, ms, byTime),
  another: (codes) => props.another(codes),
  stays: () => props.stays(),
  noCamera: () => props.t.noCamera,
})

/** "Take the photo anyway": the photo being taken or read right now is that one, else a new one is taken. */
const anyway = () => { props.want(); cam.capture() }

const asking = computed(() => props.state.phase === 'ask')
const busy = computed(() => ['reading', 'saving'].includes(props.state.phase))
/** Nothing scanned yet: he can still correct what he said at the counter. */
const canBack = computed(() => props.state.phase === 'aim' && !done(props.state))
const note = computed(() => (props.state.phase === 'aim' && props.state.note && props.now < props.state.note.until && !(props.state.note.item && closer(props.state, props.now)) ? props.state.note : null))
const noteText = computed(() => ({ got: note.value?.name || props.t.saved, saved: props.t.saved, again: props.t.again, thanks: props.t.thanks(props.state.target) }[note.value?.kind] || ''))
// green is for what was scanned, for a moment
const look = computed(() => (note.value && note.value.kind !== 'thanks' && props.now < note.value.at + GOT_MS ? (note.value.kind === 'again' ? 'blue' : 'green') : closer(props.state, props.now) ? 'amber' : busy.value ? 'wait' : ''))
const byHand = computed(() => cam.status.value === 'manual' || (props.state.phase === 'aim' && props.now - props.state.since > BLIND_MS))

/** ok: one short buzz and a high beep · ask: two · again: a low beep */
function signal(kind) {
  if (kind === 'ok') return cam.feedback()
  cam.buzz()
  if (kind === 'ask') setTimeout(cam.buzz, 180)
  else { try { cam.beep(330) } catch {} }
}
defineExpose({ signal, rearm: () => cam.rearm() })
</script>
