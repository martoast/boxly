// node --experimental-strip-types utils/boxPhotoQueue.test.mjs
import assert from 'node:assert/strict'
import { createPhotoQueue, queueSummary, refusal, savedPhoto } from './boxPhotoQueue.ts'

// ---- fakes: a phone whose storage outlives the page, an API that keeps one photo per client_id, a clock moved by hand ----
const phone = () => { const photos = new Map(), bytes = new Map(), holds = new Map(), said = new Map(); return { photos, bytes, holds, said, down: false,
  store() { const me = this; return {
    put: async (p, b) => (me.down ? false : (photos.set(p.id, { ...p }), bytes.set(p.id, b), true)),
    update: async (p) => photos.has(p.id) && !!photos.set(p.id, { ...p }),
    bytes: async (id) => (me.down ? null : bytes.get(id) || null),
    list: async () => (me.down ? null : [...photos.values()].map((p) => ({ ...p }))),
    delete: async (id) => { photos.delete(id); bytes.delete(id); return true },
    putHold: async (h) => (me.down ? false : (holds.set(h.id, structuredClone(h)), true)),
    holds: async () => (me.down ? null : [...holds.values()].map((h) => structuredClone(h))),
    deleteHold: async (id) => holds.delete(id),
    putConfirm: async (c) => (me.down ? false : (said.set(c.id, { ...c }), true)),
    confirms: async () => (me.down ? null : [...said.values()].map((c) => ({ ...c }))),
    deleteConfirm: async (id) => said.delete(id),
  } } } }
const http = (status, message) => Object.assign(new Error(message || String(status)), { response: { status, _data: { message } } })
const server = () => { const saved = new Map(), holds = new Map(); let id = 0; const s = { saved, holds, calls: [], mode: 'ok', boxes: 3,
  api: {
    async confirm(c) {
      s.calls.push(`confirm ${c.box_number}`)
      if (s.mode === 'offline') throw new Error('<no response>')
      if (s.mode === 'portal') return '<html>'
      if (s.changed) throw http(422, 'Las cajas cambiaron.')
      s.confirmed = { ...c, with: [...saved.values()].filter((p) => p.box_number === c.box_number && !p.deleted).length }
      return { confirmed_at: 'x' }
    },
    async hold(h) {
      s.calls.push(`hold ${h.id} ${h.photos.map((x) => x.photo_id).join('+')}`)
      if (s.mode === 'offline') throw new Error('<no response>')
      if (s.mode === 'down' || s.holdDown) throw http(500)
      if (!h.photos.length) throw http(422, 'Falta la foto.')
      if (!holds.has(h.id)) holds.set(h.id, { id: 900 + holds.size, box_number: h.box_number, order_id: h.order_id, photos: h.photos.map((x) => x.photo_id) })
      if (s.mode === 'lost') throw new Error('<no response>')
      return { hold: holds.get(h.id) }
    },
    async send(p) {
      p = { ...p } // the body is what it was when the request left
      s.calls.push(`send ${p.id}`)
      if (s.gate) await s.gate
      if (s.mode === 'offline') throw new Error('<no response>')
      if (s.mode === 'down') throw http(503)
      if (s.mode === 'portal') return '<html>Sign in to the Wi-Fi</html>'
      if (saved.has(p.id)) return saved.get(p.id)
      if (p.box_number > s.boxes) throw http(422, `Esta orden tiene ${s.boxes} cajas.`)
      const photo = { id: ++id, order_id: p.order_id, box_number: p.box_number }
      if (p.replaces) { // taken again: the old one leaves in the same moment
        const old = saved.get(p.replaces) || [...saved.values()].find((x) => x.id === p.replaces)
        photo.retake = { of: old?.id ?? null, done: !!old && !old.deleted }
        if (photo.retake.done) old.deleted = true
      }
      saved.set(p.id, photo)
      if (s.mode === 'lost') throw new Error('<no response>') // saved, and the answer never came
      return photo
    },
    async move(photoId, p) { s.calls.push(`move ${photoId} to ${p.box_number}`); if (s.mode === 'offline') throw new Error('<no response>'); const x = [...saved.values()].find((y) => y.id === photoId); x.box_number = p.box_number; x.order_id = p.order_id; return x },
    async remove(photoId, p) { if (p.replaced && s.mode === 'ok') { s.calls.push(`undo ${p.replaced}`); const old = [...saved.values()].find((y) => y.id === p.replaced); old.deleted = false; [...saved.values()].find((y) => y.id === photoId).deleted = true; return { photo: old } } s.calls.push(`remove ${photoId}`); if (s.mode === 'offline') throw new Error('<no response>'); if (s.mode === 'keep') throw http(403); [...saved.values()].find((y) => y.id === photoId).deleted = true },
  } }; return s }
