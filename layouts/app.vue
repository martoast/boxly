<!-- layouts/default.vue -->
<template>
    <div class="min-h-screen">

        <CustomerNavbar :minimal="!!route.meta.minimalNav" />
      <slot />

      <Toast />
    </div>
  </template>
  
  <script setup>
  const route = useRoute()
  </script>