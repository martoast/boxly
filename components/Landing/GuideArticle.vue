<template>
  <main class="bg-white">
    <article class="max-w-3xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-12">
      <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight text-gray-900">{{ c.title }}</h1>
      <p class="mt-2 text-sm text-gray-500">{{ c.updatedLabel }} <time :datetime="c.modified">{{ c.updated }}</time></p>
      <p class="mt-6 text-lg leading-relaxed text-gray-800">{{ c.answer }}</p>

      <section class="mt-10">
        <h2 class="text-2xl font-bold text-gray-900">{{ c.waysTitle }}</h2>
        <div class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[560px] text-[15px] text-left">
            <thead><tr class="border-b border-gray-300 text-gray-500"><th v-for="h in c.waysHead" :key="h" class="py-2 pr-4 font-medium">{{ h }}</th></tr></thead>
            <tbody>
              <tr v-for="r in c.ways" :key="r[0]" class="border-b border-gray-100 align-top">
                <th scope="row" class="py-3 pr-4 font-semibold text-gray-900">{{ r[0] }}</th>
                <td v-for="(x, i) in r.slice(1)" :key="i" class="py-3 pr-4 text-gray-700">{{ x }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="mt-10">
        <h2 class="text-2xl font-bold text-gray-900">{{ c.priceTitle }}</h2>
        <p class="mt-3 text-gray-700 leading-relaxed">{{ c.priceIntro }}</p>
        <div class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[480px] text-[15px] text-left">
            <thead><tr class="border-b border-gray-300 text-gray-500"><th v-for="h in c.priceHead" :key="h" class="py-2 pr-4 font-medium">{{ h }}</th></tr></thead>
            <tbody>
              <tr v-for="b in boxes" :key="b.key" class="border-b border-gray-100">
                <th scope="row" class="py-3 pr-4 font-semibold text-gray-900">{{ c.boxNames[b.key] }}</th>
                <td class="py-3 pr-4 tabular-nums text-gray-900">{{ b.price }}</td>
                <td class="py-3 pr-4 text-gray-700">{{ b.dims }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="mt-3 text-gray-700 leading-relaxed">{{ c.priceNote }}</p>
      </section>

      <section class="mt-10">
        <h2 class="text-2xl font-bold text-gray-900">{{ c.stepsTitle }}</h2>
        <ol class="mt-3 list-decimal pl-6 space-y-2 text-gray-700 leading-relaxed"><li v-for="s in c.steps" :key="s">{{ s }}</li></ol>
      </section>

      <section class="mt-10">
        <h2 class="text-2xl font-bold text-gray-900">{{ c.fitTitle }}</h2>
        <h3 class="mt-4 font-semibold text-gray-900">{{ c.yesTitle }}</h3>
        <ul class="mt-2 list-disc pl-6 space-y-1 text-gray-700 leading-relaxed"><li v-for="s in c.yes" :key="s">{{ s }}</li></ul>
        <h3 class="mt-4 font-semibold text-gray-900">{{ c.noTitle }}</h3>
        <ul class="mt-2 list-disc pl-6 space-y-1 text-gray-700 leading-relaxed"><li v-for="s in c.no" :key="s">{{ s }}</li></ul>
      </section>

      <section class="mt-10">
        <h2 class="text-2xl font-bold text-gray-900">{{ c.faqTitle }}</h2>
        <div v-for="f in c.faqs" :key="f.q" class="mt-5">
          <h3 class="font-semibold text-gray-900">{{ f.q }}</h3>
          <p class="mt-1 text-gray-700 leading-relaxed">{{ f.a }}</p>
        </div>
      </section>

      <div class="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3">
        <NuxtLink to="/register" class="rounded-full bg-primary-600 hover:bg-primary-700 px-6 py-3 font-semibold text-white">{{ c.cta }}</NuxtLink>
        <NuxtLink v-for="l in c.links" :key="l.to" :to="l.to" class="font-medium text-primary-600 hover:underline">{{ l.label }}</NuxtLink>
      </div>
    </article>
    <FooterSection />
  </main>
</template>

<script setup>
// A guide that answers one question a shopper asks a search engine or an AI assistant, in the first paragraph, with the prices,
// limits and "when it is not for you" in plain text (Alex 2026-12-28: "strong suggestion from chatgpt"). Text comes from the page.
import FooterSection from '~/components/Landing/FooterSection.vue'
import { boxCapacity } from '~/utils/boxEstimate'
import { SITE, articleLd, boxServiceLd, faqLd, ldScript } from '~/utils/seo'

const props = defineProps({ content: { type: Object, required: true } })
const c = props.content

const { prices, load } = useBoxPrices()
await load()
const boxes = computed(() => ['S', 'M', 'L', 'XL'].map((key) => ({ key, price: `$${Number(prices.value[key]).toLocaleString('en-US')} MXN`, dims: boxCapacity(key)?.dims })))

useSeoMeta({ title: c.seoTitle, description: c.description, ogTitle: c.seoTitle, ogDescription: c.description, ogType: 'article', ogUrl: `${SITE}${c.path}`, ogLocale: c.lang === 'es' ? 'es_MX' : 'en_US' })
useHead({
  htmlAttrs: { lang: c.lang },
  link: [
    { rel: 'alternate', hreflang: 'es', href: `${SITE}/comprar-en-estados-unidos-desde-mexico` },
    { rel: 'alternate', hreflang: 'en', href: `${SITE}/us-package-forwarding-to-mexico` },
  ],
  script: [
    ldScript('ld-article', articleLd({ title: c.title, description: c.description, path: c.path, lang: c.lang, published: c.published, modified: c.modified })),
    ldScript('ld-service', boxServiceLd(prices.value, c.boxNames)),
    ldScript('ld-faq', faqLd(c.faqs)),
  ],
})
</script>
