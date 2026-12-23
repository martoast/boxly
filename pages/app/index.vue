<template>
  <div class="flex-1 overflow-y-auto px-4 md:px-5 pt-6 pb-8">
    <div class="max-w-2xl mx-auto">
      <!-- Greeting -->
      <h1 class="text-[26px] md:text-[30px] font-extrabold tracking-tight text-gray-900 leading-tight">
        {{ t.hello }}<template v-if="firstName">, {{ firstName }}</template>
      </h1>
      <p class="mt-1 text-[14px] text-gray-500">{{ t.today }}</p>

      <!-- Your US address: first, one line, one tap from copying (Alex 2026-12-22: "put this on the top") -->
      <div class="mt-5 rounded-[1.2rem] border border-gray-200 bg-white px-4 py-3.5 flex items-center gap-3">
        <span class="grid place-items-center w-9 h-9 rounded-xl bg-gray-100 text-gray-600 shrink-0">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.7" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" :d="ICONS.pin" /></svg>
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-[12px] font-semibold text-gray-500">{{ t.address }}</p>
          <p class="text-[14px] text-gray-900 sm:truncate"><b>BOXLY {{ user?.name || '' }}</b><span class="hidden sm:inline"> · </span><br class="sm:hidden">157 Virginia Ave Suite 835, San Ysidro, CA 92173</p>
        </div>
        <button type="button" class="shrink-0 rounded-xl bg-gray-900 text-white text-[13px] font-semibold px-3.5 py-2 active:scale-[.97]" @click="copyUsAddress">
          {{ addressCopied ? t.copied : t.copy }}
        </button>
      </div>

      <!-- THE FOUR DOORS (Alex 2026-12-22, concept A): the four things people come for, at the same weight, each with its own colour —
           AI search is no longer a row in a list. Every door is counted (Telemetría → Funciones → Inicio). -->
      <div class="mt-3 grid grid-cols-2 gap-3">
        <NuxtLink
          v-for="d in doors"
          :key="d.to"
          :to="d.to"
          :class="['group relative overflow-hidden rounded-[1.4rem] p-4 sm:p-5 min-h-[176px] sm:min-h-[170px] flex flex-col justify-between gap-3 active:scale-[.98] transition shadow-sm', d.card]"
          @click="trackEvent('home_click', { door: d.key })"
        >
          <div class="flex items-start justify-between">
            <span :class="['grid place-items-center w-11 h-11 rounded-2xl', d.iconBg]">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.7" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" :d="d.icon" /></svg>
            </span>
            <span v-if="d.badge" :class="['rounded-full px-2 py-0.5 text-[11px] font-bold', d.badgeCls]">{{ d.badge }}</span>
          </div>
          <div class="relative z-10">
            <p class="text-[17px] sm:text-[18px] font-extrabold leading-tight">{{ d.title }}</p>
            <p :class="['mt-1 text-[12.5px] sm:text-[13px] leading-snug', d.subCls]">{{ d.sub }}</p>
          </div>
          <!-- a soft shape in the corner, so the four read as four different places -->
          <span :class="['pointer-events-none absolute -right-10 -bottom-10 w-24 h-24 rounded-full opacity-15', d.blob]" />
        </NuxtLink>
      </div>

      <!-- My latest shipments, right on the home (from concept B) -->
      <div v-if="recent.length" class="mt-4 rounded-[1.3rem] border border-gray-200 bg-white">
        <div class="flex items-center justify-between px-4 pt-4 pb-2">
          <h2 class="text-[15px] font-bold text-gray-900">{{ t.myShipments }}</h2>
          <NuxtLink to="/app/orders" class="text-[13px] font-semibold text-primary-600" @click="trackEvent('home_click', { door: 'orders_all' })">{{ t.seeAll }} →</NuxtLink>
        </div>
        <NuxtLink v-for="o in recent" :key="o.id" :to="`/app/orders/${o.id}`" class="flex items-center gap-3 px-4 py-3 border-t border-gray-100 hover:bg-gray-50" @click="trackEvent('home_click', { door: 'order' })">
          <div class="min-w-0 flex-1">
            <p class="text-[14px] font-semibold text-gray-900">#{{ o.order_number }}</p>
            <p class="text-[12px] text-gray-500">{{ o.items_count ?? o.items?.length ?? 0 }} {{ (o.items_count ?? o.items?.length ?? 0) === 1 ? t.package : t.packages }}</p>
          </div>
          <span :class="['rounded-full px-2.5 py-1 text-[11.5px] font-semibold', getCustomerStatus(o).badge]">{{ getCustomerStatus(o).label }}</span>
        </NuxtLink>
      </div>

      <!-- The rest, quietly -->
      <div class="mt-3 grid grid-cols-2 gap-3">
        <NuxtLink v-for="l in more" :key="l.to" :to="l.to" class="rounded-[1.2rem] border border-gray-200 bg-white px-4 py-3 hover:bg-gray-50 transition" @click="trackEvent('home_click', { door: l.key })">
          <p class="text-[14px] font-semibold text-gray-900">{{ l.title }}</p>
          <p class="text-[12px] text-gray-500 leading-snug">{{ l.sub }}</p>
        </NuxtLink>
      </div>
      <div class="mt-4 flex justify-center"><TutorialVideoButton loom-id="46437a61757f41aea84c37842cb3f805" /></div>
    </div>
  </div>
</template>

<script setup>
// The logged-in home — "Cuatro caminos" (Alex 2026-12-22: the four places we want people to go — create a shipment, AI search,
// personal shopping, my shipments — felt secondary; AI search use dropped). Four equal doors, the latest shipments (from concept B),
// the address as one line. Each door is counted (home_click) to see which ones people use.
import { trackEvent } from '~/utils/track'

