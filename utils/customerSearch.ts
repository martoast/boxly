/**
 * Find a customer while typing, on the phone, from the short list (name, city) read once per session and kept in memory only.
 * Every word typed must start a word of the name: exactly first, then as it sounds in Spanish (karla = carla, muñiz = muniz), then
 * with one wrong letter from the 4th on.
 */
type Customer = { id: number, name: string, city?: string | null }
type Entry = { c: Customer, words: string[], sounds: string[] }

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const split = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean)
const sound = (w: string) => w.replace(/qu|k/g, 'c').replace(/ph/g, 'f').replace(/h/g, '').replace(/z|c(?=[ei])/g, 's').replace(/v/g, 'b').replace(/y|ll/g, 'i').replace(/(.)\1+/g, '$1')

export const indexCustomers = (list: Customer[]): Entry[] => list.map((c) => { const words = split(c.name || ''); return { c, words, sounds: words.map(sound) } })

/** `typed` begins `word` with at most one letter wrong, missing or extra. */
function near(typed: string, word: string): boolean {
  if (typed.length < 4) return false
  let i = 0
  while (i < typed.length && typed[i] === word[i]) i++
  return word.startsWith(typed.slice(i + 1), i + 1) || word.startsWith(typed.slice(i), i + 1) || word.startsWith(typed.slice(i + 1), i)
}

export function searchCustomers(index: Entry[], query: string, limit = 3): Customer[] {
  const typed = split(query)
  if (!typed.length) return []
  const ear = typed.map(sound)
  const found: Array<{ c: Customer, score: number }> = []
  for (const { c, words, sounds } of index) {
    let score = 0
    const free = words.map(() => true)
    const all = typed.every((q, k) => {
      let best = -1, cost = 9
      words.forEach((w, i) => {
        if (!free[i]) return
        const n = w === q ? 0 : w.startsWith(q) ? 1 : ear[k] && sounds[i].startsWith(ear[k]) ? 2 : near(q, w) ? 4 : 9
        // the same word order is a little better
        if (n < 9 && n + i * 0.1 < cost) { cost = n + i * 0.1; best = i }
      })
      if (best < 0) return false
      free[best] = false
      score += cost
      return true
    })
    if (all) found.push({ c, score: score + words.length * 0.01 })
  }
  return found.sort((a, b) => a.score - b.score || a.c.name.localeCompare(b.c.name)).slice(0, limit).map((f) => f.c)
}
