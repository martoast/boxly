// What search engines and AI assistants (ChatGPT, Bing, Google) read about Boxly as structured data (schema.org). Only facts the
// site already publishes: these must never promise more than /faq and /terms-of-service. The PO box suite is for account holders,
// so only the city is given here.
export const SITE = 'https://boxly.mx'
const ORG_ID = `${SITE}/#organization`

export const organizationLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': ORG_ID,
  name: 'Boxly',
  url: `${SITE}/`,
  logo: `${SITE}/logo.svg`,
  description: 'Casillero en San Diego, California, para comprar en tiendas de Estados Unidos y recibir en México: Boxly recibe tus paquetes, los junta en una sola caja y la envía a tu casa a precio fijo por tamaño de caja.',
  email: 'contact@boxly.mx',
  telephone: '+1-619-559-1910',
  address: { '@type': 'PostalAddress', addressLocality: 'San Diego', addressRegion: 'CA', addressCountry: 'US' },
  areaServed: { '@type': 'Country', name: 'Mexico' },
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: '+1-619-559-1910', email: 'contact@boxly.mx', availableLanguage: ['es', 'en'] },
  sameAs: [
    'https://www.instagram.com/official_boxly',
    'https://www.tiktok.com/@official_boxly',
    'https://www.facebook.com/profile.php?id=61577411440239',
    'https://www.trustpilot.com/review/boxly.mx',
  ],
})

export const faqLd = (items: Array<{ q: string, a: string }>) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })),
})

/** The box service with each size's price (the same live prices the page shows). */
export const boxServiceLd = (prices: Record<string, number>, names: Record<string, string>) => ({
  '@context': 'https://schema.org',
  '@type': 'Service',
  serviceType: 'Package forwarding and consolidation from the United States to Mexico',
  name: 'Boxly',
  url: `${SITE}/precios`,
  provider: { '@id': ORG_ID },
  areaServed: { '@type': 'Country', name: 'Mexico' },
  offers: Object.keys(names).filter((k) => prices[k] > 0).map((k) => ({ '@type': 'Offer', name: names[k], price: prices[k], priceCurrency: 'MXN', url: `${SITE}/precios` })),
})

export const articleLd = (a: { title: string, description: string, path: string, lang: string, published: string, modified: string }) => ({
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: a.title,
  description: a.description,
  inLanguage: a.lang,
  mainEntityOfPage: `${SITE}${a.path}`,
  datePublished: a.published,
  dateModified: a.modified,
  author: { '@id': ORG_ID },
  publisher: { '@id': ORG_ID },
})

/** One useHead script entry; "<" is escaped so no text can close the tag. */
export const ldScript = (key: string, data: unknown) => ({ key, type: 'application/ld+json', innerHTML: JSON.stringify(data).replace(/</g, '\\u003c') })