const clock = () => { let t = 1000, timers = []; return { now: () => t, setTimer: (fn, ms) => { const x = { fn, at: t + ms }; timers.push(x); return x }, clearTimer: (x) => { timers = timers.filter((y) => y !== x) },
  waits: () => timers.map((x) => x.at - t), async pass(ms) { t += ms; const due = timers.filter((x) => x.at <= t); timers = timers.filter((x) => x.at > t); due.forEach((x) => x.fn()); await settle() } } }
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)) }
const page = (ph, sv, ck, more = {}) => createPhotoQueue({ store: ph.store(), api: sv.api, ...ck, ...more, describe: (e) => e.response?._data?.message || e.message })
let n = 0
const shot = (id, box_number = 1, order_id = 7) => ({ id, order_id, order_number: 'B-7', customer: 'Ana', box_number, box_label: null, taken_at: null, source: 'app', user_id: 1, user_name: 'Erick', mime: 'image/jpeg', size: 3, thumb: null, at: ++n })
const bytes = () => new Uint8Array([1, 2, 3]).buffer

{ // the normal case: safe on the phone first, then sent, then gone from the phone
  const ph = phone(), sv = server(), ck = clock(), sent = []
  let release; sv.gate = new Promise((r) => { release = r })
  const q = page(ph, sv, ck, { onSent: (photo, p) => sent.push([photo.id, p.id]) })
  await q.add(shot('a'), bytes())
  assert.equal(ph.photos.size, 1, 'on the phone while it is on its way')
  release(); await settle()
  assert.deepEqual(sent, [[1, 'a']]); assert.equal(ph.photos.size, 0); assert.equal(ph.bytes.size, 0); assert.equal(q.list().length, 0)
  console.log('ok - kept on the phone, sent, and only then removed')
}
{ // no signal: six boxes' photos wait; the connection comes back: all arrive, two at a time, first taken first
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'offline'
  const q = page(ph, sv, ck)
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) await q.add(shot(id), bytes())
  await settle()
  assert.equal(ph.photos.size, 6); assert.equal(sv.saved.size, 0); assert.ok(q.struggling()); assert.equal(ck.waits().length, 1, 'one timer, not one per photo')
  const tried = sv.calls.length
  await ck.pass(1000); assert.equal(sv.calls.length, tried, 'it does not hammer a dead line')
  sv.mode = 'ok'; q.kick(); await settle()
  assert.equal(sv.saved.size, 6); assert.equal(ph.photos.size, 0); assert.ok(!q.struggling())
  console.log('ok - offline: everything waits, then everything arrives')
}
{ // it never gives up by itself, and waits at most a minute
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'down'
  const q = page(ph, sv, ck); await q.add(shot('a'), bytes()); await settle()
  for (let i = 0; i < 60; i++) { assert.ok(ck.waits()[0] <= 60000); await ck.pass(60000) }
  assert.ok(sv.calls.length > 50); assert.equal(q.list()[0].state, 'waiting')
  sv.mode = 'ok'; await ck.pass(60000); assert.equal(sv.saved.size, 1)
  console.log('ok - an hour of a failing server: still trying, then saved')
}
{ // the page dies in the middle of sending; the next opening finishes, with the same id: one photo
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'lost'
  const q1 = page(ph, sv, ck); await q1.add(shot('a'), bytes()); await settle(); q1.stop()
  assert.equal(sv.saved.size, 1); assert.equal(ph.photos.size, 1, 'no answer: still on the phone')
  sv.mode = 'ok'
  const sent = [], q2 = page(ph, sv, clock(), { onSent: (p) => sent.push(p.id) }); await q2.load(); await settle()
  assert.equal(sv.saved.size, 1, 'never doubled'); assert.deepEqual(sent, [1]); assert.equal(ph.photos.size, 0)
  console.log('ok - closed in the middle: sent again with the same id, saved once')
}
{ // reload while nothing was sent yet, and photos taken before the old ones finished loading
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'offline'
  const q1 = page(ph, sv, ck); await q1.add(shot('a'), bytes()); await q1.add(shot('b', 2), bytes()); await settle(); q1.stop()
  sv.mode = 'ok'
  const q2 = page(ph, sv, clock()); const l = q2.load(); await q2.add(shot('c', 3), bytes()); await l; await settle()
  assert.deepEqual([...sv.saved.keys()].sort(), ['a', 'b', 'c']); assert.deepEqual([...sv.saved.values()].map((p) => p.box_number).sort(), [1, 2, 3])
  console.log('ok - a reload keeps each photo with its box')
}
{ // an airport Wi-Fi page answers 200 to everything: not saved
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'portal'
  const q = page(ph, sv, ck); await q.add(shot('a'), bytes()); await settle()
  assert.equal(ph.photos.size, 1); assert.equal(q.list().length, 1)
  assert.equal(savedPhoto('<html>'), null); assert.equal(savedPhoto({}), null); assert.equal(savedPhoto({ data: { id: 3 } }).id, 3); assert.equal(savedPhoto({ photo: { id: 4 } }).id, 4)
  console.log('ok - "200 OK" that is not the saved photo keeps it on the phone')
}
{ // refused: the reason stays with the photo, the others go on; another box fixes it, without a needless move
  const ph = phone(), sv = server(), ck = clock(); sv.boxes = 1
  const q = page(ph, sv, ck); await q.add(shot('a', 3), bytes()); await q.add(shot('b', 1), bytes()); await settle()
  assert.equal(sv.saved.size, 1); const a = q.list()[0]
  assert.equal(a.state, 'refused'); assert.equal(a.error, 'Esta orden tiene 1 cajas.'); assert.equal(ph.photos.get('a').state, 'refused')
  assert.deepEqual(queueSummary(q.list()), { waiting: 0, refused: 1, unsafe: 0, holds: 0, stuck: false })
  await q.move('a', { box_number: 1 }); await settle()
  assert.equal(sv.saved.get('a').box_number, 1); assert.ok(!sv.calls.some((c) => c.startsWith('move'))); assert.equal(q.list().length, 0)
  console.log('ok - refused: kept with the reason, saved after choosing another box')
}
{ // signed out, too many requests: not a refusal
  for (const s of [401, 408, 419, 429, 500, 502, undefined]) assert.equal(refusal(s ? http(s) : new Error('x')), false, String(s))
  for (const s of [403, 404, 413, 422]) assert.equal(refusal(http(s)), true, String(s))
  console.log('ok - only a real refusal stops a photo')
}
{ // deleted before it was ever sent: gone. Deleted when it may have arrived: deleted on the API too
  const ph = phone(), sv = server(), ck = clock()
  const q = page(ph, sv, ck); let release; sv.gate = new Promise((r) => { release = r })
  await q.add(shot('a'), bytes()); await q.add(shot('b'), bytes()); await q.add(shot('c'), bytes()); await settle()
  await q.remove('c') // still in line
  await q.remove('a') // on its way
  assert.equal(queueSummary(q.list()).waiting, 1, 'a deleted photo is not shown as waiting')
  release(); await settle()
  assert.equal(sv.saved.has('c'), false); assert.equal(sv.saved.get('a').deleted, true); assert.ok(!sv.saved.get('b').deleted); assert.equal(ph.photos.size, 0)
  console.log('ok - a photo deleted on the phone never stays on the API')
}
{ // the answer was lost, then the person deletes it, then the page closes: the next opening still deletes it
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'lost'
  const q1 = page(ph, sv, ck); await q1.add(shot('a'), bytes()); await settle(); sv.mode = 'offline'; await q1.remove('a'); q1.stop()
  sv.mode = 'ok'; const seen = []; const q2 = page(ph, sv, clock(), { onSent: (p) => seen.push(p) }); await q2.load(); await settle()
  assert.equal(sv.saved.get('a').deleted, true); assert.deepEqual(seen, []); assert.equal(ph.photos.size, 0)
  console.log('ok - the deletion survives a reload')
}
{ // moved to box 2 while its send was on the way; the move itself fails first (no signal) and is done later, without sending the file again
  const ph = phone(), sv = server(), ck = clock(); let release; sv.gate = new Promise((r) => { release = r })
  const q = page(ph, sv, ck); await q.add(shot('a', 1), bytes()); await settle()
  await q.move('a', { box_number: 2, box_label: 'Large', boxes: [() => {}], holds: [] }) // what a screen hands in: only the place is kept
  assert.deepEqual(Object.keys(ph.photos.get('a')).filter((k) => ['boxes', 'holds'].includes(k)), [])
  const send = sv.api.move; let fails = 1; sv.api.move = async (...x) => { if (fails-- > 0) throw new Error('<no response>'); return send(...x) }
  release(); await settle()
  assert.equal(ph.photos.get('a').photo_id, 1); assert.equal(sv.saved.get('a').box_number, 1)
  await ck.pass(3000)
  assert.equal(sv.saved.get('a').box_number, 2); assert.equal(sv.calls.filter((c) => c.startsWith('send')).length, 1); assert.equal(ph.photos.size, 0)
  console.log('ok - moved while sending: ends in the right box, sent once')
}
{ // the API keeps a photo the person wanted to delete: it shows again instead of vanishing
  const ph = phone(), sv = server(), ck = clock(), seen = []; sv.mode = 'keep'
  let release; sv.gate = new Promise((r) => { release = r })
  const q = page(ph, sv, ck, { onSent: (p) => seen.push(p.id) }); await q.add(shot('a'), bytes()); await settle(); await q.remove('a'); release(); await settle()
  assert.deepEqual(seen, [1]); assert.equal(q.list().length, 0)
  console.log('ok - a deletion the API refuses is not hidden')
}
{ // the phone cannot store (private window, full): sent from memory, and marked so the page can warn
  const ph = phone(), sv = server(), ck = clock(); ph.down = true; sv.mode = 'offline'
  const q = page(ph, sv, ck); await q.add(shot('a'), bytes()); await settle()
  assert.equal(queueSummary(q.list()).unsafe, 1)
  sv.mode = 'ok'; q.kick(); await settle(); assert.equal(sv.saved.size, 1)
  console.log('ok - storage blocked: still sent, and the page knows it must stay open')
}
{ // the storage hiccups while reading: that is not "nothing here", the photo is not forgotten
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'offline'
  const q1 = page(ph, sv, ck); await q1.add(shot('a'), bytes()); await settle(); ph.down = true; sv.mode = 'ok'; q1.kick(); await settle()
  assert.equal(q1.list().length, 1); q1.stop()
  const q2 = page(ph, sv, clock()); await q2.load(); assert.equal(q2.list().length, 0); ph.down = false; q2.kick(); await settle()
  assert.equal(sv.saved.size, 1); assert.equal(ph.photos.size, 0)
  console.log('ok - a storage error never loses a photo')
}
{ // another tab of the same phone sent it: this one forgets it quietly
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'offline'
  const q1 = page(ph, sv, ck), q2 = page(ph, sv, clock()); await q1.add(shot('a'), bytes()); await settle(); await q2.load(); await settle()
  sv.mode = 'ok'; q2.kick(); await settle(); assert.equal(ph.photos.size, 0); q1.kick(); await settle()
  assert.equal(q1.list().length, 0); assert.equal(sv.saved.size, 1); assert.equal(ph.photos.size, 0)
  console.log('ok - two tabs: one photo')
}
{ // one photo the server chokes on does not hold the others
  const ph = phone(), sv = server(), ck = clock(); const send = sv.api.send
  sv.api.send = async (p) => { if (p.id === 'bad') { sv.calls.push('bad'); throw http(500) } return send(p) }
  const q = page(ph, sv, ck); await q.add(shot('bad'), bytes()); for (const id of ['a', 'b', 'c']) await q.add(shot(id), bytes())
  await settle(); await ck.pass(3000); await ck.pass(10000)
  assert.equal(sv.saved.size, 3); assert.equal(q.list().length, 1); assert.ok(sv.calls.filter((c) => c === 'bad').length < 6)
  console.log('ok - a photo that keeps failing waits behind the others')
}

