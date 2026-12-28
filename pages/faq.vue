<!-- pages/faq.vue -->
<template>
    <main class="overflow-hidden">
      <!-- FAQ Section Component -->
      <FAQSection />
  
      <!-- CTA Footer -->
      <CTAFooter />
  
      <!-- Footer -->
      <FooterSection />
    </main>
  </template>
  
  <script setup>
  import FAQSection from "~/components/Landing/FAQSection.vue";
  import FooterSection from "~/components/Landing/FooterSection.vue";
  import CTAFooter from "~/components/Landing/CTAFooter.vue";
  
  // Page meta
  useHead({
    title: 'Preguntas frecuentes: envíos de Estados Unidos a México | Boxly',
    meta: [
      {
        name: 'description',
        content: 'Tiempos, pagos, almacenamiento de 60 días, paqueterías, seguro y productos restringidos al traer tus compras de Estados Unidos a México con Boxly.'
      }
    ]
  })
  </script>