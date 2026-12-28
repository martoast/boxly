<!-- layouts/default.vue -->
<template>
  <div class="min-h-screen">
    <!-- Landing Pages Navbar (shown on non-auth and non-app pages) -->
    <LandingNavbar v-if="showLandingNavbar" />

    <!-- Top Right Controls (shown on auth pages and when no navbar) -->
    <div
      v-if="!showLandingNavbar"
      class="fixed top-4 right-4 sm:top-5 sm:right-5 z-[1001] flex items-center gap-3"
    >
      <!-- Login Button - Hidden on login/register pages -->
      <NuxtLink
        v-if="!isAuthPage"
        to="/login"
        class="px-4 py-1.5 rounded-full text-sm font-medium border border-gray-300 bg-white text-gray-700 hover:border-primary-500 hover:text-primary-500 transition-all duration-200"
      >
        {{ t.loginButton }}
      </NuxtLink>

      <!-- Language Toggle -->
      <LanguageToggle />
    </div>

    <!-- Page Content -->
    <slot />

    <Toast />
  </div>
</template>
  
<script setup>
import { onMounted, computed } from 'vue'
import LandingNavbar from '~/components/LandingNavbar.vue'
import { SITE, ldScript, organizationLd } from '~/utils/seo'

const route = useRoute()
const { t: createTranslations, initializeLanguage } = useLanguage()
const { captureRefFromUrl, captureAndValidateRef } = useAffiliateRef()

// IMMEDIATELY capture ref from URL on setup (SSR-safe, runs before any navigation)
// This stores the cookie synchronously - no waiting for API validation
captureRefFromUrl()

// Check if we're on login or register page
const isAuthPage = computed(() => {
  return route.path === '/login' || route.path === '/register'
})

// Check if we're on an app page
const isAppPage = computed(() => {
  return route.path.startsWith('/app')
})

// Show landing navbar on landing pages (not auth or app pages)
const showLandingNavbar = computed(() => {
  return !isAuthPage.value && !isAppPage.value
})

const translations = {
  loginButton: {
    es: 'Iniciar Sesión',
    en: 'Login'
  }
}

const t = createTranslations(translations)

// SEO Meta
useSeoMeta({
  title: 'Boxly: compra en Estados Unidos y recibe en México',
  ogTitle: 'Boxly: compra en Estados Unidos y recibe en México',
  description: 'Casillero en San Diego, California. Compra en tiendas de Estados Unidos, juntamos tus paquetes en una sola caja y la enviamos a tu casa en México a precio fijo.',
  ogDescription: 'Casillero en San Diego, California. Compra en tiendas de Estados Unidos, juntamos tus paquetes en una sola caja y la enviamos a tu casa en México a precio fijo.',
  ogImage: 'https://boxly.mx/og-image.png',
  twitterCard: 'summary_large_image',
})

// Every public page says which address is its own (no query, no trailing slash) and who Boxly is (schema.org) — search engines and
// AI assistants had neither (2026-12-28).
useHead({
  link: [{ key: 'canonical', rel: 'canonical', href: () => `${SITE}${route.path === '/' ? '/' : route.path.replace(/\/+$/, '')}` }],
  script: [ldScript('ld-org', organizationLd())],
})

// Resource hints — warm DNS + TLS to the API and the image CDN before
// the user clicks anything that needs them. Big win for Mexico
// connections where the handshake to a SF-based origin can cost
// 200-300ms on first request. preconnect is the strong form (DNS +
// TCP + TLS); dns-prefetch is the cheap fallback for browsers that
// throttle preconnect counts. Both are a no-op once the browser is
// already connected — safe to include on every page.
// NOTE: api.boxly.mx is preconnected ONCE, in nuxt.config, with
// crossorigin="use-credentials" — which is what our API calls actually use
// (credentials: "include"). A second preconnect to the same origin with a
// different crossorigin value does not dedupe; it opens a SECOND connection
// and wastes the handshake it was meant to save. Lighthouse listed both.
//
// The Spaces CDN gets dns-prefetch only. It's the image origin for product
// photos, which the marketing pages never request — Lighthouse flagged the
// preconnect as unused there, and an unused preconnect holds a connection
// open for nothing. dns-prefetch keeps the DNS win at effectively no cost.
useHead({
  link: [
    { rel: 'dns-prefetch', href: 'https://envioscomercialestj.sfo3.digitaloceanspaces.com' },
  ],
})

// Initialize language and validate affiliate ref on client mount
onMounted(() => {
  initializeLanguage()
  // Validate the ref code in background (cookie already set in setup)
  captureAndValidateRef()
})
</script>