const mark = (id, photos, box_number = 1) => ({ id, order_id: 7, order_number: 'B-7', customer: 'Ana', box_number, reason: 'baterias', note: null, user_id: 1, user_name: 'Erick', at: ++n, photos })
{ // "No se puede enviar" without signal: the photo first, then the mark with the photo's number; a photo saved before keeps its own
  const ph = phone(), sv = server(), ck = clock(), seen = []; sv.mode = 'offline'
  const q = page(ph, sv, ck, { onHold: (h) => seen.push(h.id) }); await q.add(shot('a'), bytes()); await q.addHold(mark('h', [{ id: 'a', photo_id: null }, { id: null, photo_id: 55 }])); await settle()
  assert.equal(ph.holds.size, 1); assert.ok(!sv.calls.some((c) => c.startsWith('hold')), 'not before its photo')
  assert.equal(queueSummary(q.list(), { holds: q.holds() }).holds, 1)
  sv.mode = 'ok'; q.kick(); await settle()
  assert.deepEqual(sv.holds.get('h').photos, [1, 55]); assert.deepEqual(seen, ['h']); assert.equal(ph.holds.size, 0); assert.equal(q.holds().length, 0)
  console.log('ok - a mark waits for its photos, then goes with their numbers')
}
{ // closed between the photo and its mark, and with the mark's answer lost: both arrive once
  const ph = phone(), sv = server(), ck = clock(); sv.holdDown = true
  const q1 = page(ph, sv, ck); await q1.add(shot('a'), bytes()); await q1.addHold(mark('h', [{ id: 'a', photo_id: null }])); await settle(); q1.stop()
  assert.equal(sv.saved.size, 1); assert.deepEqual(ph.holds.get('h').photos, [{ id: null, photo_id: 1 }])
  sv.holdDown = false; sv.mode = 'lost'; const q2 = page(ph, sv, clock()); await q2.load(); await settle(); q2.stop(); assert.equal(ph.holds.size, 1)
  sv.mode = 'ok'; const q3 = page(ph, sv, clock()); await q3.load(); await settle()
  assert.equal(sv.holds.size, 1); assert.equal(ph.holds.size, 0); assert.equal(sv.saved.size, 1)
  console.log('ok - a mark survives a reload and is made once')
}
{ // its photo is deleted before going up: the mark is refused with the reason, never dropped quietly; and it can be taken off
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'offline'
  const q = page(ph, sv, ck); await q.addHold(mark('h', [{ id: 'z', photo_id: null }])); await q.add(shot('z'), bytes()); await settle()
  sv.mode = 'ok'; await q.remove('z'); q.kick(); await settle()
  assert.equal(q.holds()[0].state, 'refused'); assert.equal(q.holds()[0].error, 'Falta la foto.')
  await q.removeHold('h'); assert.equal(ph.holds.size, 0); assert.equal(queueSummary(q.list(), { holds: q.holds() }), null)
  console.log('ok - a mark without its photo says so')
}
{ // a mark the server chokes on does not hold the photos; a photo put in another box takes its mark along
  const ph = phone(), sv = server(), ck = clock(); sv.holdDown = true; sv.boxes = 1
  const q = page(ph, sv, ck); await q.addHold(mark('h', [{ id: null, photo_id: 5 }])); await q.add(shot('a', 2), bytes()); await q.addHold(mark('h2', [{ id: 'a', photo_id: null }], 2)); await q.add(shot('b'), bytes()); await settle(); await ck.pass(3000); await ck.pass(10000)
  assert.ok(sv.saved.has('b')); assert.equal(q.list()[0].state, 'refused')
  sv.holdDown = false; await q.move('a', { box_number: 1 }); q.kick(); await settle()
  assert.equal(sv.holds.get('h2').box_number, 1); assert.equal(sv.holds.size, 2)
  console.log('ok - marks and photos do not block each other')
}
{ // two tabs: the other one sent the photo and its mark
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'offline'
  const q1 = page(ph, sv, ck), q2 = page(ph, sv, clock()); await q1.add(shot('a'), bytes()); await q1.addHold(mark('h', [{ id: 'a', photo_id: null }])); await settle(); await q2.load(); await settle()
  sv.mode = 'ok'; q2.kick(); await settle(); q1.kick(); await settle()
  assert.equal(q1.holds().length, 0); assert.equal(sv.holds.size, 1)
  console.log('ok - two tabs: one mark')
}
{ // the photo went up while the person was choosing the reason: the mark still finds it
  const ph = phone(), sv = server(), ck = clock(); const q = page(ph, sv, ck); await q.add(shot('a'), bytes()); await settle(); assert.equal(q.idOf('a'), 1); assert.equal(q.idOf('b'), 'b')
  await q.addHold(mark('h', [{ id: 'a', photo_id: null }])); await settle(); assert.deepEqual(sv.holds.get('h').photos, [1])
  console.log('ok - a mark for a photo already sent')
}

