<template>
  <WarehouseHome />
</template>

<script setup>
import WarehouseHome from '~/components/warehouse/WarehouseHome.vue'

// Only for who oversees both warehouses: `employee` sends everybody else to their own start page.
definePageMeta({
  layout: 'empty',
  middleware: ['auth', 'employee'],
})
</script>
