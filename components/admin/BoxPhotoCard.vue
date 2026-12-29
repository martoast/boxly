<template>
  <!-- One order: one box = one row, the name is the row. Several = a row per box. The whole row opens the camera -->
  <article class="overflow-hidden rounded-2xl border bg-white shadow-sm" :class="held ? 'border-red-300' : missing || order.needs_check ? 'border-amber-300' : 'border-gray-200'">
    <header v-if="many || date || ended" class="flex items-baseline justify-between gap-3 px-4 pt-3" :class="many ? 'pb-2' : ''">
      <h3 v-if="many" class="min-w-0 truncate text-lg font-extrabold text-gray-900">{{ order.customer }}</h3>
      <p class="shrink-0 text-[13px] text-gray-600"><b v-if="ended" class="font-semibold text-gray-900">{{ ended }}{{ many || date ? ' · ' : '' }}</b>{{ [many ? order.order_number : '', date].filter(Boolean).join(' · ') }}</p>
    </header>
    <ul class="divide-y divide-gray-100" :class="many && 'border-t border-gray-100'">
      <li v-for="r in rows" :key="r.key" class="relative flex min-h-[88px] items-center gap-3 py-3 pl-4 pr-3" :class="r.hold ? 'bg-red-50' : (loose(r) ? order.needs_check : !r.done && !ended) && 'bg-amber-50'">
        <!-- the row itself is the button; what is on top of it (pictures) keeps its own tap -->
        <button v-if="loose(r) || ended" type="button" class="absolute inset-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500" :aria-label="ended ? `${t.see}: ${order.customer}` : `${t.loose(r.photos + r.waiting)}. ${t.assign}`" @click="emit('view', r.number)" />
        <label v-else-if="native" class="absolute inset-0 cursor-pointer focus-within:outline focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-primary-500">
          <span class="sr-only">{{ action(r) }}</span><input type="file" accept="image/*" capture="environment" class="sr-only" @change="taken($event, r.number)">
        </label>
        <button v-else type="button" class="absolute inset-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500" :aria-label="action(r)" @click="emit('shoot', r.number)" />

        <div class="pointer-events-none relative min-w-0 flex-1">
          <h3 v-if="!many" class="truncate text-lg font-extrabold leading-tight text-gray-900">{{ order.customer }}</h3>
          <p v-if="!many" class="truncate text-[13px] text-gray-600">{{ [order.order_number, r.label || (r.number == null && !order.boxes.length ? t.noBoxYet : '')].filter(Boolean).join(' · ') }}</p>
          <template v-else-if="!loose(r)">
            <p class="text-[17px] font-bold leading-tight text-gray-900">{{ boxTitle(r.number, boxTotal(order), lang) }}</p>
            <p v-if="r.label" class="truncate text-[13px] text-gray-600">{{ r.label }}</p>
          </template>

          <!-- a photo that lost its box is told apart from one that never had it -->
          <template v-if="loose(r)">
            <p class="text-[15px] font-semibold text-gray-900">{{ t.loose(r.photos + r.waiting) }}</p>
            <p v-if="order.needs_check" class="flex items-center gap-1.5 text-[15px] font-bold text-amber-900"><ExclamationTriangleIcon class="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />{{ t.checkN(order.needs_check) }}</p>
          </template>
          <p v-else-if="r.done" class="mt-1 flex flex-wrap items-center gap-x-1.5 text-[15px] font-semibold text-green-800"><CheckCircleIcon class="h-5 w-5 shrink-0 text-green-600" aria-hidden="true" />{{ photosText(r.photos + r.waiting, lang) }}<span v-if="r.waiting" class="font-medium text-gray-600">· {{ r.waiting }} {{ stuck ? t.toSend : t.sending }}</span></p>
          <p v-else-if="!ended" class="mt-1 flex items-center gap-1.5 text-[15px] font-bold text-amber-900"><ExclamationTriangleIcon class="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />{{ t.noPhotos }}</p>
          <p v-if="r.done && !loose(r) && !ended" class="text-[13px] leading-tight text-gray-600">{{ t.addOrChange }}</p>
          <p v-if="r.hold" class="mt-1 flex items-start gap-1.5 text-[13px] font-bold leading-tight text-red-800"><FlagIcon class="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" /><span>{{ t.holdMark }}<span class="block font-medium">{{ reasonText(r.hold.reason, lang) }}</span></span></p>
          <p v-if="r.refused" class="mt-0.5 text-[13px] font-semibold text-red-700">{{ t.refusedShort(r.refused) }}</p>
        </div>

        <button v-if="r.done && !loose(r)" type="button" class="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-100 ring-1 ring-black/10" :aria-label="`${t.see}: ${many ? boxTitle(r.number, boxTotal(order), lang) : order.customer}`" @click="emit('view', r.number)">
          <img v-if="r.thumb" :src="r.thumb" alt="" class="h-full w-full object-cover" @error="emit('broken', r.thumb)"><PhotoIcon v-else class="m-auto h-7 w-7 text-gray-400" />
          <span v-if="r.photos + r.waiting > 1" class="absolute bottom-0 right-0 rounded-tl-lg bg-black/75 px-1.5 text-[13px] font-bold tabular-nums leading-5 text-white">{{ r.photos + r.waiting }}</span>
        </button>
        <span v-if="loose(r) && r.thumb" class="pointer-events-none relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-100 ring-1 ring-black/10"><img :src="r.thumb" alt="" class="h-full w-full object-cover" @error="emit('broken', r.thumb)"></span>
        <ChevronRightIcon v-if="ended" class="pointer-events-none relative h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
        <span v-else-if="loose(r)" class="pointer-events-none relative shrink-0 px-2 text-[15px] font-semibold text-primary-600">{{ t.assign }}</span>
        <span v-else class="pointer-events-none relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl" :class="r.done ? 'border-2 border-primary-200 text-primary-600' : 'bg-primary-500 text-white shadow-sm'" aria-hidden="true"><CameraIcon class="h-8 w-8" /></span>
      </li>
    </ul>
    <!-- what the customer gets told, and when -->
    <div v-if="tell" class="flex min-h-[48px] items-center gap-2 border-t border-gray-100 py-0.5 pl-4 pr-1.5 text-[13px]">
      <component :is="tell.kind === 'told' ? CheckCircleIcon : ['blocked', 'hold'].includes(tell.kind) ? BellSlashIcon : BellIcon" class="h-4 w-4 shrink-0" :class="tell.kind === 'told' ? 'text-green-600' : 'text-gray-500'" aria-hidden="true" />
      <p class="min-w-0 flex-1 py-1.5 leading-tight text-gray-700">{{ tell.text }}</p>
      <button v-if="tell.action" type="button" :disabled="blocking" class="h-11 shrink-0 px-2.5 font-semibold text-primary-600 disabled:opacity-50" :aria-label="`${tell.action === 'block' ? t.block : t.unblock}: ${order.customer}`" @click="emit('block', tell.action === 'block')">{{ tell.action === 'block' ? t.block : t.unblock }}</button>
    </div>
  </article>