const again = (id, replaces, box_number = 1) => ({ ...shot(id, box_number), replaces })
{ // taken again without signal, and the page reloaded: the old one stays until the new one is saved, then one leaves for the other
  const ph = phone(), sv = server(), ck = clock(); const q1 = page(ph, sv, ck); await q1.add(shot('old'), bytes()); await settle()
  sv.mode = 'offline'; await q1.add(again('new', 1), bytes()); await settle(); q1.stop()
  assert.ok(!sv.saved.get('old').deleted); assert.equal(ph.photos.get('new').replaces, 1)
  sv.mode = 'lost'; const q2 = page(ph, sv, clock()); await q2.load(); await settle(); q2.stop(); assert.equal(sv.saved.get('old').deleted, true); assert.equal(ph.photos.size, 1)
  sv.mode = 'ok'; const sent = [], q3 = page(ph, sv, clock(), { onSent: (p, x) => sent.push([p.id, p.retake.done, x.replaces, q3.list().length]) }); await q3.load(); await settle()
  assert.deepEqual(sent, [[2, true, 1, 0]], 'told in the moment it leaves the list'); assert.equal(sv.saved.size, 2); assert.equal(ph.photos.size, 0)
  console.log('ok - taken again: waits for the signal and for a reload, changed once')
}
{ // the old one is still on this phone: it goes first, whatever fails, and then the new one takes its place
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'offline'; const q = page(ph, sv, ck)
  await q.add(shot('old'), bytes()); await q.add(again('new', 'old'), bytes()); await q.add(again('newer', 'new'), bytes()); await settle()
  assert.ok(!sv.calls.includes('send new'), 'not before the old one'); sv.mode = 'ok'; q.kick(); await settle()
  assert.deepEqual([...sv.saved.keys()], ['old', 'new', 'newer']); assert.deepEqual([...sv.saved.values()].map((p) => !!p.deleted), [true, true, false])
  console.log('ok - taken again before the first one was sent')
}
{ // undone on the phone: never sent = the old one was never touched, and one taken instead of it goes for the first one; on its way = given back on the API
  const ph = phone(), sv = server(), ck = clock(), sent = []; const q = page(ph, sv, ck, { onSent: (p) => sent.push(p.id) }); await q.add(shot('old'), bytes()); await settle()
  sv.mode = 'offline'; await q.add(shot('x'), bytes()); await q.add(shot('y'), bytes()); await settle() // the line is dead: these wait and nothing else is tried
  await q.add(again('new', 1), bytes()); await q.add(again('newer', 'new'), bytes()); await q.remove('new')
  assert.equal(ph.photos.get('newer').replaces, 1); await q.remove('newer'); assert.ok(!sv.saved.get('old').deleted); sv.mode = 'ok'; q.kick(); await settle()
  let release; sv.gate = new Promise((r) => { release = r }); await q.add(again('z', 1), bytes()); await settle(); await q.remove('z'); release(); await settle()
  assert.ok(sv.calls.includes('undo 1')); assert.equal(sv.saved.get('old').deleted, false); assert.equal(sv.saved.get('z').deleted, true); assert.equal(sent.at(-1), 1, 'the screen gets the old one back'); assert.equal(ph.photos.size, 0)
  console.log('ok - a retake taken back leaves the old photo')
}
{ // the undo itself waits for the signal, also through a reload; and one put in another box is no longer a change of the old one
  const ph = phone(), sv = server(), ck = clock(); const q1 = page(ph, sv, ck); await q1.add(shot('old'), bytes()); await settle()
  let release; sv.gate = new Promise((r) => { release = r }); await q1.add(again('new', 1), bytes()); await settle(); await q1.remove('new')
  const undo = sv.api.remove; sv.api.remove = async () => { throw new Error('<no response>') }; release(); await settle(); q1.stop(); assert.equal(ph.photos.get('new').replaced, 1)
  sv.api.remove = undo; const q2 = page(ph, sv, clock()); await q2.load(); await settle(); assert.equal(sv.saved.get('old').deleted, false); assert.equal(sv.saved.get('new').deleted, true)
  sv.mode = 'offline'; await q2.add(again('b', 1), bytes()); await settle(); await q2.move('b', { box_number: 2 }); sv.mode = 'ok'; q2.kick(); await settle()
  assert.equal(sv.saved.get('b').box_number, 2); assert.equal(sv.saved.get('old').deleted, false)
  console.log('ok - an undo is not lost; moved to another box it changes nothing')
}

