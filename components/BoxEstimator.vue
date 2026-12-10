<template>
  <div class="rounded-3xl bg-white ring-1 ring-gray-900/5 shadow-sm p-5 sm:p-8">
    <div class="text-center max-w-xl mx-auto">
      <h3 class="text-2xl sm:text-3xl font-semibold tracking-tight text-gray-900">{{ t.title }}</h3>
      <p class="mt-2 text-[15px] text-gray-500">{{ t.subtitle }}</p>
    </div>

    <div class="mt-6 sm:mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 items-start">
      <!-- the box, filling up -->
      <div class="sticky top-20 z-10 lg:static bg-white rounded-2xl pb-2">
        <div class="flex justify-center gap-1.5">
          <button
            v-for="b in SHOWN_BOXES"
            :key="b.key"
            type="button"
            class="relative px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-colors"
            :class="b.key === est.box.key ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'"
            @click="view = b.key === est.fit.key ? null : b.key"
          >
            {{ b.key }}
            <span v-if="b.key === est.fit.key && est.units" class="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white" />
          </button>
        </div>

        <svg viewBox="0 24 320 276" class="w-full max-w-[380px] h-[200px] sm:h-[300px] lg:h-[340px] mx-auto mt-2" role="img" :aria-label="`${t.box} ${est.box.key} ${Math.min(est.pct, 999)}%`">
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
          <p class="text-[13px] text-gray-500">{{ t.box }} {{ est.box.key }} · ${{ (price * (est.boxes > 1 ? est.boxes : 1)).toLocaleString('en-US') }} MXN<span v-if="est.boxes > 1"> ({{ est.boxes }} {{ t.boxesWord }})</span></p>
          <div class="mt-2 mx-auto max-w-[260px] h-2 rounded-full bg-gray-100 overflow-hidden">
            <div class="h-full rounded-full transition-all duration-300" :class="est.fits ? (est.pct > 85 ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-red-500'" :style="{ width: Math.min(100, est.pct) + '%' }" />
          </div>
          <p class="mt-2 text-[17px] font-semibold" :class="est.fits ? 'text-gray-900' : 'text-red-600'">{{ headline }}</p>
          <p class="mt-0.5 text-[13px] text-gray-500 min-h-[20px]">{{ detail }}</p>
        </div>
      </div>

      <!-- what they have: tap to add -->
      <div>
        <div class="grid grid-cols-2 gap-2">
          <div
            v-for="it in ESTIMATE_ITEMS"
            :key="it.key"
            class="flex items-center rounded-xl ring-1 transition-colors"
            :class="counts[it.key] ? 'ring-gray-300 bg-gray-50' : 'ring-gray-200'"
          >
            <button type="button" class="flex-1 min-w-0 flex items-center gap-2 pl-3 pr-1 py-2.5 text-left" @click="add(it.key, 1)">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ background: it.color }" />
              <span class="text-[13px] leading-tight text-gray-800">{{ it[language] || it.es }}</span>
            </button>
            <template v-if="counts[it.key]">
              <span class="text-[13px] font-semibold text-gray-900 tabular-nums">{{ counts[it.key] }}</span>
              <button type="button" class="px-2.5 py-2.5 text-gray-400 hover:text-gray-700" :aria-label="t.less" @click="add(it.key, -1)">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-width="2.5" d="M5 12h14" /></svg>
              </button>
            </template>
            <span v-else class="px-3 text-gray-300 text-[16px] leading-none">+</span>
          </div>
        </div>
        <div class="mt-4 flex items-center justify-between gap-3">
          <button type="button" class="text-[13px] text-gray-500 hover:text-gray-800" @click="clear">{{ t.clear }}</button>
          <NuxtLink :to="ctaLink" class="inline-flex items-center px-5 py-2.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-[14px] font-semibold transition-colors active:scale-[.98]">
            {{ t.choose }} {{ est.box.key }}
          </NuxtLink>
        </div>
        <p class="mt-4 text-[12px] text-gray-500">{{ t.note }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * ¿QUÉ CAJA NECESITO? — tap what you have, watch the box fill (Alex 2026-12-10). The maths is utils/boxEstimate.ts, which reads
 * the AI search's own box model, so this, the cards and the chat agree. The box is drawn to each size's real proportions at one
 * scale, so an S looks small next to an XL.
 */
import { ESTIMATE_ITEMS, SHOWN_BOXES, estimate } from '~/utils/boxEstimate'

defineProps({ ctaLink: { type: String, default: '/register' } })

const { t: createTranslations, language } = useLanguage()
const t = createTranslations({
  title: { es: '¿Qué caja necesito?', en: 'Which box do I need?' },
  subtitle: { es: 'Toca lo que vas a comprar y mira cómo se llena tu caja. Lo voluminoso ocupa más que lo que cuenta.', en: 'Tap what you are buying and watch your box fill. Bulky things take more room than their count.' },
  box: { es: 'Caja', en: 'Box' },
  boxesWord: { es: 'cajas', en: 'boxes' },
  empty: { es: 'Toca lo que tienes →', en: 'Tap what you have →' },
  full: { es: 'llena', en: 'full' },
  clear: { es: 'Vaciar', en: 'Clear' },
  less: { es: 'Quitar uno', en: 'Remove one' },
  choose: { es: 'Elegir Caja', en: 'Choose Box' },
  note: { es: 'Estimación aproximada: depende de cómo se empaque. Los tenis cuentan con su caja. El límite es por volumen o peso, lo que llegue primero.', en: 'Rough estimate: it depends on packing. Sneakers count with their box. The limit is volume or weight, whichever comes first.' },
})

const { prices, load } = useBoxPrices()
onMounted(() => { load() })

// a common first box, so the visual is never blank
const counts = reactive({ tee: 6, jeans: 2, shoes: 1 })
const view = ref(null) // a size the customer tapped to look at; null = the one that fits
const add = (key, n) => { counts[key] = Math.max(0, (counts[key] || 0) + n); view.value = null }
const clear = () => { for (const k of Object.keys(counts)) counts[k] = 0; view.value = null }

const est = computed(() => estimate(counts, view.value))
const price = computed(() => prices.value[est.value.box.key] || 0)
const isEs = computed(() => language.value !== 'en')

const headline = computed(() => {
  const e = est.value
  if (!e.units) return isEs.value ? 'Caja vacía' : 'Empty box'
  if (e.boxes > 1) return isEs.value ? `Necesitas ~${e.boxes} cajas XL` : `You need ~${e.boxes} XL boxes`
  if (!e.fits) return isEs.value ? `No cabe en la Caja ${e.box.key}` : `Does not fit Box ${e.box.key}`
  return `${Math.min(100, e.pct)}% ${t.value.full}`
})
const detail = computed(() => {
  const e = est.value
  if (!e.units) return ''
  if (e.boxes > 1) return isEs.value ? 'O divide tu compra en dos envíos.' : 'Or split it into two shipments.'
  if (!e.fits) return isEs.value ? `Usa la Caja ${e.fit.key}` : `Use Box ${e.fit.key}`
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
  for (const it of ESTIMATE_ITEMS) o[it.key] = 0
  for (const L of e.layers) o[L.key] = L.units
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

const S = 3 // px per cm, the same for every box
const pts = (...p) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const g = computed(() => {
  const fw = shown.l * S, fh = shown.h * S, dx = shown.w * S * 0.5, dy = shown.w * S * 0.3
  const x0 = (320 - fw - dx) / 2 - 6, y0 = 292
  const flap = Math.min(40, fh * 0.28)
  // pile, bottom up; past the rim it keeps rising (to 1.3× the box) so overflow is visible
  const layers = []
  let y = y0
  const cap = y0 - fh * 1.3
  for (const it of ESTIMATE_ITEMS) {
    const u = shown[it.key]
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
    rightFlap: pts([x0 + fw, y0 - fh], [x0 + fw + dx, y0 - fh - dy], [x0 + fw + dx + flap * 0.55, y0 - fh - dy - flap * 0.35], [x0 + fw + flap * 0.55, y0 - fh - flap * 0.35]),
  }
})
</script>
