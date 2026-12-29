<template>
  <!-- The small "Sin fotos" of the shipping screens: information, never a block -->
  <span v-if="text" class="inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-tight ring-1 ring-inset" :class="red ? 'bg-red-50 text-red-800 ring-red-200' : 'bg-amber-50 text-amber-900 ring-amber-200'"><component :is="red ? FlagIcon : CameraIcon" class="h-3.5 w-3.5 shrink-0" :class="red ? 'text-red-600' : 'text-amber-600'" aria-hidden="true" /><span class="truncate">{{ text }}</span></span>
</template>

<script setup>
import { CameraIcon, FlagIcon } from '@heroicons/vue/20/solid'
defineProps({ text: { type: String, default: '' }, red: Boolean })
</script>
