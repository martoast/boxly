<template><GuideArticle :content="content" /></template>

<script setup>
import GuideArticle from '~/components/Landing/GuideArticle.vue'
definePageMeta({ layout: 'default' })

const content = {
  lang: 'es', path: '/comprar-en-estados-unidos-desde-mexico', published: '2026-12-28', modified: '2026-12-28',
  seoTitle: 'Cómo comprar en Estados Unidos y recibir en México | Boxly',
  description: 'Guía para comprar en tiendas de EE. UU. que no envían a México: opciones, precios por caja, tiempos y cuándo conviene un casillero en San Diego.',
  title: 'Cómo comprar en Estados Unidos y recibir en México',
  updatedLabel: 'Actualizado el', updated: '28 de diciembre de 2026',
  answer: 'Si una tienda de Estados Unidos no envía a México, necesitas una dirección allá: un casillero. Compras en línea, la tienda manda el paquete a esa dirección y el casillero te lo reenvía. Boxly hace esto desde San Diego, California: recibe tus compras de distintas tiendas, las junta en una sola caja y la envía a tu casa en México. Cobra un precio fijo por tamaño de caja, no por cada producto.',
  waysTitle: 'Formas de traer tus compras de Estados Unidos',
  waysHead: ['Opción', 'Cómo se paga', 'Cuándo conviene'],
  ways: [
    ['Envío directo de la tienda', 'Lo que cobre la tienda', 'La tienda sí envía a México y compras una sola cosa'],
    ['Casillero que cobra por peso', 'Por peso o volumen de cada envío', 'Un paquete pequeño y ligero'],
    ['Casillero con caja a precio fijo (Boxly)', 'Una vez, por tamaño de caja', 'Varias compras de varias tiendas en un solo envío'],
    ['Compra asistida (Boxly)', 'Producto + 15% de comisión + la caja', 'Tu tarjeta no pasa en la tienda o prefieres que compren por ti'],
    ['Personal shopper en San Diego (Boxly)', 'Según la reservación', 'Quieres comprar en outlets y tiendas físicas sin cruzar'],
  ],
  priceTitle: '¿Cuánto cuesta enviar una caja con Boxly?',
  priceIntro: 'Estos son los precios de lista por caja. Si compras tú mismo y usas la dirección de Boxly, pagas solo la caja, sin comisión.',
  priceHead: ['Caja', 'Precio', 'Medidas'],
  boxNames: { S: 'Caja Chica', M: 'Caja Mediana', L: 'Caja Grande', XL: 'Caja Extra grande' },
  priceNote: 'El tamaño final se confirma cuando llegan todos tus paquetes y se acomodan en la bodega. Pagas cuando tu caja está lista y el importe está confirmado.',
  stepsTitle: 'Cómo funciona, paso a paso',
  steps: [
    'Crea tu cuenta gratis y recibe tu dirección en San Diego, California.',
    'Compra en las tiendas de Estados Unidos y pon esa dirección como dirección de envío.',
    'Registra tus paquetes. Tienes 60 días naturales de almacenamiento por paquete desde que se recibe.',
    'Boxly junta tus paquetes en una caja y te confirma el precio.',
    'Pagas y la caja sale a tu domicilio en México con guía de seguimiento.',
  ],
  fitTitle: '¿Te conviene Boxly?',
  yesTitle: 'Sí, si:',
  yes: ['Compras en varias tiendas y quieres pagar un solo envío.', 'Traes ropa, tenis, bolsas, cosméticos u otras cosas que se acomodan bien en una caja.', 'Prefieres saber el precio por caja antes de comprar.', 'Quieres atención en español por WhatsApp.'],
  noTitle: 'Probablemente no, si:',
  no: ['Solo vas a traer una cosa pequeña y ligera: un casillero que cobra por peso puede salir más barato.', 'Necesitas que llegue hoy o mañana.', 'Necesitas CFDI: Boxly es una empresa de Estados Unidos y entrega un comprobante comercial.', 'Necesitas una póliza de seguro incluida: el servicio no la incluye por defecto.'],
  faqTitle: 'Preguntas frecuentes',
  faqs: [
    { q: '¿Cuánto tarda en llegar una caja de San Diego a México?', a: 'Por tierra con Paquetexpress, la entrega estimada es de 4 a 5 días hábiles desde que la paquetería recibe tu caja. Antes de eso están la recepción, la preparación y el cruce. Las revisiones de aduana o la saturación pueden cambiar el tiempo.' },
    { q: '¿Con qué paqueterías envía Boxly?', a: 'Por tierra, con Paquetexpress. Por aire, con FedEx, Estafeta o DHL, según disponibilidad y destino.' },
    { q: '¿Puedo juntar compras de varias tiendas en un envío?', a: 'Sí. Boxly recibe los paquetes de cada tienda y los consolida en una sola caja, y pagas el envío una vez.' },
    { q: '¿Qué hago si mi tarjeta mexicana no pasa en una tienda de Estados Unidos?', a: 'Puedes usar la compra asistida: mandas el enlace, Boxly compra por ti y pagas el producto más 15% de comisión, además de la caja.' },
    { q: '¿Qué productos debo consultar antes?', a: 'Perfumes, líquidos, aerosoles, baterías, alimentos, suplementos y otros productos con restricciones. Boxly no acepta mercancía ilegal, armas, explosivos ni dinero en efectivo.' },
  ],
  cta: 'Crear cuenta gratis',
  links: [{ to: '/caja', label: '¿Qué caja necesito?' }, { to: '/precios', label: 'Ver precios' }, { to: '/how-it-works/in-person', label: 'Personal shopping' }],
}
</script>