</template>

<script setup>
import { BellIcon, BellSlashIcon, CameraIcon, CheckCircleIcon, FlagIcon, ExclamationTriangleIcon, PhotoIcon } from '@heroicons/vue/24/solid'
import { ChevronRightIcon } from '@heroicons/vue/24/outline'
import { boxRows, boxTitle, boxTotal, namesBox, goneText, neededRows, notice, openHolds, photosText, reasonText } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  order: { type: Object, required: true },
  waiting: { type: Array, default: () => [] },
  lang: { type: String, required: true },
  stuck: { type: Boolean, default: false },
  native: { type: Boolean, default: false }, // the in-page camera cannot open: the row opens the phone's own
  date: { type: String, default: '' },
  now: { type: Number, default: () => Date.now() }, // moves with the page, so "a las 5:32" does not stay after 5:32
  blocking: Boolean,
})
const emit = defineEmits(['shoot', 'view', 'taken', 'broken', 'block'])
const t = computed(() => WORDS[props.lang])
const rows = computed(() => boxRows(props.order, props.waiting))
const many = computed(() => rows.value.length > 1 || namesBox(props.order))
const missing = computed(() => !ended.value && neededRows(props.order, props.waiting).some((r) => !r.done))
const ended = computed(() => goneText(props.order, props.lang)) // cancelled or deleted: its photos can be looked at, nobody packs it
const held = computed(() => openHolds(props.order).length > 0)
const tell = computed(() => notice(props.order, props.waiting, props.lang, props.now))
const loose = (r) => r.number == null && props.order.boxes.length > 0
const action = (r) => `${r.done ? t.value.addOrChange : t.value.take}: ${props.order.customer}${many.value ? `, ${boxTitle(r.number, boxTotal(props.order), props.lang)}` : ''}`
const taken = (e, number) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) emit('taken', number, files) }
</script>
