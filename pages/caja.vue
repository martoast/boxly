<template>
  <div class="bg-gray-50 min-h-screen">
    <!-- boxly.mx/caja — the box estimator alone: a short link for WhatsApp and Facebook (Alex 2026-12-10) -->
    <section class="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 sm:pt-12 pb-12">
      <BoxEstimator cta-link="/register" />
      <div class="mt-6 text-center">
        <NuxtLink to="/precios" class="text-[14px] font-medium text-primary-600 hover:text-primary-700">{{ t.prices }}</NuxtLink>
      </div>
    </section>
    <FooterSection />
  </div>
</template>

<script setup>
import FooterSection from '~/components/Landing/FooterSection.vue'

definePageMeta({ layout: 'default' })
const { t: createTranslations } = useLanguage()
const t = createTranslations({ prices: { es: 'Ver precios de las cajas →', en: 'See box prices →' } })

useSeoMeta({
  title: '¿Qué caja necesito? | Boxly',
  description: 'Escribe lo que vas a comprar en Estados Unidos y te decimos qué caja de Boxly necesitas y cuánto cuesta enviarla a México.',
  ogTitle: '¿Qué caja necesito? | Boxly',
  ogDescription: 'Escribe lo que vas a comprar y mira cómo se llena tu caja. Precio fijo por caja, envío a todo México.',
})
</script>
