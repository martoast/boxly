// WHICH BOX DO I NEED? — the public estimator on the landing and pricing pages (Alex 2026-12-10).
//
// Customers read "Caja XL ~100 prendas" and packed sweatpants, hoodies and backpacks: bulky things fill a box long before the
// count does. The estimator lets them tap what they have and watch a box fill. It reads the SAME model as the AI search's box
// card (server/utils/boxMath.ts: shoe-units ~8 L each, a usable volume and a weight limit per box) so the site, the cards and
// the chat can never give three different answers. The card capacities come from here too.
import { ARCHETYPE_VOL, ARCHETYPE_KG, BOX_TIERS, DEFAULT_VOL, fitTier, archetypeOf, itemKg, isUnboxable } from '../server/utils/boxMath.ts'

// What a customer can tap, each mapped to a boxMath archetype. Backpacks, bags and thick coats keep their shape, so they are
// bulky_soft, not the medium_soft a folded hoodie is.
export const ESTIMATE_ITEMS = [
  { key: 'tee', arch: 'flat_soft', color: '#60a5fa', es: 'Playera o blusa', en: 'T-shirt or blouse' },
  { key: 'leggings', arch: 'flat_soft', color: '#93c5fd', es: 'Leggings o shorts', en: 'Leggings or shorts' },
  { key: 'jeans', arch: 'medium_soft', color: '#2563eb', es: 'Jeans o pantalón', en: 'Jeans or pants' },
  { key: 'sweatpants', arch: 'medium_soft', color: '#818cf8', es: 'Pants deportivo', en: 'Sweatpants' },
  { key: 'hoodie', arch: 'medium_soft', color: '#a78bfa', es: 'Sudadera', en: 'Hoodie' },
  { key: 'jacket', arch: 'medium_soft', color: '#c084fc', es: 'Chamarra ligera', en: 'Light jacket' },
  { key: 'coat', arch: 'bulky_soft', color: '#7c3aed', es: 'Abrigo grueso', en: 'Winter coat' },
  { key: 'shoes', arch: 'shoes', color: '#f97316', es: 'Tenis', en: 'Sneakers' },
  { key: 'backpack', arch: 'bulky_soft', color: '#10b981', es: 'Mochila', en: 'Backpack' },
  { key: 'bag', arch: 'bulky_soft', color: '#34d399', es: 'Bolsa o bolso', en: 'Handbag' },
  { key: 'perfume', arch: 'rigid_small', color: '#f472b6', es: 'Perfume o maquillaje', en: 'Perfume or makeup' },
  { key: 'lotion', arch: 'toiletry', color: '#fb7185', es: 'Crema o body mist', en: 'Lotion or body mist' },
  { key: 'candle', arch: 'rigid_medium', color: '#fbbf24', es: 'Vela', en: 'Candle' },
  { key: 'tumbler', arch: 'rigid_medium', color: '#facc15', es: 'Termo o Stanley', en: 'Tumbler or Stanley' },
] as const

// The four sizes the site shows, with their Stripe inner dimensions (cm). Half sizes are price steps, not boxes to draw.
const DIMS: Record<string, { l: number, w: number, h: number }> = {
  S: { l: 42, w: 27, h: 32 }, M: { l: 42, w: 52, h: 40 }, L: { l: 66, w: 40, h: 38 }, XL: { l: 52, w: 62, h: 53 },
}
export const SHOWN_BOXES = BOX_TIERS.filter((b) => DIMS[b.key]).map((b) => ({ ...b, dims: DIMS[b.key] }))
export type ShownBox = typeof SHOWN_BOXES[number]

