<template>
  <!-- One card per box: whose it is, and one thing to do. The whole card is the button: from the table to the closed box, wherever it was left -->
  <div class="space-y-3">
    <article v-for="r in rows" :key="r.key" class="relative flex min-h-[92px] items-center gap-3 rounded-3xl border bg-white py-3 pl-5 pr-3" :class="r.hold ? 'border-red-300' : loose(r) ? 'border-amber-300' : 'border-gray-200'">
      <label v-if="native && !r.done && !r.table && !opens(r)" class="absolute inset-0 cursor-pointer rounded-3xl focus-within:outline focus-within:outline-2 focus-within:outline-primary-500">
        <span class="sr-only">{{ name(r) }}</span><input type="file" accept="image/*" capture="environment" class="sr-only" @change="taken($event, r.number)">
      </label>
      <button v-else type="button" class="absolute inset-0 rounded-3xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500" :aria-label="name(r)" @click="emit(opens(r) ? 'view' : 'shoot', r.number)" />

      <div class="pointer-events-none relative min-w-0 flex-1">
        <h3 class="line-clamp-2 text-[19px] font-extrabold leading-tight text-gray-900">{{ order.customer }}</h3>
        <p v-if="loose(r)" class="mt-0.5 text-base font-bold text-amber-800">{{ t.whichBox }}</p>
        <p v-else-if="under(r)" class="mt-0.5 truncate text-base text-gray-500"><b v-if="many" class="font-semibold text-gray-700">{{ boxTitle(r.number, boxTotal(order), lang) }}</b>{{ under(r) }}</p>
        <!-- only what is not as it should be -->
        <p v-if="r.hold" class="mt-0.5 flex items-center gap-1.5 text-[15px] font-semibold text-red-700"><FlagIcon class="h-4 w-4 shrink-0" aria-hidden="true" />{{ t.inReview }}</p>
        <p v-if="r.refused" class="mt-0.5 text-[15px] font-semibold text-red-700">{{ t.notSaved }}</p>
        <p v-else-if="begun(r)" class="mt-0.5 text-[15px] font-semibold text-amber-800">{{ t.unfinished }}</p>
        <p v-else-if="r.waiting && stuck" class="mt-0.5 text-[15px] font-semibold text-gray-600">{{ t.toSend }}</p>
      </div>

      <template v-if="r.done || begun(r) || (opens(r) && r.photos)">
        <CheckCircleIcon v-if="r.done && !loose(r) && !(r.waiting && stuck)" class="pointer-events-none relative h-7 w-7 shrink-0 text-green-600" aria-hidden="true" />
        <span class="pointer-events-none relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-gray-100"><img v-if="r.thumb" :src="r.thumb" alt="" class="h-full w-full object-cover" @error="emit('broken', r.thumb)"><PhotoIcon v-else class="m-auto mt-4 h-7 w-7 text-gray-400" /></span>
      </template>
      <span v-else-if="!ended" class="pointer-events-none relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary-500 text-white" aria-hidden="true"><CameraIcon class="h-8 w-8" /></span>
    </article>
  </div>
</template>

<script setup>
import { CameraIcon, CheckCircleIcon, FlagIcon, PhotoIcon } from '@heroicons/vue/24/solid'
import { boxRows, boxTitle, boxTotal, goneText, namesBox, sizeOf } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  order: { type: Object, required: true },
  waiting: { type: Array, default: () => [] },
  lang: { type: String, required: true },
  stuck: { type: Boolean, default: false },
  native: { type: Boolean, default: false }, // the in-page camera cannot open: the card opens the phone's own
  date: { type: String, default: '' },
  numbered: Boolean, // found by searching: which order it is
})
const emit = defineEmits(['shoot', 'view', 'taken', 'broken'])
const t = computed(() => WORDS[props.lang])
const rows = computed(() => boxRows(props.order, props.waiting))
const many = computed(() => namesBox(props.order))
const ended = computed(() => goneText(props.order, props.lang)) // cancelled or deleted: its photos can be looked at, nobody packs it
const loose = (r) => r.number == null && props.order.boxes.length > 0
const begun = (r) => !r.done && r.table + r.packed > 0 && !opens(r)
const opens = (r) => loose(r) || !!ended.value
const under = (r) => [many.value ? '' : null, many.value ? sizeOf(props.order, r.number) : '', props.order.twin || props.numbered ? props.order.order_number : '', props.date, ended.value].filter((x, i) => x || (i === 0 && x === '')).join(' · ')
const name = (r) => `${loose(r) ? t.value.whichBox : r.done || opens(r) ? t.value.see : t.value.take}: ${props.order.customer}${many.value && !loose(r) ? `, ${boxTitle(r.number, boxTotal(props.order), props.lang)}` : ''}`
const taken = (e, number) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) emit('taken', number, files) }
</script>
