<template>
  <SanDiego />
</template>

<script setup>
import SanDiego from '~/components/warehouse/SanDiego.vue'

// Only for who oversees both warehouses: `employee` sends everybody else to their own start page.
definePageMeta({
  layout: 'empty',
  middleware: ['auth', 'employee'],
})
</script>
