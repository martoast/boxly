<template>
  <!-- one visit to the PO box, step by step: when, what they gave him, what was paid, how it ended -->
  <ol>
    <li v-for="(s, i) in steps" :key="s.key" class="relative flex gap-3.5 pb-[18px] text-[17px] leading-[26px] last:pb-0">
      <span v-if="i < steps.length - 1" class="absolute bottom-0 left-3 top-[26px] w-0.5 bg-slate-200" aria-hidden="true" />
      <span class="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-sm font-extrabold" :class="{ done: 'bg-green-700 text-white', bad: 'bg-red-700 text-white', now: 'bg-primary-500 text-white', todo: 'border-2 border-slate-300 bg-white' }[s.state]" aria-hidden="true"><CheckIcon v-if="s.state === 'done'" class="h-4 w-4" /><template v-else-if="s.state === 'bad'">!</template><template v-else-if="s.state === 'now'">{{ i }}</template></span>
      <span class="min-w-0 flex-1"><b class="font-bold" :class="{ 'text-slate-400': s.state === 'todo', 'text-red-700': s.state === 'bad' }">{{ s.text }}</b><span v-if="s.note" class="block text-[15px] leading-snug text-gray-600">{{ s.note }}</span></span>
      <span class="shrink-0 whitespace-nowrap text-[15px] text-slate-500">{{ s.at }}</span>
    </li>
  </ol>
</template>

<script setup>
import { CheckIcon } from '@heroicons/vue/20/solid'
import { visitSteps } from '~/utils/pickupVisit'

const props = defineProps({ visit: { type: Object, required: true }, lang: { type: String, required: true } })
const steps = computed(() => visitSteps(props.visit, props.lang))
</script>