// THE BOXES NOBODY LISTS, shown only when a load lands on one (Alex 2026-12-10; 2026-12-30: "so that the customer doesn't see that huge
// jump and get scared off"). Extended = the S / M / L footprint 10 cm taller; Jumbo = an XL twice as long. Room scales with the
// volume. No weight limits were given for these: an extended box keeps its base box's, the Jumbo takes two XLs'.
const tall = (key: string, k: string) => {
  const b = SHOWN_BOXES.find((x) => x.key === key)!
  return { ...b, key: k, usable: Math.round(b.usable * (b.dims.h + 10) / b.dims.h * 10) / 10, dims: { ...b.dims, h: b.dims.h + 10 }, short: `${key}+`, es: `Caja ${key} Extendida`, en: `Box ${key} Extended` }
}
const plain = (key: string) => ({ ...SHOWN_BOXES.find((x) => x.key === key)!, short: key, es: `Caja ${key}`, en: `Box ${key}` })
const XL_BOX = plain('XL')
export const ALL_BOXES = [
  plain('S'), tall('S', 'ES'), plain('M'), tall('M', 'EM'), plain('L'), tall('L', 'EL'), XL_BOX,
  { ...XL_BOX, key: 'JUMBO', usable: XL_BOX.usable * 2, max_kg: XL_BOX.max_kg * 2, dims: { l: 104, w: 62, h: 53 }, short: 'Jumbo', es: 'Caja Jumbo', en: 'Jumbo Box' },
]

const TEE = ARCHETYPE_VOL.flat_soft
// boxMath's `shoes` is a pair IN its box. Without it a pair takes about half (Alex: tenis usually ship without their box). The
// estimator asks which (Alex 2026-12-30): 8 playeras + 2 pares are a Small without the shoe boxes and a Small Extendida with them.
export const LOOSE_SHOES = { vol: 0.7, kg: 0.9 }

// One thing the customer has: from the AI reading their words, the plain parser, or a tile. Volume always comes from boxMath by
// archetype; kg per unit too (itemKg, so a bowling ball weighs what it weighs).
export type EstimateLine = { name: string, quantity: number, arch: string | null, kg: number, unboxable?: boolean }

export const LINE_COLORS = ['#60a5fa', '#a78bfa', '#f97316', '#10b981', '#f472b6', '#2563eb', '#fbbf24', '#7c3aed', '#34d399', '#fb7185']

/** A line for a name, sized by boxMath. `arch` = what the AI or the tile said; a name boxMath knows is freight still wins. */
export function lineFor(name: string, quantity: number, arch?: string | null): EstimateLine {
  const a = archetypeOf(name, arch && ARCHETYPE_VOL[arch] !== undefined ? arch : null)
  return { name: String(name).slice(0, 60), quantity: Math.min(500, Math.max(1, Math.round(Number(quantity) || 1))), arch: a, kg: itemKg(name, a), unboxable: isUnboxable(name, a) }
}

/** How full each box is for these lines, and which one to use. `view` = a size the customer chose to look at instead.
 *  `shoeBoxes` = the shoes travel in their boxes. */
export function estimateLines(lines: EstimateLine[], view?: string | null, shoeBoxes = false) {
  let units = 0, kg = 0
  const layers: { key: string, color: string, units: number }[] = []
  const freight: EstimateLine[] = []
  lines.forEach((l, i) => {
    const n = Math.max(0, Math.floor(Number(l.quantity) || 0))
    if (!n) return
    if (l.unboxable) { freight.push(l); return } // no box takes it: said by name, never drawn inside
    const loose = l.arch === 'shoes' && !shoeBoxes
    const u = (loose ? LOOSE_SHOES.vol : l.arch ? ARCHETYPE_VOL[l.arch] : DEFAULT_VOL) * n
    units += u
    kg += (loose ? LOOSE_SHOES.kg : Number(l.kg) || 0) * n
    layers.push({ key: String(i), color: LINE_COLORS[i % LINE_COLORS.length], units: u })
  })
  const top = ALL_BOXES[ALL_BOXES.length - 1]
  // Past the biggest box (volume with the packers' 15% squeeze, or weight) it is more than one box.
  const boxes = Math.max(1, Math.ceil(Math.max(units / (top.usable * 1.15), kg / top.max_kg)))
  // A long thing (guitar, skis…) needs a long side: an M Extendida is as roomy as an L, only taller, so those start at the L.
  const ladder = lines.some((l) => l.arch === 'oversize_long' && l.quantity > 0) ? ALL_BOXES.slice(ALL_BOXES.findIndex((b) => b.key === 'L')) : ALL_BOXES
  const fit = boxes > 1 ? top : fitTier(ladder, units, kg)
  const box = ALL_BOXES.find((b) => b.key === view) || fit
  const volPct = Math.round((units / box.usable) * 100)
  const kgPct = Math.round((kg / box.max_kg) * 100)
  const pct = Math.max(volPct, kgPct)
  // Room left, said in playeras: by space and by weight, whichever runs out first.
  const teesLeft = Math.max(0, Math.floor(Math.min((box.usable - units) / TEE, (box.max_kg - kg) / ARCHETYPE_KG.flat_soft)))
  return {
    units, kg: Math.round(kg * 10) / 10, layers, freight, box, fit, boxes, volPct, kgPct, pct,
    limitedBy: kgPct > volPct ? 'weight' : 'volume',
    fits: units <= box.usable * 1.15 && kg <= box.max_kg,
    teesLeft,
  }
}

