<template>
  <div class="rounded-3xl bg-white ring-1 ring-gray-900/5 shadow-sm p-4 sm:p-8">
    <div class="text-center max-w-xl mx-auto">
      <h3 class="text-2xl sm:text-3xl font-semibold tracking-tight text-gray-900">{{ t.title }}</h3>
      <p class="mt-2 text-[15px] text-gray-500">{{ t.subtitle }}</p>
    </div>

    <div class="mt-5 sm:mt-8 grid grid-cols-1 lg:grid-cols-2 lg:grid-rows-[auto_1fr] gap-5 lg:gap-x-10 lg:gap-y-5 items-start">
      <!-- 1. say it -->
      <form class="lg:col-start-1 lg:row-start-1" @submit.prevent="ask()">
        <div class="rounded-2xl ring-1 ring-gray-300 focus-within:ring-2 focus-within:ring-primary-500 bg-white">
          <textarea
            v-model="text"
            rows="2"
            maxlength="400"
            enterkeyhint="go"
            :placeholder="lines.length ? t.more : t.placeholder"
            class="block w-full resize-none rounded-2xl border-0 bg-transparent px-4 pt-3 pb-1 text-[16px] leading-snug text-gray-900 placeholder:text-gray-400 focus:ring-0 focus:outline-none"
            @keydown.enter.exact.prevent="ask()"
          />
          <div class="flex justify-end px-2 pb-2">
            <button type="submit" :disabled="busy || !text.trim()" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary-600 text-white text-[14px] font-semibold disabled:opacity-40 active:scale-[.98] transition">
              <svg v-if="busy" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3" stroke-opacity=".3" /><path d="M21 12a9 9 0 00-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>
              {{ busy ? t.busy : (lines.length ? t.add : t.go) }}
            </button>
          </div>
        </div>
        <!-- one tap to start -->
        <div v-if="!lines.length" class="mt-3 -mx-4 px-4 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto sm:flex-wrap no-scrollbar">
          <button v-for="ex in examples" :key="ex" type="button" class="shrink-0 px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-[13px] text-gray-700 whitespace-nowrap" :disabled="busy" @click="ask(ex)">{{ ex }}</button>
        </div>
        <p v-if="error" class="mt-2 text-[13px] text-red-600">{{ error }}</p>
      </form>

      <!-- 2. the box, filling up -->
      <div ref="boxEl" class="lg:col-start-2 lg:row-start-1 lg:row-span-2 scroll-mt-24">
        <div class="flex justify-center gap-1.5">
          <button
            v-for="b in tabs"
            :key="b.key"
            type="button"
            class="relative px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-colors"
            :class="b.key === est.box.key ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
            @click="view = b.key === est.fit.key ? null : b.key"
          >
            {{ b.short }}
            <span v-if="b.key === est.fit.key && est.units" class="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white" />
          </button>
        </div>

        <svg viewBox="0 24 320 276" class="w-full max-w-[380px] h-[210px] sm:h-[300px] lg:h-[340px] mx-auto mt-1 transition-opacity" :class="busy ? 'animate-pulse' : ''" role="img" :aria-label="`${t.box} ${est.box.key} ${Math.min(est.pct, 999)}%`">
          <!-- inside walls -->
          <polygon :points="g.back" fill="#b8874f" />
          <polygon :points="g.left" fill="#a87a45" />
          <polygon :points="g.backFlap" fill="#d6a86e" stroke="#b8874f" stroke-width="1" />
          <!-- contents: one colored layer per item, front + right side, then the top of the pile -->
          <g v-for="L in g.layers" :key="L.key">
            <rect :x="g.x0" :y="L.y" :width="g.fw" :height="L.h" :fill="L.color" />
            <polygon :points="L.side" :fill="L.color" />
            <polygon :points="L.side" fill="#000" fill-opacity=".18" />
            <line :x1="g.x0" :x2="g.x0 + g.fw" :y1="L.y" :y2="L.y" stroke="#fff" stroke-opacity=".5" stroke-width="1" />
          </g>
          <template v-if="g.top">
            <polygon :points="g.top" :fill="g.topColor" />
            <polygon :points="g.top" fill="#fff" fill-opacity=".35" />
          </template>
          <!-- outer walls -->
          <polygon :points="g.right" fill="#d9ad74" fill-opacity=".92" />
          <polygon :points="g.rightFlap" fill="#e3b985" stroke="#c8965a" stroke-width="1" />
          <rect :x="g.x0" :y="g.y0 - g.fh" :width="g.fw" :height="g.fh" fill="#e7bf8a" fill-opacity=".22" :stroke="est.fits ? '#b8874f' : '#ef4444'" :stroke-width="est.fits ? 1.5 : 2.5" :stroke-dasharray="est.fits ? '' : '6 4'" />
          <!-- tape -->
          <rect :x="g.x0 + g.fw / 2 - 7" :y="g.y0 - g.fh" width="14" :height="g.fh * 0.22" fill="#c8965a" fill-opacity=".45" />
          <text v-if="!est.units" :x="g.x0 + g.fw / 2" :y="g.y0 - g.fh / 2" text-anchor="middle" class="fill-gray-500 text-[13px] font-medium">{{ t.empty }}</text>
        </svg>
        <!-- the answer -->
        <div class="text-center mt-1">
          <p class="text-[13px] text-gray-500">{{ boxName(est.box) }} · ${{ (price * (est.boxes > 1 ? est.boxes : 1)).toLocaleString('en-US') }} MXN<span v-if="est.boxes > 1"> ({{ est.boxes }} {{ t.boxesWord }})</span></p>
          <p v-if="boxNote" class="mt-0.5 text-[12px] text-gray-400">{{ boxNote }}</p>
          <div class="mt-2 mx-auto max-w-[260px] h-2 rounded-full bg-gray-100 overflow-hidden">
            <div class="h-full rounded-full transition-all duration-300" :class="est.fits ? (est.pct > 85 ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-red-500'" :style="{ width: Math.min(100, est.pct) + '%' }" />
          </div>
          <p class="mt-2 text-[17px] font-semibold" :class="est.fits ? 'text-gray-900' : 'text-red-600'">{{ headline }}</p>
          <p class="mt-0.5 text-[13px] text-gray-500 min-h-[20px]">{{ detail }}</p>
        </div>
        <!-- shoes: with or without their boxes is what decides the size, so each answer says its box and price -->
        <div v-if="shoeChoices" class="mt-4 mx-auto max-w-[380px]" role="group" :aria-label="t.shoeQuestion">
          <p class="text-center text-[15px] font-semibold text-gray-900">{{ t.shoeQuestion }}</p>
          <div class="mt-2 grid grid-cols-2 gap-2">
            <button v-for="c in shoeChoices" :key="c.label" type="button" :aria-pressed="shoeBoxes === c.value" class="rounded-2xl px-3 py-2.5 text-center transition active:scale-[.98]" :class="shoeBoxes === c.value ? 'bg-primary-50 ring-2 ring-primary-600' : 'bg-white ring-1 ring-gray-300 hover:bg-gray-50'" @click="pickShoeBoxes(c.value)">
              <span class="block text-[15px] font-semibold text-gray-900">{{ c.label }}</span>
              <span class="block text-[13px] text-gray-600">{{ c.box }}</span>
              <span v-if="c.cost" class="block text-[13px] font-medium text-gray-900">{{ c.cost }}</span>
            </button>
          </div>
        </div>
        <!-- things no box takes -->
        <div v-if="est.freight.length" class="mt-3 rounded-2xl bg-red-50 px-4 py-3 text-[13px] text-red-700 text-center">
          {{ t.freight }} <span class="font-semibold">{{ est.freight.map((l) => l.name).join(', ') }}</span>.
          <a :href="waLink" target="_blank" rel="noopener" class="underline font-semibold">{{ t.whatsapp }}</a>
        </div>
        <div v-if="lines.length" class="mt-4 flex justify-center">
          <NuxtLink :to="ctaLink" class="inline-flex items-center px-6 py-3 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-[15px] font-semibold transition-colors active:scale-[.98]">
            {{ t.choose }} {{ boxName(est.box) }}
          </NuxtLink>
        </div>
      </div>

      <!-- 3. what it understood — fixed with a tap -->
      <div class="lg:col-start-1 lg:row-start-2">
        <ul v-if="lines.length" class="space-y-1.5">
          <li v-for="(l, i) in lines" :key="i" class="flex items-center gap-2 rounded-xl ring-1 pl-3 pr-1 py-1" :class="l.unboxable ? 'ring-red-100 bg-gray-50' : 'ring-gray-200'">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ background: l.unboxable ? '#d1d5db' : LINE_COLORS[i % LINE_COLORS.length] }" />
            <span class="flex-1 min-w-0 text-[14px] truncate" :class="l.unboxable ? 'text-gray-400' : 'text-gray-800'">{{ l.name }}</span>
            <!-- not in the box, so not counted: tagged, only removable -->
            <span v-if="l.unboxable" class="shrink-0 px-2 py-0.5 rounded-full bg-red-50 text-[11px] font-semibold text-red-600">{{ t.noBox }}</span>
            <template v-else>
              <button type="button" class="w-9 h-9 grid place-items-center rounded-full text-gray-500 hover:bg-gray-100" :aria-label="t.less" @click="bump(i, -1)">−</button>
              <span class="w-7 text-center text-[14px] font-semibold tabular-nums">{{ l.quantity }}</span>
              <button type="button" class="w-9 h-9 grid place-items-center rounded-full text-gray-500 hover:bg-gray-100" :aria-label="t.plus" @click="bump(i, 1)">+</button>
            </template>
            <button type="button" class="w-9 h-9 grid place-items-center rounded-full text-gray-400 hover:bg-gray-100" :aria-label="t.remove" @click="removeLine(i)">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </li>
        </ul>
        <form v-if="lines.length" class="lg:hidden mt-2 flex items-center gap-2 rounded-xl ring-1 ring-gray-300 focus-within:ring-2 focus-within:ring-primary-500 pl-3 pr-1 py-1" @submit.prevent="ask()">
          <input v-model="text" type="text" maxlength="400" enterkeyhint="go" :placeholder="t.more" class="flex-1 min-w-0 border-0 bg-transparent p-0 py-1.5 text-[16px] text-gray-900 placeholder:text-gray-400 focus:ring-0 focus:outline-none">
          <button type="submit" :disabled="busy || !text.trim()" class="shrink-0 px-3.5 py-1.5 rounded-full bg-primary-600 text-white text-[13px] font-semibold disabled:opacity-40">{{ busy ? t.busy : t.add }}</button>
        </form>
        <div class="mt-3 flex items-center justify-between gap-3 text-[13px]">
          <button type="button" class="font-medium text-primary-600 hover:text-primary-700" @click="showList = !showList">{{ showList ? t.hideList : t.list }}</button>
          <button v-if="lines.length" type="button" class="text-gray-500 hover:text-gray-800" @click="clear">{{ t.clear }}</button>
        </div>
        <!-- for people who would rather not type -->
        <div v-if="showList" class="mt-3 grid grid-cols-2 gap-2">
          <button v-for="it in ESTIMATE_ITEMS" :key="it.key" type="button" class="flex items-center justify-between gap-2 rounded-xl ring-1 ring-gray-200 hover:bg-gray-50 px-3 py-2.5 text-left text-[13px] leading-tight text-gray-800" @click="addTile(it)">
            <span>{{ it[language] || it.es }}</span><span class="text-gray-400 text-[16px] leading-none">+</span>
          </button>
        </div>
        <p class="mt-4 text-[12px] text-gray-500">{{ t.note }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * ¿QUÉ CAJA NECESITO? — say what you are buying, watch the box fill (Alex 2026-12-10: "super simple… with AI where you just say in
 * natural language… think about phones"). /api/box-estimate turns the words into lines; utils/boxEstimate.ts sizes them with the AI
 * search's own box model, so this, the cards and the chat agree. Lines are fixed with − / + / × (no new AI call); the tiles stay
 * behind "elegir de la lista" for people who would rather not type. The box is drawn to each size's real proportions at one scale.
 */
import { ESTIMATE_ITEMS, ALL_BOXES, SHOWN_BOXES, LINE_COLORS, estimateLines, lineFor, saidShoeBoxes } from '~/utils/boxEstimate'
import { trackEvent } from '~/utils/track'

defineProps({ ctaLink: { type: String, default: '/register' } })

const { t: createTranslations, language } = useLanguage()
const t = createTranslations({
  title: { es: '¿Qué caja necesito?', en: 'Which box do I need?' },
  subtitle: { es: 'Escribe lo que vas a comprar y te decimos qué caja necesitas.', en: 'Type what you are buying and we tell you which box you need.' },
  placeholder: { es: 'Ej: 10 playeras, 3 sudaderas, 2 pares de tenis y una mochila', en: 'E.g. 10 T-shirts, 3 hoodies, 2 pairs of sneakers and a backpack' },
  more: { es: 'Agregar algo más…', en: 'Add something else…' },
  go: { es: 'Calcular', en: 'Calculate' },
  add: { es: 'Agregar', en: 'Add' },
  busy: { es: 'Calculando…', en: 'Calculating…' },
  box: { es: 'Caja', en: 'Box' },
  boxesWord: { es: 'cajas', en: 'boxes' },
  empty: { es: 'Vacía', en: 'Empty' },
  full: { es: 'llena', en: 'full' },
  clear: { es: 'Vaciar', en: 'Clear' },
  less: { es: 'Quitar uno', en: 'Remove one' },
  plus: { es: 'Agregar uno', en: 'Add one' },
  remove: { es: 'Quitar', en: 'Remove' },
  list: { es: 'O elige de la lista', en: 'Or pick from the list' },
  hideList: { es: 'Ocultar lista', en: 'Hide list' },
  choose: { es: 'Elegir', en: 'Choose' },
  freight: { es: 'No cabe en ninguna caja:', en: 'Does not fit any box:' },
  noBox: { es: 'No cabe en caja', en: 'No box fits' },
  whatsapp: { es: 'Escríbenos por WhatsApp', en: 'Message us on WhatsApp' },
  shoeQuestion: { es: '¿Quieres incluir las cajas de los zapatos?', en: 'Do you want to include the shoe boxes?' },
  withoutBoxes: { es: 'Sin cajas', en: 'Without boxes' },
  withBoxes: { es: 'Con cajas', en: 'With boxes' },
  error: { es: 'No pudimos calcular, intenta otra vez.', en: 'Could not calculate, try again.' },
  note: { es: 'Estimación aproximada: depende de cómo se empaque. El límite es por volumen o peso, lo que llegue primero.', en: 'Rough estimate: it depends on packing. The limit is volume or weight, whichever comes first.' },
})
const examples = computed(() => (language.value === 'en'
  ? ['8 T-shirts and 2 pairs of sneakers', '5 hoodies and a backpack', '3 perfumes, 6 body mists and 4 candles', '20 jeans and 10 hoodies']
  : ['8 playeras y 2 pares de tenis', '5 sudaderas y una mochila', '3 perfumes, 6 body mist y 4 velas', '20 jeans y 10 sudaderas']))

const { prices, load } = useBoxPrices()
onMounted(() => { load() })

const lines = ref([])
const text = ref('')
const busy = ref(false)
const error = ref('')
const showList = ref(false)
// a size the customer tapped to look at; null = the one that fits. It STAYS while they add or remove things (a customer comparing
// sizes was thrown back to the fitting one on every +1, 2026-12-10): that box just fills, or overflows in red. Only Vaciar resets it.
const view = ref(null)
const boxEl = ref(null)
// with their boxes or not: null = not answered yet (the box shown is without them, how shoes usually ship)
const shoeBoxes = ref(null)

// same thing twice = one line with both quantities
function merge(items) {
  for (const it of items) {
    const same = lines.value.find((l) => l.name.toLowerCase() === it.name.toLowerCase() && l.arch === it.arch)
    if (same) same.quantity = Math.min(500, same.quantity + it.quantity)
    else lines.value.push({ ...it })
  }
}
async function ask(said) {
  const words = String(said ?? text.value).trim()
  if (!words || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const r = await $fetch('/api/box-estimate', { method: 'POST', body: { text: words } })
    if (!r?.items?.length) { trackEvent('estimate_made', { text: words.slice(0, 300), error: 'nothing_understood', source: r?.source }); throw new Error('empty') }
    merge(r.items)
    shoeBoxes.value = saidShoeBoxes(words) ?? shoeBoxes.value
    // Telemetry (Alex 2026-12-19: "track what it responds, to see if it is doing its job right"): what was written, what the
    // estimator understood, and the box it recommends for the whole list now
    const rec = estimateLines(lines.value, null, !!shoeBoxes.value)
    trackEvent('estimate_made', {
      text: words.slice(0, 300), items: r.items.slice(0, 10).map((i) => `${i.quantity}× ${i.name}`), box: rec.box?.key,
      boxes: rec.boxes, pct: Math.min(999, Math.round(rec.pct || 0)), kg: Math.round((rec.kg || 0) * 10) / 10, source: r.source,
    })
    text.value = ''
    // on a phone the box is below the text box: bring it into view
    if (boxEl.value && window.innerWidth < 1024) nextTick(() => boxEl.value.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  } catch (e) {
    if (e?.message !== 'empty') trackEvent('estimate_made', { text: words.slice(0, 300), error: 'failed' })
    error.value = t.value.error
  } finally {
    busy.value = false
  }
}
const bump = (i, n) => { const l = lines.value[i]; l.quantity = Math.max(1, Math.min(500, l.quantity + n)) }
const removeLine = (i) => { lines.value.splice(i, 1) }
const clear = () => { lines.value = []; view.value = null; shoeBoxes.value = null }
const addTile = (it) => merge([lineFor(it[language.value] || it.es, 1, it.arch)])

const est = computed(() => estimateLines(lines.value, view.value, !!shoeBoxes.value))
const shoeChoices = computed(() => (!lines.value.some((l) => l.arch === 'shoes' && !l.unboxable) ? null : [false, true].map((value) => {
  const e = estimateLines(lines.value, null, value), n = e.boxes, cost = (prices.value[e.fit.key] || 0) * n
  return { value, label: value ? t.value.withBoxes : t.value.withoutBoxes, box: n > 1 ? `${n} × ${boxName(e.fit)}` : boxName(e.fit), cost: cost ? `$${cost.toLocaleString('en-US')} MXN` : '' }
})))
const pickShoeBoxes = (value) => { shoeBoxes.value = value; view.value = null; trackEvent('estimate_shoe_boxes', { with_boxes: value, box: est.value.fit.key }) }
const price = computed(() => prices.value[est.value.box.key] || 0)
const boxName = (b) => (isEs.value ? b.es : b.en)
// the four listed sizes, plus the unlisted one (an extended size or the Jumbo) only when this load lands on it
const tabs = computed(() => ALL_BOXES.filter((b) => b.key === est.value.fit.key || SHOWN_BOXES.some((s) => s.key === b.key)))
const boxNote = computed(() => {
  const k = est.value.box.key
  if (k === 'JUMBO') return isEs.value ? 'El doble de larga que la XL (104 × 62 × 53 cm)' : 'Twice as long as the XL (104 × 62 × 53 cm)'
  if (/^E[SML]$/.test(k)) return isEs.value ? `Una ${k.slice(1)} 10 cm más alta` : `A ${k.slice(1)} 10 cm taller`
  return ''
})
const isEs = computed(() => language.value !== 'en')
const waLink = computed(() => `https://wa.me/16195591910?text=${encodeURIComponent(isEs.value ? `Hola! Quiero enviar: ${est.value.freight.map((l) => l.name).join(', ')}` : `Hi! I want to ship: ${est.value.freight.map((l) => l.name).join(', ')}`)}`)

const headline = computed(() => {
  const e = est.value
  if (!e.units) return isEs.value ? 'Caja vacía' : 'Empty box'
  if (e.boxes > 1) return isEs.value ? `Necesitas ~${e.boxes} cajas Jumbo` : `You need ~${e.boxes} Jumbo boxes`
  if (!e.fits) return isEs.value ? `No cabe en la ${boxName(e.box)}` : `Does not fit the ${boxName(e.box)}`
  return `${Math.min(100, e.pct)}% ${t.value.full}`
})
const detail = computed(() => {
  const e = est.value
  if (!e.units) return ''
  if (e.boxes > 1) return isEs.value ? 'O divide tu compra en dos envíos.' : 'Or split it into two shipments.'
  if (!e.fits) return isEs.value ? `Usa la ${boxName(e.fit)}` : `Use the ${boxName(e.fit)}`
  if (e.limitedBy === 'weight' && e.kgPct >= 50) return isEs.value ? `Aquí manda el peso: ~${e.kg} de ${e.box.max_kg} kg` : `Weight is the limit here: ~${e.kg} of ${e.box.max_kg} kg`
  if (e.teesLeft < 1) return isEs.value ? 'Está llena' : 'It is full'
  if (e.teesLeft === 1) return isEs.value ? 'Te cabe ~1 playera más' : 'Room for ~1 more T-shirt'
  return isEs.value ? `Te caben ~${e.teesLeft} playeras más` : `Room for ~${e.teesLeft} more T-shirts`
})

// ── drawing: everything eases toward its target so the pile rises and the box resizes smoothly ──
const target = computed(() => {
  const e = est.value
  // the long side faces us, the short one is the depth
  const o = { l: Math.max(e.box.dims.l, e.box.dims.w), w: Math.min(e.box.dims.l, e.box.dims.w), h: e.box.dims.h, usable: e.box.usable }
  for (const L of e.layers) o['u' + L.key] = L.units
  return o
})
const shown = reactive({ ...target.value })
let raf = 0
function step() {
  let moving = false
  for (const [k, v] of Object.entries(target.value)) {
    const d = v - (shown[k] ?? 0)
    if (Math.abs(d) > 0.002) { shown[k] = (shown[k] ?? 0) + d * 0.2; moving = true } else shown[k] = v
  }
  raf = moving ? requestAnimationFrame(step) : 0
}
watch(target, () => { if (!raf && typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(step) })
onBeforeUnmount(() => { if (raf) cancelAnimationFrame(raf) })

// px per cm: the same for every box (an S looks small next to an XL), shrunk only for one that would not fit the drawing (the Jumbo)
const scale = (l, w) => Math.min(3, 286 / (l + w * 0.5))
const pts = (...p) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const g = computed(() => {
  const S = scale(shown.l, shown.w)
  const fw = shown.l * S, fh = shown.h * S, dx = shown.w * S * 0.5, dy = shown.w * S * 0.3
  const x0 = (320 - fw - dx) / 2 - 6, y0 = 292
  const flap = Math.min(40, fh * 0.28)
  // pile, bottom up; past the rim it keeps rising (to 1.3× the box) so overflow is visible
  const layers = []
  let y = y0
  const cap = y0 - fh * 1.3
  for (const it of est.value.layers) {
    const u = shown['u' + it.key] ?? 0
    if (!(u > 0.001)) continue
    const h = Math.min(y - cap, (u / shown.usable) * fh)
    if (h <= 0) break
    layers.push({ key: it.key, color: it.color, y: y - h, h, side: pts([x0 + fw, y], [x0 + fw + dx, y - dy], [x0 + fw + dx, y - h - dy], [x0 + fw, y - h]) })
    y -= h
  }
  const topY = y
  return {
    x0, y0, fw, fh, layers,
    top: layers.length ? pts([x0, topY], [x0 + dx, topY - dy], [x0 + fw + dx, topY - dy], [x0 + fw, topY]) : null,
    topColor: layers.length ? layers[layers.length - 1].color : '#fff',
    back: pts([x0 + dx, y0 - fh - dy], [x0 + fw + dx, y0 - fh - dy], [x0 + fw + dx, y0 - dy], [x0 + dx, y0 - dy]),
    left: pts([x0, y0 - fh], [x0 + dx, y0 - fh - dy], [x0 + dx, y0 - dy], [x0, y0]),
    right: pts([x0 + fw, y0], [x0 + fw, y0 - fh], [x0 + fw + dx, y0 - fh - dy], [x0 + fw + dx, y0 - dy]),
    backFlap: pts([x0 + dx, y0 - fh - dy], [x0 + fw + dx, y0 - fh - dy], [x0 + fw + dx - 6, y0 - fh - dy - flap], [x0 + dx + 6, y0 - fh - dy - flap]),
    rightFlap: pts([x0 + fw, y0 - fh], [x0 + fw + dx, y0 - fh - dy], [x0 + fw + dx + flap * 0.35, y0 - fh - dy - flap * 0.8], [x0 + fw + flap * 0.35, y0 - fh - flap * 0.8]),
  }
})
</script>

<style scoped>
.no-scrollbar { scrollbar-width: none; }
.no-scrollbar::-webkit-scrollbar { display: none; }
</style>
