// node server/api/team-flow.test.mjs — THE TEAM FLOW (Alex 2026-11-30): every team-flow swap must still match the system
// prompt (an edited sentence would silently keep promising a live checkout), and the swapped prompt promises none.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const src = readFileSync(new URL('./assistant.post.ts', import.meta.url), 'utf8')
const tpl = src.slice(src.indexOf('const prompt = `') + 16, src.indexOf('`\n  return teamFlow ? teamFlowPrompt(prompt) : prompt\n}'))
const arrSrc = src.slice(src.indexOf('const TEAM_FLOW_SWAPS: Array<[string, string]> = ') + 48, src.indexOf('\n]\nexport function teamFlowPrompt') + 2)
const swaps = (0, eval)(arrSrc)
assert.ok(tpl.length > 10000 && swaps.length >= 4, 'prompt and swaps found')
for (const [from] of swaps) assert.ok(tpl.includes(from), `swap no longer matches the prompt: ${from.slice(0, 70)}`)
let team = tpl
for (const [from, to] of swaps) team = team.split(from).join(to)
assert.ok(!/watch live right here as we build their cart/.test(team), 'no live-checkout promise left')
assert.ok(!/"Finalizar carrito" button/.test(team), 'the button is "Solicitar cotización"')
assert.ok(/PERSONAL-SHOPPING TEAM/.test(team) && /Solicitar cotización/.test(team))
// the finalize tool answers the team flow from the API's own order_flow
// the RETURN is inside systemPrompt itself (2026-12-01: it landed in hubPreamble and systemPrompt returned undefined → every
// chat failed 'messages do not match the ModelMessage[] schema')
const sp = src.slice(src.indexOf('function systemPrompt('), src.indexOf('\nconst PIPELINE_HINT'))
assert.ok(/\n  return teamFlow \? teamFlowPrompt\(prompt\) : prompt\n\}/.test(sp), 'systemPrompt returns the prompt')
assert.ok(/if \(fin\.order_flow === 'team'\) return \{/.test(src), 'finalize_order has the team branch')
console.log('ok - team-flow prompt swaps all match; no live checkout promised')
