<template>
  <!-- the whole number, its end made bigger: that is what people compare between two labels -->
  <span v-if="tracking" class="font-mono tabular-nums break-all"><span class="text-[13px] text-gray-500">{{ parts.head }}</span><span class="whitespace-nowrap text-[16px] font-bold text-gray-900">{{ parts.tail }}</span></span>
  <span v-else class="text-sm text-gray-500">{{ empty }}</span>
</template>

<script setup>
import { splitTracking } from '~/utils/mailboxCheck'

const props = defineProps({ tracking: { type: String, default: null }, empty: { type: String, default: '—' } })
const parts = computed(() => splitTracking(props.tracking))
</script>
