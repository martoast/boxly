<template>
  <AdminBoxPhotos />
</template>

<script setup>
import AdminBoxPhotos from '~/components/admin/AdminBoxPhotos.vue'

definePageMeta({
  layout: 'admin',
  middleware: ['auth', 'admin'],
})
</script>
