<template>
  <!-- A box's photos, full screen: swipe, or the arrows. Only to look at; the customer's page and the staff's use the same one -->
  <Teleport to="body">
    <div v-if="at != null && photos.length" ref="root" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1" class="fixed inset-0 z-[110] flex flex-col bg-gray-950 text-white outline-none" style="padding-top: env(safe-area-inset-top); padding-bottom: max(0.75rem, env(safe-area-inset-bottom))" @keydown.esc="close" @keydown.left="strip?.go(-1)" @keydown.right="strip?.go(1)">
      <header class="flex items-center justify-between gap-3 py-2 pl-4 pr-2">
        <p class="min-w-0 truncate text-lg font-bold">{{ title }}<span v-if="photos.length > 1" class="ml-2 text-[15px] font-medium tabular-nums text-white/80">{{ at + 1 }} {{ words.of }} {{ photos.length }}</span></p>
        <button type="button" class="grid h-12 w-12 shrink-0 place-items-center rounded-full hover:bg-white/15" :aria-label="words.close" @click="close"><XMarkIcon class="h-7 w-7" /></button>
      </header>
      <BoxPhotoStrip ref="strip" v-model:at="at" :photos="photos" :name="title" :lang="lang" :renew="renew" />
      <p class="min-h-[28px] px-4 pt-3 text-center text-[15px] text-white/80">{{ when }}</p>
    </div>
  </Teleport>
</template>

<script setup>
import { XMarkIcon } from '@heroicons/vue/24/outline'
import BoxPhotoStrip from '~/components/BoxPhotoStrip.vue'
import { photoTime } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({ photos: { type: Array, default: () => [] }, title: { type: String, default: '' }, lang: { type: String, required: true }, renew: { type: Function, default: null } })
const at = defineModel('at', { type: Number, default: null }) // the photo on screen; null: closed
const words = computed(() => WORDS[props.lang])
const root = ref(null)
const strip = ref(null)
const close = () => { at.value = null }
const when = computed(() => { const p = props.photos[at.value]; const time = p && photoTime(p, props.lang); return time ? `${p.taken_at ? words.value.takenAt : words.value.savedAt} ${time}` : '' })
watch(() => at.value != null, (on) => { if (on) nextTick(() => root.value?.focus()) })
watch(() => props.photos.length, (n) => { if (at.value != null && at.value >= n) at.value = n ? n - 1 : null })
useBackCloses(() => at.value != null, close)
</script>