/** The tile counts ({ tee: 6, … }) as lines. */
export function estimate(counts: Record<string, number>, view?: string | null, shoeBoxes = false) {
  return estimateLines(ESTIMATE_ITEMS.filter((it) => counts[it.key] > 0).map((it) => ({ ...lineFor(it.es, counts[it.key], it.arch), arch: it.arch, kg: ARCHETYPE_KG[it.arch] })), view, shoeBoxes)
}

/** What the customer already said about the shoe boxes: "con su caja" → true, "sin cajas" → false, nothing → null (we ask). */
export function saidShoeBoxes(text: string): boolean | null {
  const s = String(text || '')
  const box = '(?:(?:la|las|su|sus|the|their|its) )?(?:shoe ?)?(?:cajas?|box(?:es)?)\\b'
  if (new RegExp(`\\b(?:sin|without) ${box}`, 'i').test(s)) return false
  if (new RegExp(`\\b(?:con|en|with|in) ${box}`, 'i').test(s)) return true
  return null
}

// ── the plain parser: what answers when the AI cannot (no key, the per-visitor limit, a model error) ──
const NUM: Record<string, number> = { un: 1, una: 1, uno: 1, unos: 2, unas: 2, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, twenty: 20 }

/** "10 playeras, 3 sudaderas y una mochila" → lines. Unknown words keep the average size (DEFAULT_VOL). */
export function parseItems(text: string): EstimateLine[] {
  const out: EstimateLine[] = []
  for (let chunk of String(text || '').slice(0, 400).split(/\s*(?:,|;|\+|\n|\by\b|\be\b|\band\b)\s*/i)) {
    chunk = chunk.trim().replace(/^(?:quiero|tengo|voy a (?:comprar|traer|mandar)|comprar|traer|necesito|i want|i have)\s+/i, '')
    if (!chunk) continue
    let qty = 1
    const m = /^(\d{1,3})\s*(?:x\s*)?(.+)$/i.exec(chunk) || /^(.+?)\s*x\s*(\d{1,3})$/i.exec(chunk)
    if (m) { const [a, b] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]; qty = Number(a); chunk = b }
    else {
      const w = /^(\p{L}+)\s+(.+)$/u.exec(chunk)
      if (w && NUM[w[1].toLowerCase()] !== undefined) { qty = NUM[w[1].toLowerCase()]; chunk = w[2] }
    }
    chunk = chunk.replace(/^(?:pares?|pairs?)\s+(?:de\s+|of\s+)?/i, '').replace(/^de\s+/i, '').trim()
    if (!/\p{L}{2}/u.test(chunk)) continue
    // backpacks and handbags keep their shape: bulky, as the AI and the tiles size them
    const shaped = /mochila|backpack|\bbols[ao]s?\b|handbag|purse|\bbags?\b/i.test(chunk) ? 'bulky_soft' : null
    out.push(lineFor(chunk.charAt(0).toUpperCase() + chunk.slice(1), qty, shaped))
  }
  return out.slice(0, 30)
}

// About how many of one thing fill a box, rounded DOWN to a friendly number so the cards never promise more than fits.
const friendly = (n: number) => (n >= 20 ? Math.floor(n / 5) * 5 : Math.floor(n))
export function boxCapacity(key: string) {
  const b = SHOWN_BOXES.find((x) => x.key === key)
  if (!b) return null
  return {
    tees: friendly(b.usable / TEE),
    bulky: friendly(b.usable / ARCHETYPE_VOL.medium_soft), // hoodies, jeans, sweatpants
    pairs: friendly(b.usable / ARCHETYPE_VOL.shoes), // boxed pairs
    maxKg: b.max_kg,
    dims: `${b.dims.l} × ${b.dims.w} × ${b.dims.h} cm`,
  }
}

