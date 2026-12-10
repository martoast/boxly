<template>
  <section class="py-16 md:py-24 bg-gray-50" id="box-pricing">
    <div class="max-w-6xl mx-auto px-5 sm:px-6 lg:px-8">
      <!-- Header -->
      <div class="text-center max-w-2xl mx-auto">
        <h2 class="text-4xl sm:text-5xl font-semibold tracking-tight text-gray-900">{{ t.pricingTitle }}</h2>
        <p class="mt-3 text-lg sm:text-xl text-gray-500">{{ t.pricingSubtitle }}</p>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5 text-[13px] text-gray-500">
          <span v-for="tr in TRUST" :key="tr.key" class="inline-flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5 shrink-0 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" :d="ICON_CHECK" /></svg>
            {{ t[tr.key] }}
          </span>
        </div>
      </div>

      <!-- Pricing cards -->
      <div class="mt-12 sm:mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          v-for="box in boxes"
          :key="box.size"
          :class="['relative flex flex-col rounded-3xl bg-white p-6 transition-shadow duration-200', box.popular ? 'ring-1 ring-gray-900/10 shadow-md' : 'ring-1 ring-gray-900/5 shadow-sm hover:shadow-md']"
        >
          <div class="flex items-center justify-between h-5">
            <p class="text-[17px] font-semibold text-gray-900">{{ t.boxLabel }} {{ box.size }}</p>
            <span v-if="box.popular" class="text-[10.5px] font-semibold uppercase tracking-wide text-primary-600">{{ t.popularBadge }}</span>
            <span v-else-if="box.bestValue" class="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-700">{{ t.bestValueBadge }}</span>
          </div>

          <!-- price — FIXED per box size -->
          <div class="mt-5">
            <p class="text-[11.5px] text-gray-500">{{ t.boxPrice }}</p>
            <p class="mt-1 text-[30px] font-semibold tracking-tight text-gray-900 leading-none">${{ box.price.toLocaleString('en-US') }}<span class="text-[13px] font-medium text-gray-500 ml-1">MXN</span></p>
            <p class="mt-1.5 text-[12.5px] text-gray-500">≈ ${{ box.perItem }} {{ t.perItem }}</p>
          </div>

          <!-- capacity — approximate examples of what fits -->
          <div class="mt-5 border-t border-gray-100 pt-4">
            <p class="text-[11px] text-gray-500 mb-2.5">{{ t.fits }}</p>
            <ul class="space-y-2.5 text-[13.5px]">
              <li class="flex items-center justify-between"><span class="text-gray-500">{{ t.garments }}</span><span class="font-medium text-gray-900">~{{ box.tees }}</span></li>
              <li class="flex items-center justify-between"><span class="text-gray-500">{{ t.bulky }}</span><span class="font-medium text-gray-900">~{{ box.bulky }}</span></li>
              <li class="flex items-center justify-between"><span class="text-gray-500">{{ t.pairs }}</span><span class="font-medium text-gray-900">~{{ box.pairs }}</span></li>
              <li class="flex items-center justify-between"><span class="text-gray-500">{{ t.maxWeight }}</span><span class="font-medium text-gray-900">{{ box.weightLimit }} kg</span></li>
            </ul>
          </div>

          <div class="mt-auto pt-6">
            <NuxtLink :to="ctaLink" class="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-full text-[14px] font-semibold transition-colors active:scale-[.98]" :class="box.popular ? 'bg-primary-600 hover:bg-primary-700 text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-900'">
              {{ t.choose }}
            </NuxtLink>
            <button @click="specsOpen[box.size] = !specsOpen[box.size]" class="mt-3 w-full text-[12px] text-gray-500 hover:text-gray-700 transition-colors">
              {{ specsOpen[box.size] ? box.dims : t.seeDimensions }}
            </button>
          </div>
        </div>
      </div>

      <!-- Consolidated key facts — clean value points + one clarity line -->
      <div class="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] font-medium text-gray-700">
        <span v-for="f in FACTS" :key="f" class="inline-flex items-center gap-1.5">
          <svg class="w-4 h-4 text-emerald-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" /></svg>
          {{ t[f] }}
        </span>
      </div>
      <p class="mt-3 text-center text-[12px] text-gray-500 max-w-lg mx-auto">{{ t.approxNote }}</p>

      <!-- which box: tap what you have, watch it fill -->
      <div id="que-caja" class="mt-12">
        <BoxEstimator :cta-link="ctaLink" />
      </div>

      <!-- Main CTA -->
      <div class="mt-8 text-center">
        <NuxtLink
          :to="ctaLink"
          class="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-[15px] font-semibold transition-colors active:scale-[.98]"
        >
          {{ t.ctaButton }}
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive } from "vue";
import { boxCapacity } from "~/utils/boxEstimate";

