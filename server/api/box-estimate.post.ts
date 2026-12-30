import { generateObject } from 'ai'
import { z } from 'zod'
import { auxModel, providerOptions, hasModelKey } from '../utils/aiProvider'
import { lineFor, parseItems } from '../../utils/boxEstimate'

/**
 * "¿Qué vas a comprar?" → the things in it (Alex 2026-12-10: "just say in natural language and it calculates it"). Public: the
 * landing's box estimator calls it with what a visitor typed. The model only SPLITS the words into items, quantities and a packing
 * archetype; volume and weight come from boxMath, so the answer is the same maths as the cards and the chat.
 *
 * Always answers: no key, the per-visitor limit, or any model error falls back to the plain parser (parseItems).
 */
const ARCHES = ['flat_soft', 'medium_soft', 'bulky_soft', 'shoes', 'rigid_small', 'toiletry', 'rigid_medium', 'rigid_large', 'fragile', 'oversize_long', 'oversize_freight'] as const

const SYSTEM = `You read what a shopper in Mexico says they will buy in the US and list the physical items, for a box-size estimate.
Output each distinct item once: a SHORT name in the shopper's language (default Spanish, e.g. "Sudadera", "Tenis", "Mochila"), the quantity, and its packing archetype:
flat_soft = t-shirts, blouses, leggings, shorts, underwear, socks, swimwear, dresses (fold flat)
medium_soft = jeans, pants, sweatpants/joggers, hoodies/sweatshirts, sweaters, light jackets
bulky_soft = thick/winter coats, puffer jackets, backpacks, handbags/purses (they keep their shape), blankets, pillows, plush toys, boots, helmets
shoes = a pair of sneakers or shoes, with or without its box (quantity = number of pairs; the shoe box is never an item of its own)
rigid_small = perfume, makeup, jewelry, watches, sunglasses, phone cases, cables, small accessories
toiletry = lotion, body mist, shampoo, body wash, deodorant, sunscreen, wipes
rigid_medium = candles, tumblers/Stanley/water bottles, small electronics (speaker, headphones, camera), toys in a box
rigid_large = consoles, monitors, printers, microwaves, air fryers, vacuums
fragile = lamps, glass, mirrors, decor
oversize_long = long and thin: guitar or bass, music keyboard, skis, snowboard, skateboard, golf clubs, fishing rod, bike parts longer than 60 cm
oversize_freight = does not fit any box: mattress, pool, sofa, fridge, washer, big TV (40"+), treadmill, bicycle
Rules: "un par de tenis" = 1 pair (shoes, 1). No number → 1. A vague amount ("varias playeras", "ropa para un mes") → a typical guess (5-10).
Only things the shopper said; ignore greetings, stores, prices and sizes. At most 30 items.`

// A visitor may ask 20 times in 10 minutes from one IP (per function instance — enough to stop a script burning the key).
const hits = new Map<string, number[]>()
function allowed(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000)
  if (recent.length >= 20) { hits.set(ip, recent); return false }
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return true
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null)
  const text = String(body?.text || '').replace(/\s+/g, ' ').trim().slice(0, 400)
  if (!text) return { items: [], source: 'none' }

  const ip = getHeader(event, 'x-nf-client-connection-ip') || getRequestIP(event, { xForwardedFor: true }) || 'unknown'
  if (hasModelKey() && allowed(ip)) {
    try {
      const { object } = await generateObject({
        model: auxModel(),
        providerOptions: providerOptions(),
        schema: z.object({
          items: z.array(z.object({ name: z.string(), quantity: z.number(), archetype: z.enum(ARCHES) })).max(30),
        }),
        system: SYSTEM,
        prompt: text,
        abortSignal: AbortSignal.timeout(12000),
      })
      const items = (object.items || []).filter((i) => i.name?.trim()).map((i) => lineFor(i.name.trim(), i.quantity, i.archetype))
      if (items.length) return { items, source: 'ai' }
    } catch (e: any) {
      console.error('[box-estimate]', e?.message || e)
    }
  }
  return { items: parseItems(text), source: 'rules' }
})
