// WHICH BOX DO I NEED? — the public estimator on the landing and pricing pages (Alex 2026-12-10).
//
// Customers read "Caja XL ~100 prendas" and packed sweatpants, hoodies and backpacks: bulky things fill a box long before the
// count does. The estimator lets them tap what they have and watch a box fill. It reads the SAME model as the AI search's box
// card (server/utils/boxMath.ts: shoe-units ~8 L each, a usable volume and a weight limit per box) so the site, the cards and
// the chat can never give three different answers. The card capacities come from here too.
import { ARCHETYPE_VOL, ARCHETYPE_KG, BOX_TIERS, fitTier } from '../server/utils/boxMath.ts'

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
  { key: 'shoes', arch: 'shoes', color: '#f97316', es: 'Tenis (en su caja)', en: 'Sneakers (boxed)' },
  { key: 'backpack', arch: 'bulky_soft', color: '#10b981', es: 'Mochila', en: 'Backpack' },
  { key: 'bag', arch: 'bulky_soft', color: '#34d399', es: 'Bolsa o bolso', en: 'Handbag' },
  { key: 'perfume', arch: 'rigid_small', color: '#f472b6', es: 'Perfume o maquillaje', en: 'Perfume or makeup' },
  { key: 'lotion', arch: 'toiletry', color: '#fb7185', es: 'Crema o body mist', en: 'Lotion or body mist' },
  { key: 'candle', arch: 'rigid_medium', color: '#fbbf24', es: 'Vela', en: 'Candle' },
  { key: 'tumbler', arch: 'rigid_medium', color: '#facc15', es: 'Termo o Stanley', en: 'Tumbler or Stanley' },
] as const

// The four sizes the site shows, with their Stripe inner dimensions (cm). Half sizes are price steps, not boxes to draw.
const DIMS: Record<string, { l: number, w: number, h: number }> = {
  S: { l: 42, w: 27, h: 32 }, M: { l: 42, w: 52, h: 40 }, L: { l: 67, w: 42, h: 40 }, XL: { l: 52, w: 62, h: 53 },
}
export const SHOWN_BOXES = BOX_TIERS.filter((b) => DIMS[b.key]).map((b) => ({ ...b, dims: DIMS[b.key] }))
export type ShownBox = typeof SHOWN_BOXES[number]

const TEE = ARCHETYPE_VOL.flat_soft
const itemOf = (key: string) => ESTIMATE_ITEMS.find((i) => i.key === key)

/** How full each box is for these counts, and which one to use. `view` = a size the customer chose to look at instead. */
export function estimate(counts: Record<string, number>, view?: string | null) {
  let units = 0, kg = 0
  const layers: { key: string, color: string, units: number }[] = []
  for (const it of ESTIMATE_ITEMS) {
    const n = Math.max(0, Math.floor(Number(counts[it.key]) || 0))
    if (!n) continue
    units += ARCHETYPE_VOL[it.arch] * n
    kg += ARCHETYPE_KG[it.arch] * n
    layers.push({ key: it.key, color: it.color, units: ARCHETYPE_VOL[it.arch] * n })
  }
  const xl = SHOWN_BOXES[SHOWN_BOXES.length - 1]
  // Past the biggest box (volume with the packers' 15% squeeze, or weight) it is more than one box.
  const boxes = Math.max(1, Math.ceil(Math.max(units / (xl.usable * 1.15), kg / xl.max_kg)))
  const fit = boxes > 1 ? xl : fitTier(SHOWN_BOXES, units, kg)
  const box = SHOWN_BOXES.find((b) => b.key === view) || fit
  const volPct = Math.round((units / box.usable) * 100)
  const kgPct = Math.round((kg / box.max_kg) * 100)
  const pct = Math.max(volPct, kgPct)
  // Room left, said in playeras: by space and by weight, whichever runs out first.
  const teesLeft = Math.max(0, Math.floor(Math.min((box.usable - units) / TEE, (box.max_kg - kg) / ARCHETYPE_KG.flat_soft)))
  return {
    units, kg: Math.round(kg * 10) / 10, layers, box, fit, boxes, volPct, kgPct, pct,
    limitedBy: kgPct > volPct ? 'weight' : 'volume',
    fits: units <= box.usable * 1.15 && kg <= box.max_kg,
    teesLeft,
  }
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

export const estimateItem = itemOf
