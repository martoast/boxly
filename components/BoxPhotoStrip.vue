<template>
  <!-- Photos one beside the other, full size: swipe on a phone, arrows on a computer. Shared by the staff viewer and the customer's -->
  <div class="relative min-h-0 flex-1">
    <div ref="strip" class="strip flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain" @scroll.passive="onScroll">
      <div v-for="(p, i) in photos" :key="p.id" class="grid h-full w-full shrink-0 snap-center place-items-center px-1 sm:px-16">
        <div v-if="blank.has(p.id) || !(local[p.id] || p.url || p.thumb_url)" class="px-8 text-center"><PhotoIcon class="mx-auto h-14 w-14 opacity-50" /><p class="mt-2 opacity-80">{{ words.noPreview }}</p><a v-if="(p.original_url || p.url) && !p.local" :href="p.original_url || p.url" target="_blank" rel="noopener" class="mt-2 inline-flex h-11 items-center font-semibold underline">{{ words.openFile }}</a></div>
        <!-- only the ones near the screen: each is a couple of megabytes -->
        <img v-else-if="Math.abs(i - at) < 2" :src="local[p.id] || p.url || p.thumb_url" :alt="`${name}, ${i + 1}`" class="max-w-full select-none object-contain" :class="soft && 'rounded-3xl'" :style="{ maxHeight: 'var(--h)' }" @error="noPicture(p)">
      </div>
    </div>
    <template v-if="photos.length > 1">
      <button v-if="at > 0" type="button" class="absolute left-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white hover:bg-black/70 sm:grid" :aria-label="words.prevPhoto" @click="go(-1)"><ChevronLeftIcon class="h-7 w-7" /></button>
      <button v-if="at < photos.length - 1" type="button" class="absolute right-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white hover:bg-black/70 sm:grid" :aria-label="words.nextPhoto" @click="go(1)"><ChevronRightIcon class="h-7 w-7" /></button>
    </template>
  </div>
</template>

<script setup>
import { ChevronLeftIcon, ChevronRightIcon, PhotoIcon } from '@heroicons/vue/24/outline'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  photos: { type: Array, required: true },
  at: { type: Number, required: true },
  name: { type: String, required: true },
  lang: { type: String, required: true },
  local: { type: Object, default: () => ({}) }, // photo id → its file on this phone
  soft: Boolean, // round corners, on the staff's white page
  renew: { type: Function, default: null }, // the addresses live a few minutes: asks for new ones
})
const emit = defineEmits(['update:at'])
const words = computed(() => WORDS[props.lang])
const strip = ref(null)
const onScroll = () => { const el = strip.value; if (el?.clientWidth) { const i = Math.round(el.scrollLeft / el.clientWidth); if (i !== props.at) emit('update:at', i) } }
const go = (d, behavior = 'smooth') => nextTick(() => { const el = strip.value; if (el) el.scrollTo({ left: Math.max(0, Math.min(props.photos.length - 1, props.at + d)) * el.clientWidth, behavior }) })

const blank = ref(new Set())
let renewed = false
const noPicture = async (p) => {
  // new addresses once, before saying it cannot be shown
  if (!renewed && !p.local && props.renew) { renewed = true; try { return await props.renew() } catch {} }
  blank.value = new Set(blank.value).add(p.id)
}
const measure = () => { strip.value?.style.setProperty('--h', `${strip.value.clientHeight}px`); go(0, 'instant') }
let watcher = null
onMounted(() => { watcher = new ResizeObserver(measure); watcher.observe(strip.value); measure() })
onBeforeUnmount(() => watcher?.disconnect())
defineExpose({ go })
</script>

<style scoped>
.strip { scrollbar-width: none; }
.strip::-webkit-scrollbar { display: none; }
</style>