const props = defineProps({
  ctaLink: {
    type: String,
    default: "/register",
  },
});

const { t: createTranslations, language } = useLanguage();

const ICON_CHECK = "M5 13l4 4L19 7";

const TRUST = [
  { key: "trustNoVpn" },
  { key: "trustNoCard" },
  { key: "trustPayWhenReady" },
  { key: "plane" },
];

// The three things that matter, as clean value points (replaces the disclaimer paragraphs).
const FACTS = ["factPrice", "factShipping", "factConsolidate"];

// Box data. Capacity (playeras / sudaderas / tenis, weight, dimensions) comes from utils/boxEstimate — the AI search's own box
// model — so these cards and the estimator below never disagree (Alex 2026-12-10: "XL ~100 prendas" was read as 100 of
// anything). The PRICE is not here: it comes from Stripe via useBoxPrices() so a price change goes live without a deploy.
const BOXES = [
  { size: "S" },
  { size: "M", popular: true },
  { size: "L" },
  { size: "XL", bestValue: true },
].map((b) => {
  const c = boxCapacity(b.size);
  return { ...b, ...c, weightLimit: c.maxKg };
});

const { prices: boxPrices, load: loadBoxPrices } = useBoxPrices();
onMounted(() => { loadBoxPrices(); });

// "per item" is derived from the live price so it can never contradict it.
const boxes = computed(() => BOXES.map((b) => {
  const price = boxPrices.value[b.size];
  return { ...b, price, perItem: Math.round(price / b.tees) };
}));
const specsOpen = reactive({});

// Translations
const translations = {
  pricingTitle: {
    es: "Cajas y tarifas",
    en: "Boxes & pricing",
  },
  pricingSubtitle: {
    es: "Una caja. Un envío. Precio fijo por tamaño, sin costos ocultos.",
    en: "One box. One shipment. Flat price by size, no hidden fees.",
  },
  trustNoVpn: { es: "Sin VPN", en: "No VPN" },
  trustNoCard: { es: "Sin tarjeta americana", en: "No US card" },
  trustPayWhenReady: { es: "Pagas cuando tu caja está lista", en: "Pay when your box is ready" },
  plane: { es: "Envío terrestre con Paquetexpress", en: "Ground shipping with Paquetexpress" },
  boxLabel: { es: "Caja", en: "Box" },
  boxPrice: { es: "Precio de la caja", en: "Box price" },
  perItem: { es: "por playera", en: "per T-shirt" },
  fits: { es: "Cuánto le cabe (aprox.)", en: "About what fits" },
  garments: { es: "Playeras", en: "T-shirts" },
  bulky: { es: "Sudaderas o jeans", en: "Hoodies or jeans" },
  pairs: { es: "Pares de tenis (en caja)", en: "Sneaker pairs (boxed)" },
  maxWeight: { es: "Peso máximo", en: "Max weight" },
  choose: { es: "Elegir", en: "Choose" },
  seeDimensions: { es: "Ver medidas", en: "See dimensions" },
  popularBadge: { es: "Más popular", en: "Most popular" },
  bestValueBadge: { es: "Mejor valor", en: "Best value" },
  factPrice: { es: "Precio fijo, sin costos ocultos", en: "Flat price, no hidden fees" },
  factShipping: { es: "Envío terrestre a todo México incluido", en: "Ground shipping across Mexico included" },
  factConsolidate: { es: "Consolida hasta 60 días", en: "Consolidate for up to 60 days" },
  approxNote: {
    es: "Las cantidades son aproximadas — el límite de cada caja es por volumen o peso, lo que se alcance primero.",
    en: "Quantities are approximate — each box's limit is by volume or weight, whichever fills first.",
  },
  ctaButton: { es: "Empezar ahora", en: "Start now" },
};

const t = createTranslations(translations);
</script>
