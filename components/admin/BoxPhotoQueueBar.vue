<template>
  <!-- What is still on this phone, said plainly. Nothing here when everything is saved -->
  <div v-if="summary" class="space-y-2">
    <div v-if="summary.unsafe" role="alert" class="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 py-3 pl-4 pr-2 text-sm text-red-900">
      <p class="min-w-0 flex-1"><b class="block text-base">{{ t.unsafe }}</b>{{ t.unsafeHint(summary.unsafe) }}</p>
      <button v-if="summary.stuck" type="button" class="h-11 shrink-0 px-2 font-semibold text-red-800 underline" @click="queue.kick()">{{ t.retry }}</button>
    </div>
    <div v-for="p in refused" :key="p.id" role="alert" class="rounded-xl border border-red-200 bg-white p-3">
      <div class="flex items-center gap-3">
        <img v-if="p.thumb" :src="p.thumb" alt="" class="h-14 w-14 shrink-0 rounded-lg object-cover">
        <p class="min-w-0 text-sm text-gray-700"><b class="block text-[15px] text-red-800">{{ t.notSaved }}</b><span class="block truncate"><template v-if="p.box_number">{{ lang === 'es' ? 'Caja' : 'Box' }} {{ p.box_number }} · </template>{{ p.customer }}</span><span class="block break-words">{{ p.error }}</span></p>
      </div>
      <div v-if="asking === p.id" class="mt-2 text-sm"><p class="text-gray-800">{{ t.sureDelete }}</p><div class="mt-2 grid grid-cols-2 gap-2 font-semibold"><button type="button" class="h-11 rounded-xl bg-red-600 text-white" @click="queue.remove(p.id)">{{ t.del }}</button><button type="button" class="h-11 rounded-xl border border-gray-200 text-gray-800" @click="asking = ''">{{ t.keepShot }}</button></div></div>
      <div v-else class="mt-2 grid grid-cols-3 gap-2 text-sm font-semibold">
        <button type="button" class="h-11 rounded-xl bg-primary-500 text-white" @click="emit('choose', p)">{{ t.chooseBox }}</button>
        <button type="button" class="h-11 rounded-xl border border-gray-200 text-gray-800" @click="queue.retry(p.id)">{{ t.retry }}</button>
        <button type="button" class="h-11 rounded-xl border border-gray-200 text-red-700" @click="asking = p.id">{{ t.del }}</button>
      </div>
    </div>
    <div v-for="h in refusedHolds" :key="h.id" role="alert" class="rounded-xl border border-red-200 bg-white p-3">
      <p class="text-sm text-gray-700"><b class="block text-[15px] text-red-800">{{ t.holdRefused }}</b><span class="block truncate">{{ h.customer }}<template v-if="h.box_number"> · {{ lang === 'es' ? 'caja' : 'box' }} {{ h.box_number }}</template> · {{ reasonText(h.reason, lang) }}</span><span class="block break-words">{{ h.error }}</span></p>
      <div class="mt-2 grid grid-cols-2 gap-2 text-sm font-semibold">
        <button type="button" class="h-11 rounded-xl border border-gray-200 text-gray-800" @click="queue.retryHold(h.id)">{{ t.retry }}</button>
        <button type="button" class="h-11 rounded-xl border border-gray-200 text-red-700" @click="queue.removeHold(h.id)">{{ t.del }}</button>
      </div>
    </div>
    <!-- only what the phone did store: the others are in the red one -->
    <div v-if="summary.stuck && (stored || goingHolds)" role="status" class="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 py-2 pl-4 pr-2">
      <p class="min-w-0 flex-1 text-[13px] text-gray-700"><b class="flex items-center gap-1.5 text-[15px] text-amber-900"><SignalSlashIcon class="h-5 w-5" aria-hidden="true" />{{ stored ? t.waiting(stored) : t.holdWaiting }}</b>{{ t.waitingHint }}</p>
      <button type="button" class="h-11 shrink-0 px-2 text-sm font-semibold text-primary-600" @click="queue.kick()">{{ t.retry }}</button>
    </div>
    <p v-else-if="!summary.stuck && (summary.waiting || goingHolds)" role="status" class="flex h-11 items-center gap-2 rounded-xl bg-gray-100 px-4 text-[15px] font-medium text-gray-800"><ArrowUpTrayIcon class="h-5 w-5 text-gray-500" aria-hidden="true" />{{ summary.waiting ? t.goingUp(summary.waiting) : t.goingHold }}</p>
  </div>
</template>

<script setup>
import { ArrowUpTrayIcon, SignalSlashIcon } from '@heroicons/vue/24/outline'
import { reasonText } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({ lang: { type: String, required: true } })
const emit = defineEmits(['choose'])
const queue = useBoxPhotoQueue()
const { summary } = queue
const t = computed(() => WORDS[props.lang])
const asking = ref('')
const stored = computed(() => queue.waiting.value.filter((p) => p.state !== 'refused' && !p.unsafe).length)
const refused = computed(() => queue.waiting.value.filter((p) => p.state === 'refused'))
const refusedHolds = computed(() => queue.holds.value.filter((h) => h.state === 'refused'))
// one whose photo was refused goes when the photo has its box
const goingHolds = computed(() => queue.holds.value.filter((h) => h.state !== 'refused' && !(h.unsafe && summary.value?.stuck) && !h.photos.some((x) => refused.value.some((p) => p.id === x.id))).length)
</script>
