<template>
  <!-- computer: a real table; a column nobody has data for is left out -->
  <table v-if="wide" class="w-full text-left text-sm">
    <thead class="bg-gray-50 text-xs font-semibold text-gray-500">
      <tr>
        <th v-if="has.photo" scope="col" class="w-16 py-2.5 pl-4"><span class="sr-only">{{ t.photo }}</span></th>
        <th scope="col" class="py-2.5 pl-4">{{ t.number }}</th>
        <th scope="col" class="px-3 py-2.5">{{ t.carrier }}</th>
        <th v-if="has.name" scope="col" class="px-3 py-2.5">{{ t.name }}</th>
        <th v-if="pickupOf" scope="col" class="px-3 py-2.5">{{ t.pickup }}</th>
        <th v-if="has.notice" scope="col" class="px-3 py-2.5">{{ t.announced }}</th>
        <th v-if="has.scan" scope="col" class="px-3 py-2.5">{{ t.scanned }}</th>
        <th scope="col" class="px-3 py-2.5">{{ t.status }}</th>
        <th scope="col" class="w-14"><span class="sr-only">{{ t.copy }}</span></th>
      </tr>
    </thead>
    <tbody class="divide-y divide-gray-100">
      <tr v-for="{ r, s } in list" :key="r.id" class="cursor-pointer hover:bg-gray-50" @click="emit('open', r)">
        <td v-if="has.photo" class="py-2 pl-4"><img v-if="r.image_url" :src="r.image_url" alt="" loading="lazy" class="h-11 w-11 rounded-lg bg-gray-100 object-cover"></td>
        <td class="py-1 pl-4"><button type="button" class="min-h-[44px] rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500" @click.stop="emit('open', r)"><MailboxTracking :tracking="r.tracking" :empty="t.noNumber" /></button></td>
        <td class="whitespace-nowrap px-3 text-gray-700">{{ carrierName(r.carrier) || '—' }}</td>
        <td v-if="has.name" class="max-w-[14rem] truncate px-3 text-gray-900">{{ r.recipient_name || '—' }}</td>
        <td v-if="pickupOf" class="whitespace-nowrap px-3 font-semibold tabular-nums text-gray-900">{{ pickupOf(r) || '—' }}</td>
        <td v-if="has.notice" class="whitespace-nowrap px-3 tabular-nums text-gray-600">{{ whenText(r.notice?.received_at, lang) }}</td>
        <td v-if="has.scan" class="whitespace-nowrap px-3 tabular-nums text-gray-600">{{ whenText(r.scan?.created_at, lang) }}</td>
        <td class="whitespace-nowrap px-3"><MailboxStatus :tone="s.tone">{{ s.text }}</MailboxStatus></td>
        <td class="pr-2">
          <button v-if="r.tracking" type="button" class="grid h-11 w-11 place-items-center rounded-xl text-gray-500 hover:bg-gray-200" :aria-label="`${t.copy} ${r.tracking}`" @click.stop="emit('copy', r.tracking)"><ClipboardDocumentIcon class="h-5 w-5" /></button>
        </td>
      </tr>
    </tbody>
  </table>

  <!-- phone: one compact card per package -->
  <ul v-else class="divide-y divide-gray-100">
    <li v-for="{ r, s } in list" :key="r.id" class="flex items-center">
      <button type="button" class="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left active:bg-gray-50" @click="emit('open', r)">
        <img v-if="r.image_url" :src="r.image_url" alt="" loading="lazy" class="h-12 w-12 shrink-0 rounded-xl bg-gray-100 object-cover">
        <span class="min-w-0 flex-1">
          <span class="block leading-tight"><MailboxTracking :tracking="r.tracking" :empty="t.noNumber" /></span>
          <span v-if="r.carrier || r.recipient_name" class="mt-0.5 block truncate text-[13px] text-gray-700"><b v-if="r.carrier" class="font-semibold">{{ carrierName(r.carrier) }}</b><template v-if="r.carrier && r.recipient_name"> · </template>{{ r.recipient_name }}</span>
          <span class="mt-0.5 flex items-start gap-x-2 text-xs leading-5 tabular-nums text-gray-500">
            <MailboxStatus :tone="s.tone" class="shrink-0">{{ s.text }}</MailboxStatus>
            <span class="min-w-0">
              <span v-if="pickupOf?.(r)" class="block font-semibold text-gray-700">{{ t.pickupOf }} {{ pickupOf(r) }}</span>
              <span v-if="r.notice" class="block truncate">{{ s.text === t.announced ? shortWhen(r.notice.received_at, lang) : `${t.announced} ${shortWhen(r.notice.received_at, lang)}` }}</span>
              <span v-if="r.scan && !pickupOf?.(r)" class="block truncate">{{ s.text === t.scanned ? shortWhen(r.scan.created_at, lang) : `${t.scanned} ${shortWhen(r.scan.created_at, lang)}` }}</span>
            </span>
          </span>
        </span>
      </button>
      <button v-if="r.tracking" type="button" class="mr-1 grid h-12 w-11 shrink-0 place-items-center rounded-xl text-gray-500 active:bg-gray-100" :aria-label="`${t.copy} ${r.tracking}`" @click="emit('copy', r.tracking)"><ClipboardDocumentIcon class="h-5 w-5" /></button>
    </li>
  </ul>
</template>

<script setup>
import { ClipboardDocumentIcon } from '@heroicons/vue/24/outline'
import MailboxStatus from '~/components/admin/MailboxStatus.vue'
import MailboxTracking from '~/components/admin/MailboxTracking.vue'
import { carrierName, rowStatus, shortWhen, whenText } from '~/utils/mailboxCheck'

const props = defineProps({
  rows: { type: Array, required: true },
  chapterOf: { type: Function, required: true }, // row → its chapter, when loaded
  pickupOf: { type: Function, default: null }, // row → the day of its pickup, in a list that mixes pickups
  lang: { type: String, required: true },
  wide: Boolean,
})
const emit = defineEmits(['open', 'copy'])
const list = computed(() => props.rows.map((r) => ({ r, s: rowStatus(r, props.lang, props.chapterOf(r)) })))
const has = computed(() => ({
  photo: props.rows.some((r) => r.image_url), name: props.rows.some((r) => r.recipient_name),
  notice: props.rows.some((r) => r.notice), scan: props.rows.some((r) => r.scan),
}))
const t = computed(() => (props.lang === 'es'
  ? { photo: 'Foto', number: 'Número de rastreo', carrier: 'Paquetería', name: 'Nombre', announced: 'Avisado', scanned: 'Escaneado', status: 'Estado', pickup: 'Recolección', pickupOf: 'Recolección del', copy: 'Copiar', noNumber: 'Sin número' }
  : { photo: 'Photo', number: 'Tracking number', carrier: 'Carrier', name: 'Name', announced: 'Announced', scanned: 'Scanned', status: 'Status', pickup: 'Pickup', pickupOf: 'Pickup of', copy: 'Copy', noNumber: 'No number' }))
</script>
