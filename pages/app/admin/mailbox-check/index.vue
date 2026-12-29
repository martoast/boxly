<template>
  <AdminMailboxCheck />
</template>

<script setup>
import AdminMailboxCheck from '~/components/admin/AdminMailboxCheck.vue'

definePageMeta({
  layout: 'admin',
  middleware: ['auth', 'admin'],
})
</script>
