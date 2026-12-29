<template>
  <AdminMailboxCheck />
</template>

<script setup>
import AdminMailboxCheck from '~/components/admin/AdminMailboxCheck.vue'

definePageMeta({
  layout: 'employee',
  wide: true, // a table: more room than the phone-width employee pages
  middleware: ['auth', 'employee'],
})
</script>