definePageMeta({
  layout: 'app',
  middleware: ['auth', 'customer', 'complete-profile'],
  minimalNav: true, // the four doors are the navigation: the top bar keeps only logo, language and account
})
useHead({ title: 'Boxly — Tu casillero' })

const user = useUser()
const { $customFetch } = useNuxtApp()
// the customer-facing status, as on Mis envíos (not the warehouse's own steps)
const { getCustomerStatus } = useOrderStatus()
const { t: createTranslations } = useLanguage()
const t = createTranslations({
  hello: { es: 'Hola', en: 'Hi' },
  today: { es: '¿Qué quieres hacer hoy?', en: 'What would you like to do today?' },
  create: { es: 'Crear envío', en: 'Create shipment' },
  createSub: { es: '¿Ya compraste? Registra tus paquetes.', en: 'Already bought? Register your packages.' },
  ai: { es: 'Buscar con IA', en: 'Search with AI' },
  aiSub: { es: 'Dinos qué quieres y lo buscamos en tiendas de EE. UU.', en: 'Tell us what you want and we find it in US stores.' },
  isNew: { es: 'Nuevo', en: 'New' },
  personal: { es: 'Personal shopping', en: 'Personal shopping' }, // the term people in Mexico know for the service (Alex 2026-12-22)
  personalSub: { es: 'Una shopper compra por ti en San Diego.', en: 'A shopper buys for you in San Diego.' },
  orders: { es: 'Mis envíos', en: 'My shipments' },
  ordersSub: { es: 'Dónde están tus paquetes y tus cajas.', en: 'Where your packages and boxes are.' },
  onTheWay: { es: 'en camino', en: 'on the way' },
  myShipments: { es: 'Mis envíos', en: 'My shipments' },
  seeAll: { es: 'Ver todos', en: 'See all' },
  package: { es: 'paquete', en: 'package' },
  packages: { es: 'paquetes', en: 'packages' },
  address: { es: 'Tu dirección en EE. UU.', en: 'Your US address' },
  copy: { es: 'Copiar', en: 'Copy' },
  copied: { es: '¡Copiado!', en: 'Copied!' },
  casillero: { es: 'Entrega en San Diego', en: 'Delivery in San Diego' },
  casilleroSub: { es: 'Tu casillero y cómo enviarnos tus compras', en: 'Your mailbox and how to send us your purchases' },
  pricing: { es: 'Precios', en: 'Pricing' },
  pricingSub: { es: 'Tamaños de caja y tarifas', en: 'Box sizes and rates' },
})
const firstName = computed(() => (user.value?.name || '').trim().split(/\s+/)[0] || '')

const ICONS = {
  pin: 'M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z',
  boxPlus: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v5m-8-1L4 7m8 4v10M4 7v10l8 4m6-5v6m-3-3h6',
  sparkle: 'M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z',
  bag: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z',
  list: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
}

// the latest shipments (the list) and how many are still on their way (the badge on "Mis envíos")
const orders = ref([])
const recent = computed(() => orders.value.slice(0, 3))
const openCount = computed(() => orders.value.filter((o) => !['paid', 'cancelled', 'delivered', 'shipped'].includes(o.status)).length)
onMounted(async () => {
  try { orders.value = (await $customFetch('/orders'))?.data?.data || [] } catch {}
})

const doors = computed(() => [
  { key: 'create', to: '/app/orders/create', title: t.value.create, sub: t.value.createSub, icon: ICONS.boxPlus,
    card: 'bg-primary-600 text-white', iconBg: 'bg-white/15 text-white', subCls: 'text-white/85', blob: 'bg-white' },
  { key: 'ai_search', to: '/app/search', title: t.value.ai, sub: t.value.aiSub, icon: ICONS.sparkle,
    card: 'bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white', iconBg: 'bg-white/15 text-white', subCls: 'text-white/85', blob: 'bg-white', badge: t.value.isNew, badgeCls: 'bg-white text-violet-700' },
  { key: 'personal_shopping', to: '/in-person', title: t.value.personal, sub: t.value.personalSub, icon: ICONS.bag,
    card: 'bg-amber-50 text-amber-950 border border-amber-100', iconBg: 'bg-amber-100 text-amber-700', subCls: 'text-amber-900/70', blob: 'bg-amber-300' },
  { key: 'orders', to: '/app/orders', title: t.value.orders, sub: t.value.ordersSub, icon: ICONS.list,
    card: 'bg-white text-gray-900 border border-gray-200', iconBg: 'bg-primary-50 text-primary-600', subCls: 'text-gray-500', blob: 'bg-primary-200',
    badge: openCount.value ? `${openCount.value} ${t.value.onTheWay}` : null, badgeCls: 'bg-primary-50 text-primary-700' },
])

const more = computed(() => [
  { key: 'casillero', to: '/app/casillero?from=/app', title: t.value.casillero, sub: t.value.casilleroSub },
  { key: 'pricing', to: '/app/pricing', title: t.value.pricing, sub: t.value.pricingSub },
])

const addressCopied = ref(false)
async function copyUsAddress() {
  trackEvent('home_click', { door: 'address_copy' })
  // the button says "Copiar": only the address (Alex 2026-11-18: the name line was being copied too)
  const text = '157 Virginia Ave Suite 835\nSan Ysidro, CA 92173'
  try {
    await navigator.clipboard.writeText(text)
    addressCopied.value = true
    setTimeout(() => { addressCopied.value = false }, 2000)
  } catch { /* clipboard blocked — the address is on screen to copy by hand */ }
}
</script>
