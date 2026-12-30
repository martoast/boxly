<template>
  <PickupFlow admin />
</template>

<script setup>
import PickupFlow from '~/components/pickup/PickupFlow.vue'

// The same flow for the admins, in Spanish: the shared admin account does many of the San Diego scans.
definePageMeta({
  layout: 'empty',
  middleware: ['auth', 'admin', () => { if (!usePickupOn()) return navigateTo('/app/admin/mailbox-check') }],
})
</script>
