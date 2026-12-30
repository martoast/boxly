<template>
  <div class="min-h-screen bg-gradient-to-br from-gray-50 via-white to-primary-50/20">
    <!-- who oversees both warehouses: everything is one step from his home -->
    <header v-if="seesAll" class="sticky top-0 z-10 border-b border-gray-100 bg-white">
      <div :class="width" class="mx-auto px-4"><NuxtLink :to="home" class="-ml-2 inline-flex h-14 items-center gap-0.5 pr-4 text-[15px] font-semibold text-gray-500"><ChevronLeftIcon class="h-[26px] w-[26px]" aria-hidden="true" />Home</NuxtLink></div>
    </header>
    <template v-else>
    <!-- Header -->
    <header class="bg-white/90 backdrop-blur-sm border-b border-gray-100 shadow-sm sticky top-0 z-10">
      <div :class="width" class="mx-auto px-4 h-14 flex items-center justify-between">
        <img src="/logo.svg" class="h-8 w-8" alt="Boxly" />
        <div class="flex items-center gap-3">
          <div class="flex items-center gap-2">
            <div class="h-8 w-8 rounded-full bg-primary-100 flex items-center justify-center">
              <span class="text-primary-600 font-semibold text-xs">{{ initials }}</span>
            </div>
            <span class="text-sm font-medium text-gray-700 hidden sm:block">{{ userName }}</span>
          </div>
          <button
            class="text-sm text-gray-500 hover:text-red-500 transition-colors px-3 py-1.5 rounded-lg hover:bg-red-50"
            @click="handleLogout"
          >
            Logout
          </button>
        </div>
      </div>
    </header>

    <!-- Mau's sections (Alex, 2026-10-08): the dashboard (scans + numbers), the PO box check, the customer
         map (full screen, its own page) and drop-offs -->
    <nav class="bg-white border-b border-gray-100">
      <div :class="width" class="mx-auto px-2 sm:px-4 flex overflow-x-auto sm:gap-1">
        <NuxtLink
          v-for="tab in operatorTabs"
          :key="tab.route"
          :to="tab.route"
          class="px-2 min-[380px]:px-2.5 sm:px-3 py-3 text-sm whitespace-nowrap font-medium border-b-2 transition-colors"
          :class="route.path.startsWith(tab.route) ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'"
        >
          {{ tab.label }}
        </NuxtLink>
      </div>
    </nav>
    </template>

    <main :class="width" class="mx-auto px-4 py-6">
      <slot />
    </main>

    <Toast />
  </div>
</template>

<script setup>
import { ChevronLeftIcon } from '@heroicons/vue/24/solid'

const { $customFetch } = useNuxtApp()
const userState = useState('user')
const route = useRoute()
const operatorTabs = useOperatorTabs()
const seesAll = useSeesAll()
const home = useWarehouseHome()
const width = computed(() => (route.meta.wide ? 'max-w-5xl' : 'max-w-2xl'))

const userName = computed(() => userState.value?.name?.split(' ')[0] ?? 'Mau')
const initials = computed(() => {
  const name = userState.value?.name ?? ''
  return name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
})

const handleLogout = async () => {
  try {
    await $customFetch('/auth/logout', { method: 'POST' })
  } catch {}
  userState.value = null
  await navigateTo('/login')
}
</script>
