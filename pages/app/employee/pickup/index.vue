<template>
  <PickupFlow />
</template>

<script setup>
import PickupFlow from '~/components/pickup/PickupFlow.vue'

// Full screen, no tabs: the other pages are behind its menu. With the setting off, `employee` sends this address to the dashboard.
definePageMeta({
  layout: 'empty',
  middleware: ['auth', 'employee'],
})
</script>
