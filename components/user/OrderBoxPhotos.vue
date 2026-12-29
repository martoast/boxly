<template>
  <!-- The customer: what we put in each box, before closing it. Nothing at all while there are no photos for them -->
  <section v-if="groups.length" id="fotos" class="scroll-mt-20 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm" :aria-label="title">
    <header class="px-5 pb-1 pt-5">
      <h2 class="text-lg font-bold text-gray-900">{{ title }}</h2>
      <p class="mt-0.5 text-[15px] text-gray-600">{{ es ? `Tomamos estas fotos antes de cerrar ${total > 1 ? 'tus cajas' : 'tu caja'}.` : `We took these photos before closing your ${total > 1 ? 'boxes' : 'box'}.` }}</p>
    </header>
    <div v-for="g in groups" :key="g.number" class="px-5 pb-5 pt-3">
      <h3 v-if="total > 1" class="mb-2 text-[15px] font-semibold text-gray-900">{{ boxTitle(g.number, total, lang) }}</h3>
      <div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
        <button v-for="(p, i) in g.photos" :key="p.id" type="button" style="aspect-ratio: 1" class="overflow-hidden rounded-xl bg-gray-100 ring-1 ring-black/5" :aria-label="`${boxTitle(g.number, total, lang)}, ${i + 1}`" @click="open(g, i)">
          <img :src="p.thumb_url || p.url" alt="" loading="lazy" class="h-full w-full object-cover" @error="renewOnce">
        </button>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="shown" ref="root" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1" class="fixed inset-0 z-[110] flex flex-col bg-gray-950 text-white outline-none" style="padding-top: env(safe-area-inset-top); padding-bottom: max(0.75rem, env(safe-area-inset-bottom))" @keydown.esc="shown = null" @keydown.left="strip?.go(-1)" @keydown.right="strip?.go(1)">
        <header class="flex items-center justify-between gap-3 py-2 pl-4 pr-2">
          <p class="min-w-0 truncate text-lg font-bold">{{ boxTitle(shown.number, total, lang) }}<span v-if="shown.photos.length > 1" class="ml-2 text-[15px] font-medium tabular-nums text-white/80">{{ at + 1 }} {{ es ? 'de' : 'of' }} {{ shown.photos.length }}</span></p>
          <button type="button" class="grid h-12 w-12 shrink-0 place-items-center rounded-full hover:bg-white/15" :aria-label="es ? 'Cerrar' : 'Close'" @click="shown = null"><XMarkIcon class="h-7 w-7" /></button>
        </header>
        <BoxPhotoStrip ref="strip" v-model:at="at" :photos="shown.photos" :name="boxTitle(shown.number, total, lang)" :lang="lang" :renew="read" />
        <p class="min-h-[28px] px-4 pt-3 text-center text-[15px] text-white/80">{{ when }}</p>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { XMarkIcon } from '@heroicons/vue/24/outline'
import BoxPhotoStrip from '~/components/BoxPhotoStrip.vue'
import { boxTitle, customerGroups, photoTime } from '~/utils/boxPhotos'

const props = defineProps({ orderId: { type: [Number, String], required: true } })
const { $customFetch } = useNuxtApp()
const { language: lang } = useLanguage()
const es = computed(() => lang.value === 'es')
const answer = shallowRef(null)
const groups = computed(() => customerGroups(answer.value))
const total = computed(() => Math.max(answer.value?.boxes_total || 0, groups.value.length, ...groups.value.map((g) => g.number)))
const title = computed(() => (es.value ? (total.value > 1 ? 'Lo que va en tus cajas' : 'Lo que va en tu caja') : total.value > 1 ? 'What goes in your boxes' : 'What goes in your box'))

const number = ref(null)
const at = ref(0)
const root = ref(null)
const strip = ref(null)
const shown = computed({ get: () => groups.value.find((g) => g.number === number.value) || null, set: () => { number.value = null } })
const open = (g, i) => { at.value = i; number.value = g.number; nextTick(() => root.value?.focus()) }
const when = computed(() => { const p = shown.value?.photos[at.value]; const time = p && photoTime(p, lang.value); return time ? `${p.taken_at ? (es.value ? 'Tomada' : 'Taken') : es.value ? 'Recibida' : 'Received'} ${time}` : '' })
useBackCloses(() => !!shown.value, () => { shown.value = null })

// switched off, or no answer: the page is the same as before. Never an error for something the customer did not ask for
const read = async () => { answer.value = await $customFetch(`/orders/${props.orderId}/box-photos`) }
let renewed = false
const renewOnce = () => { if (!renewed) { renewed = true; read().catch(() => {}) } }
onMounted(async () => {
  try { await read() } catch (e) { if (![403, 404].includes(e?.response?.status)) console.error(e) }
  // the WhatsApp's link comes for the photos
  if (useRoute().hash === '#fotos') nextTick(() => document.getElementById('fotos')?.scrollIntoView())
})
</script>