const yes = (box_number = 1, order_id = 7) => ({ id: `y${++n}`, order_id, box_number, box_label: null, box_ref: null, at: ++n, user_id: 1, user_name: 'Erick' })
{ // "sí, es todo": only after every photo of that box is saved, through a whole box without signal and a reload; the packed one does not hold it
  const ph = phone(), sv = server(), ck = clock(); sv.mode = 'offline'
  const q = page(ph, sv, ck)
  for (const id of ['a', 'b', 'c']) await q.add({ ...shot(id), kind: 'table' }, bytes())
  await q.addConfirm(yes()); await q.add({ ...shot('p'), kind: 'packed' }, bytes()); await q.add({ ...shot('z', 2), kind: 'table' }, bytes()); await settle()
  assert.ok(!sv.calls.some((c) => c.startsWith('confirm'))); q.stop()
  const said = [], r = page(ph, sv, ck, { onConfirm: (c) => said.push(c.box_number) }); await r.load(); assert.equal(r.confirms().length, 1, 'kept')
  sv.mode = 'ok'; r.kick(); await settle(); await settle()
  assert.equal(sv.confirmed.with >= 3, true, 'with all of them there'); assert.deepEqual([said, r.confirms().length, ph.said.size, r.list().length], [[1], 0, 0, 0])
  console.log('ok - "es todo" goes after its photos, also without signal')
}
{ // a photo that was refused holds it: the evidence is not complete. One taken after it does not
  const ph = phone(), sv = server(), ck = clock(), q = page(ph, sv, ck)
  await q.add({ ...shot('a', 9), kind: 'table' }, bytes()); await settle(); await q.addConfirm(yes(9)); await settle()
  assert.equal(sv.confirmed, undefined); await q.move('a', { box_number: 2 }); await settle(); await settle(); assert.equal(q.confirms().length, 0)
  sv.mode = 'portal'; await q.addConfirm(yes(3)); await settle(); assert.equal(q.confirms().length, 1, 'a hotel page is not a yes'); sv.mode = 'ok'; q.kick(); await settle(); assert.equal(q.confirms().length, 0)
  console.log('ok - "es todo" waits for a refused photo')
}
{ // the boxes changed: dropped, the box shows as not finished. Its photos removed: it is not said of others. Said twice: once
  const ph = phone(), sv = server(), ck = clock(), q = page(ph, sv, ck); sv.changed = true
  await q.addConfirm(yes()); await settle(); assert.deepEqual([q.confirms().length, ph.said.size, sv.confirmed], [0, 0, undefined]); sv.changed = false
  sv.mode = 'offline'; await q.add({ ...shot('a'), kind: 'table' }, bytes()); await q.addConfirm(yes()); await q.addConfirm(yes()); assert.equal(q.confirms().length, 1)
  await q.removeConfirm({ order_id: 7, box_number: 1 }); assert.deepEqual([q.confirms().length, ph.said.size], [0, 0]); sv.mode = 'ok'; q.kick(); await settle(); assert.equal(sv.confirmed, undefined)
  console.log('ok - "es todo" taken back')
}
