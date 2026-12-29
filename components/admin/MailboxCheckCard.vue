<template>
  <!-- On the label-scans screen of San Diego: did the last PO box pickup add up? Shows nothing until there is an answer. -->
  <NuxtLink v-if="last" :to="`/app${ns}/mailbox-check`" class="mb-5 flex min-h-[64px] items-center gap-3 rounded-2xl border bg-white p-4 shadow-sm hover:border-primary-200" :class="result.tone === 'red' ? 'border-red-200' : 'border-gray-100'">
    <span class="min-w-0 flex-1">
      <span class="block text-xs font-semibold text-gray-500">{{ es ? 'Cuadre del buzón' : 'PO box check' }} · {{ last.state === 'open' ? (es ? 'próxima recolección' : 'next pickup') : dayText(chapterTime(last), lang, true) }}</span>
      <span class="mt-0.5 block"><MailboxStatus :tone="result.tone" class="!text-base">{{ result.text }}</MailboxStatus></span>
      <span v-if="pending || gap" class="mt-0.5 block text-[13px] text-gray-600">{{ pending ? (es ? `${pending} ${pending === 1 ? 'pendiente' : 'pendientes'} en total` : `${pending} pending in total`) : (es ? 'Hay un cobro por revisar' : 'There is a charge to check') }}</span>
      <span v-if="pickUp" class="mt-1 block text-[13px] font-semibold tabular-nums text-gray-900">{{ pickUp.short }}</span>
    </span>
    <dl class="grid shrink-0 grid-cols-[auto_auto] items-baseline gap-x-1.5 text-right text-[13px] tabular-nums text-gray-600">
      <template v-for="[label, n] in figures" :key="label"><dt>{{ label }}</dt><dd class="text-base font-extrabold text-gray-900">{{ n }}</dd></template>
    </dl>
    <ChevronRightIcon class="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
  </NuxtLink>
</template>

<script setup>
import { ChevronRightIcon } from '@heroicons/vue/24/outline'
import MailboxStatus from '~/components/admin/MailboxStatus.vue'
import { chapterTime, dayText, noNotices, openCount, shortVerdict, toPickUp } from '~/utils/mailboxCheck'

const props = defineProps({ ns: { type: String, required: true }, lang: { type: String, required: true } })
const { $customFetch } = useNuxtApp()
const data = ref(null)
const es = computed(() => props.lang === 'es')
const last = computed(() => data.value?.chapters?.[0] || (data.value?.open?.counts.announced ? data.value.open : null))
const result = computed(() => shortVerdict(last.value, props.lang))
const pickUp = computed(() => (data.value ? toPickUp(data.value, props.lang) : null))
const pending = computed(() => openCount(data.value))
const gap = computed(() => data.value?.unresolved?.charged_gap || 0)
// two counts side by side, never "36/40": some scanned packages were not announced
const figures = computed(() => [
  !noNotices(last.value) && [es.value ? 'Avisados' : 'Announced', last.value.counts.announced],
  last.value.state !== 'open' && [es.value ? 'Escaneados' : 'Scanned', last.value.counts.scanned],
].filter(Boolean))
const refresh = async () => {
  try { data.value = await $customFetch(`${props.ns}/mailbox-check`, { query: { limit: 1 } }) } catch (e) { console.error(e) }
}
onMounted(refresh)
defineExpose({ refresh })
</script>
