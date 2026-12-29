<template>
  <AdminBoxPhotos />
</template>

<script setup>
import AdminBoxPhotos from '~/components/admin/AdminBoxPhotos.vue'

definePageMeta({
  layout: 'employee',
  wide: true, // two columns of cards on a computer
  middleware: ['auth', 'employee'],
})
</script>
