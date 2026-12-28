<template><GuideArticle :content="content" /></template>

<script setup>
import GuideArticle from '~/components/Landing/GuideArticle.vue'
definePageMeta({ layout: 'default' })

const content = {
  lang: 'en', path: '/us-package-forwarding-to-mexico', published: '2026-12-28', modified: '2026-12-28',
  seoTitle: 'US package forwarding to Mexico from San Diego | Boxly',
  description: 'How to shop US stores and receive in Mexico: forwarding options, flat prices per box, delivery times, and when a San Diego address makes sense.',
  title: 'US package forwarding to Mexico from San Diego',
  updatedLabel: 'Updated', updated: 'December 28, 2026',
  answer: 'When a US store does not ship to Mexico, a package forwarder gives you a US address: the store ships there and the forwarder sends it on. Boxly does this from San Diego, California. It receives your orders from different stores, combines them into one box and ships it to your home in Mexico, for a flat price per box size instead of a charge per item.',
  waysTitle: 'Ways to get US purchases to Mexico',
  waysHead: ['Option', 'How you pay', 'When it makes sense'],
  ways: [
    ['Direct shipping from the store', 'Whatever the store charges', 'The store ships to Mexico and you are buying one thing'],
    ['Forwarder that charges by weight', 'Weight or volume of each shipment', 'One small, light package'],
    ['Flat-price box (Boxly)', 'Once, by box size', 'Several orders from several stores in one shipment'],
    ['Assisted purchase (Boxly)', 'Product + 15% fee + the box', 'Your card is declined by the store, or you want someone to buy for you'],
    ['Personal shopper in San Diego (Boxly)', 'By reservation', 'You want outlet and in-store shopping without crossing the border'],
  ],
  priceTitle: 'What does a Boxly box cost?',
  priceIntro: 'These are the list prices per box. If you buy yourself and use the Boxly address, you pay only for the box, with no commission.',
  priceHead: ['Box', 'Price', 'Size'],
  boxNames: { S: 'Small box', M: 'Medium box', L: 'Large box', XL: 'Extra large box' },
  priceNote: 'The final size is confirmed once all your packages arrive and are packed at the warehouse. You pay when the box is ready and the amount is confirmed.',
  stepsTitle: 'How it works, step by step',
  steps: [
    'Create a free account and get your address in San Diego, California.',
    'Shop at US stores and use it as the shipping address.',
    'Register your packages. Each one can be stored for 60 calendar days from the day it is received.',
    'Boxly packs everything into one box and confirms the price.',
    'You pay, and the box goes to your home in Mexico with a tracking number.',
  ],
  fitTitle: 'Is Boxly right for you?',
  yesTitle: 'Yes, if:',
  yes: ['You shop at several stores and want to pay for one shipment.', 'You are bringing clothes, shoes, bags, cosmetics or other things that pack well.', 'You want to know the price per box before you buy.', 'You live in Mexico and want support in Spanish or English.'],
  noTitle: 'Probably not, if:',
  no: ['You are bringing one small, light item: a forwarder that charges by weight may be cheaper.', 'You need it today or tomorrow.', 'You need a Mexican tax invoice (CFDI): Boxly is a US company and issues a commercial receipt.', 'You need an insurance policy included: the service does not include one by default.'],
  faqTitle: 'Frequently asked questions',
  faqs: [
    { q: 'How long does a box take from San Diego to Mexico?', a: 'By ground with Paquetexpress, the estimate is 4 to 5 business days from when the carrier receives your box. Receiving, packing and the border crossing come before that. Customs inspections or congestion can change the time.' },
    { q: 'Which carriers does Boxly use?', a: 'Paquetexpress by ground. FedEx, Estafeta or DHL by air, depending on availability and destination.' },
    { q: 'Can I combine orders from several stores?', a: 'Yes. Boxly receives the packages from each store and consolidates them into one box, and you pay for shipping once.' },
    { q: 'What if a US store declines my card?', a: 'Use assisted purchase: send the link, Boxly buys it for you, and you pay the product plus a 15% fee, plus the box.' },
    { q: 'Which products should I ask about first?', a: 'Perfumes, liquids, aerosols, batteries, food, supplements and other restricted products. Boxly does not accept illegal goods, weapons, explosives or cash.' },
  ],
  cta: 'Create free account',
  links: [{ to: '/precios', label: 'See prices' }, { to: '/expats', label: 'For expats in Mexico' }],
}
</script>
