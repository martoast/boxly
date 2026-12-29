<template>
  <!-- never colour alone: icon + word -->
  <span class="inline-flex items-center gap-1 align-middle text-[13px] font-semibold" :class="{ red: 'text-red-700', amber: 'text-amber-800', green: 'text-green-700', gray: 'text-gray-600', blue: 'text-primary-600' }[tone]">
    <component :is="icon" class="h-4 w-4 shrink-0" aria-hidden="true" /><span><slot /></span>
  </span>
</template>

<script setup>
import { CheckCircleIcon, ClockIcon, ExclamationCircleIcon, MapPinIcon, QuestionMarkCircleIcon } from '@heroicons/vue/20/solid'

const props = defineProps({ tone: { type: String, required: true } })
const icon = computed(() => ({ red: ExclamationCircleIcon, amber: QuestionMarkCircleIcon, green: CheckCircleIcon, blue: MapPinIcon }[props.tone] || ClockIcon))
</script>
