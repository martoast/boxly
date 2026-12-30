<template>
  <div class="pk" :lang="lang" @click.capture="notYet" @pointerdown.capture="notYet">
    <!-- 3. SCAN, one at a time -->
    <PickupScan v-if="step === 'scan' && scanning" ref="camera" :state="scan.state.value" :now="scan.now.value" :photo="scan.photo.value" :t="t" :index="customers" :ask="scan.askCustomers" :send="scan.send" :shot="scan.shot" :want="scan.wantAnyway" :another="scan.another" :stays="scan.stays" @done="step = 'look'" @back="recount" />

    <!-- only for what was kept without a signal: one by one, before the finish -->
    <section v-else-if="step === 'scan' && asking" class="s dark">
      <div class="cam"><img v-if="kept" :src="kept" alt=""></div>
      <div class="hud"><p class="say">{{ t.questions(questions(scan.state.value) || 1) }}</p></div>
      <PickupWhose v-if="scan.state.value.now" :key="scan.state.value.now.id" :item="scan.state.value.now" :t="t" :index="customers" :ask="scan.askCustomers" @pick="(e) => scan.send({ type: 'pick', ...e })" @unknown="(e) => scan.send({ type: 'unknown', ...e })" @other="(e) => scan.send({ type: 'other', ...e })" @retake="scan.send({ type: 'retake' })" />
      <div v-else class="foot"><span class="got">✓ {{ scan.state.value.note?.name || t.saved }}</span></div>
    </section>

    <!-- 1. HOME -->
    <section v-else-if="step === 'home'" class="s" :style="passing && { visibility: 'hidden' }">
      <div v-if="boss" class="top"><button type="button" class="back" :aria-label="t.back" @click="leave(SAN_DIEGO)"><ChevronLeftIcon /></button></div>
      <div v-else class="top"><span>{{ t.hi(me) }}</span><button type="button" class="menu" :aria-label="t.menu" @click="menu = true">☰</button></div>
      <div class="mid">
        <template v-if="home === 'some'"><div class="num">{{ expected }}</div><h1>{{ t.packages(expected) }}</h1></template>
        <h1 v-else-if="home === 'count'">{{ t.countThem }}</h1>
        <h1 v-else-if="home === 'theirs'">{{ t.already(firstName(other?.by)) }}</h1>
        <template v-else-if="home === 'none'"><h1>{{ t.none }}</h1><p>{{ t.noneHint }}</p></template>
        <template v-else-if="home === 'failed'"><h1>{{ t.offline }}</h1><p>{{ t.offlineHint }}</p></template>
      </div>
      <p v-if="error" class="bad" role="alert">{{ error }}</p>
      <button v-if="home === 'failed'" type="button" class="b" :disabled="busy" @click="load">{{ t.retry }}</button>
      <button v-else-if="home === 'some' || home === 'count'" type="button" class="b" :disabled="busy" @click="begin(false)">{{ t.start }}</button>
      <button v-else-if="home === 'theirs'" type="button" class="b" :disabled="busy" @click="begin(true)">{{ t.join }}</button>
      <button v-if="home && !boss" type="button" class="l" @click="go('scans')">{{ t.else }}</button>
    </section>

    <!-- somebody is on it already -->
    <section v-else-if="step === 'join'" class="s">
      <div class="top" />
      <div class="mid"><h1>{{ t.already(firstName(other?.by)) }}</h1></div>
      <p v-if="error" class="bad" role="alert">{{ error }}</p>
      <button type="button" class="b" :disabled="busy" @click="begin(true)">{{ t.join }}</button>
      <button type="button" class="g" @click="boss ? leave(SAN_DIEGO) : step = 'home'">{{ t.notNow }}</button>
    </section>

    <!-- 2. COUNT, at the counter, before paying -->
    <section v-else-if="['count', 'howmany', 'show'].includes(step)" class="s">
      <div class="top"><button type="button" class="back" :aria-label="t.back" @click="back"><ChevronLeftIcon /></button></div>
      <template v-if="step === 'count'">
        <div class="mid"><h1>{{ t.did }}</h1><div class="num" style="margin-top:14px">{{ expected }}</div><p>{{ t.before }}</p></div>
        <button type="button" class="b" @click="counted(expected, 'all')">{{ t.yes(expected) }}</button>
        <button type="button" class="g" @click="howMany">{{ t.no }}</button>
      </template>
      <template v-else-if="step === 'howmany'">
        <div class="mid">
          <h1>{{ t.howMany }}</h1>
          <div class="step">
            <button type="button" :aria-label="t.less" @pointerdown="hold(-1)" @pointerup="release" @pointerleave="release" @pointercancel="release" @click="byKey($event, -1)" @contextmenu.prevent>−</button>
            <input :value="have" type="text" inputmode="numeric" maxlength="3" :aria-label="t.howMany" @focus="$event.target.select()" @input="typeCount">
            <button type="button" :aria-label="t.more" @pointerdown="hold(1)" @pointerup="release" @pointerleave="release" @pointercancel="release" @click="byKey($event, 1)" @contextmenu.prevent>+</button>
          </div>
        </div>
        <button type="button" class="b" :disabled="expected == null && !have" @click="haveCounted">{{ t.have(have) }}</button>
      </template>
      <!-- the numbers, for the clerk to read: the whole screen, large -->
      <ul v-else-if="reading" class="numbers" lang="en"><li v-for="x in numbers" :key="x">{{ x.slice(0, -4) }}<b>{{ x.slice(-4) }}</b></li></ul>
      <template v-else>
        <div class="mid">
          <h1>{{ t.show }}</h1>
          <div class="card" lang="en">
            <small>{{ t.card }}</small>
            <table><tbody><tr><td>{{ t.told }}</td><td>{{ expected }}</td></tr><tr><td>{{ t.received }}</td><td>{{ have }}</td></tr><tr><td>{{ t.find }}</td><td>{{ expected - have }}</td></tr></tbody></table>
          </div>
          <button v-if="numbers.length" type="button" class="l" @click="reading = true">{{ t.showNumbers }}</button>
        </div>
        <button type="button" class="b" @click="counted(expected, 'rest_given')">{{ t.rest }}</button>
        <button type="button" class="g" @click="notAll">{{ t.notAll }}</button>
      </template>
    </section>

    <!-- 4. LOOK -->
    <section v-else-if="step === 'look'" class="s">
      <div class="top" />
      <div class="mid"><div class="num">{{ missing }}</div><h1>{{ t.left }}</h1><p>{{ t.van }}</p></div>
      <button type="button" class="b" @click="step = 'scan'">{{ t.them(missing) }}</button>
      <button type="button" class="g" @click="cantFind">{{ t.cantFind(missing) }}</button>
    </section>

    <!-- 5. DONE -->
    <section v-else-if="step === 'done'" class="s green">
      <div class="top" />
      <div class="mid">
        <div class="tick"><svg width="70" height="70" viewBox="0 0 24 24" fill="none" stroke="#15803d" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.8l5 5L19.5 7" /></svg></div>
        <h1 class="big">{{ t.all(end.total) }}</h1><p>{{ t.youreDone(me) }}</p>
      </div>
      <button type="button" class="b" @click="close">{{ t.close }}</button>
      <button type="button" class="l" :style="{ visibility: held ? 'visible' : 'hidden' }" @click="goOn(1)">{{ t.oneMore }}</button>
    </section>
    <section v-else-if="step === 'told'" class="s">
      <!-- none at all: nothing to go on scanning, only the number to correct -->
      <div class="top"><button v-if="held && !end.counted" type="button" class="back" :aria-label="t.back" @click="undoNone"><ChevronLeftIcon /></button></div>
      <div class="mid"><h1>{{ t.take }}</h1><p>{{ t.knows(end.left) }}<br>{{ t.youreDone(me) }}</p></div>
      <button type="button" class="b" @click="close">{{ t.close }}</button>
      <button v-if="end.counted" type="button" class="l" :style="{ visibility: held ? 'visible' : 'hidden' }" @click="goOn(0)">{{ t.found(end.left) }}</button>
    </section>
    <section v-else class="s"><div class="mid"><p>{{ t.wait }}</p></div></section>

    <div v-if="menu" class="cover" @click.self="menu = false">
      <div class="sheet" role="dialog" aria-modal="true" :aria-label="t.menu">
        <button v-for="p in pages" :key="p" type="button" class="pick one" style="margin-top:8px" @click="go(p)">{{ t.pages[p] }}</button>
        <button v-if="!admin" type="button" class="pick one" style="margin-top:8px" @click="logout">{{ t.pages.out }}</button>
        <button type="button" class="l" @click="menu = false">{{ t.close }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * "PICKUP" ON RAILS (Alex 2026-12-29): the warehouse's start page. One thing on the screen, one big button: how many wait at the PO box →
 * count them at the counter → scan them one at a time → done. Leaving, a call, a reload or a locked phone come back to the same step and
 * count: the visit is on the API (mailbox-check/visits), what happened on this phone is in its memory (composables/usePickupScan).
 */
import '~/components/pickup/pickup.css'
import { ChevronLeftIcon } from '@heroicons/vue/24/solid'
import PickupScan from '~/components/pickup/PickupScan.vue'
import PickupWhose from '~/components/pickup/PickupWhose.vue'
import { indexCustomers } from '~/utils/customerSearch'
import { TAP_MS, done, drained, left, questions } from '~/utils/pickupScan'
import { allNumbers, firstName, pickupLang, pickupText, stepOf } from '~/utils/pickupVisit'
import { HOME, SAN_DIEGO } from '~/utils/warehouseHome'
import { retryable, withRetry } from '~/utils/labelUploadOutbox'
import { loadCv } from '~/utils/labelQuad'
import { scanPhotoSrc } from '~/utils/scanPhoto'

const props = defineProps({ admin: { type: Boolean, default: false } })
const { $customFetch } = useNuxtApp()
const user = useState('user')
const ns = props.admin ? '/admin' : '/employee'
const boss = !props.admin && useSeesAll() // comes from his San Diego page, straight into it, and goes back to his home
const passing = ref(boss && !!useRoute().query.go) // on his way through the first screen: it is not shown
const leave = (to) => navigateTo(to, { replace: true })
const api = (path = '', opts) => $customFetch(`${ns}/mailbox-check${path}`, opts)
const lang = computed(() => pickupLang(user.value, props.admin))
const t = computed(() => pickupText(lang.value))
const me = computed(() => firstName(user.value?.name))

const step = ref('home') // home | join | count | howmany | show | scan | look | done | told
const home = ref('') // '' (loading) | some | count | none | theirs (somebody is scanning what waited) | failed
const expected = ref(null)
const visit = ref(null)
const other = ref(null)
const have = ref(0)
const numbers = ref([])
const busy = ref(false)
const error = ref('')
const menu = ref(false)
const reading = ref(false) // the numbers for the clerk, large
const end = ref({ total: 0, left: 0 })
const camera = ref(null)
const customers = shallowRef(null) // name and city, once per session, in memory only
const names = new Map()

const scan = usePickupScan({ ns, location: props.admin || boss ? 'san_diego' : null, nameOf: (id) => names.get(id), onSignal: (k) => camera.value?.signal(k), onAgain: () => camera.value?.rearm() })
const scanning = computed(() => ['aim', 'reading', 'saving', 'ask', 'wrap'].includes(scan.state.value?.phase))
const asking = computed(() => scan.state.value?.phase === 'questions')
const kept = computed(() => scan.photo.value || scanPhotoSrc(scan.state.value?.now?.photo) || '')
const missing = computed(() => (scan.state.value ? left(scan.state.value) : 0))

// ---- A DOUBLE TAP (gloves, a slow phone) IS ONE TAP: the buttons of every screen are in the same place, and three quick ones used to end the
// pickup and report everything missing. Nothing is taken until a new screen has been there a moment, and until the tapping stops.
const NEW_SCREEN_MS = 600, STILL_TAPPING_MS = 350, PAINTED_MS = 250 // and a slow phone paints late
let openAt = 0
const changed = () => { openAt = performance.now() + (asking.value || scan.state.value?.phase === 'ask' ? TAP_MS : NEW_SCREEN_MS); requestAnimationFrame(() => { openAt = Math.max(openAt, performance.now() + PAINTED_MS) }) }
provide('pickup-changed', changed)
watch(() => [step.value, home.value, menu.value, reading.value, scan.state.value?.phase === 'ask' || asking.value ? scan.state.value.now?.id : ''].join(), changed, { flush: 'post' })
const notYet = (e) => {
  if (!e.isTrusted || e.timeStamp >= openAt) return // not a finger: the iPhone's haptic switch
  e.stopPropagation()
  e.preventDefault()
  openAt = Math.max(openAt, e.timeStamp + STILL_TAPPING_MS)
}

// ---- what this phone still has to tell the API about the visit (no signal at the counter or at the end) ----
const PENDING = 'boxly-pickup-visit'
let pending = null // { id, counted?, clerk_answer?, recount?, end?: {total, left}, closed?, cancel? }
const readPending = () => { try { pending = JSON.parse(localStorage.getItem(PENDING) || 'null') } catch { pending = null } }
const setPending = (p) => { pending = p; try { p ? localStorage.setItem(PENDING, JSON.stringify(p)) : localStorage.removeItem(PENDING) } catch {} }

const ended = new Set() // visits finished here: an answer on its way must not open them again
const load = async () => {
  if (home.value === 'failed') busy.value = true
  error.value = ''
  readPending()
  try {
    if (pending?.cancel) { await api(`/visits/${pending.id}/finish`, { method: 'POST', body: { cancel: true } }).catch((e) => { if (retryable(e)) throw e }); setPending(null) }
    const current = await api('/visits/current')
    if (step.value !== 'home') return // he has already started
    const open = current.visit, v = ended.has(open?.id) ? null : open
    if (!current.enabled && !v) return boss ? leave(SAN_DIEGO) : go(props.admin ? 'check' : 'scans', true) // the API's own setting is off for this person
    const w = current.waiting
    expected.value = w?.count || null
    numbers.value = allNumbers(w)
    other.value = v ? null : current.others?.[0] || null
    home.value = !w || w.state === 'none' ? (other.value ? 'theirs' : 'none') : w.state === 'stopped' ? 'count' : 'some'
    if (pending && pending.id !== open?.id) setPending(null) // closed on the API: over
    if (v && !(pending?.end && pending.closed)) await resume(v)
    else if (pending?.end) { await scan.open(open); void tellFinish() } // done and closed here; its last scans are still being sent
    else await scan.recover()
  } catch (e) {
    console.error('[pickup]', e)
    if (step.value === 'home') home.value = 'failed'
  } finally {
    busy.value = false
  }
}
/** The same step and count as when he left. */
const resume = async (v) => {
  if (pending?.id === v.id && pending.counted != null && (v.counted == null || pending.recount)) { v = { ...v, counted: pending.counted, clerk_answer: pending.clerk_answer }; void sendCount() }
  visit.value = v
  void loadCustomers() // before the first label: its customer's name is said from this list
  expected.value = v.expected
  const at = v.scanned || pending?.end ? null : counterStep(v)
  if (at) { have.value = at.have; asked.value = at.asked; step.value = at.step; return }
  if (stepOf(v) !== 'scan') { have.value = v.expected ?? 0; asked.value = false; step.value = v.expected == null ? 'howmany' : 'count'; return }
  await scan.open(v)
  if (pending?.end) { // finished here, not yet there
    end.value = pending.end
    step.value = pending.end.left ? 'told' : 'done'
    holdOn()
  } else step.value = 'scan'
}

const begin = async (join) => {
  if (other.value && !join) { step.value = 'join'; return }
  busy.value = true
  error.value = ''
  try {
    if (pending?.end) await tellFinish()
    const res = await api('/visits', { method: 'POST', body: join ? { join: other.value.id } : {} })
    await resume(res.visit)
  } catch (e) {
    if (e?.status === 409 && e.data?.others?.length) { other.value = e.data.others[0]; step.value = 'join' } else error.value = `${t.value.offline}. ${t.value.offlineHint}`
  } finally {
    busy.value = false
  }
}

// ---- the counter ------------------------------------------------------------------------------
const asked = ref(false) // the clerk has looked: the number he has now is the last word
// the phone may close the page while the clerk is looking: the same step and number again
const COUNTER = 'boxly-pickup-counter'
const counterStep = (v) => { try { const m = JSON.parse(localStorage.getItem(COUNTER) || 'null'); return m?.id === v.id && ['count', 'howmany', 'show'].includes(m.step) && (m.step !== 'show' || m.have < v.expected) ? m : null } catch { return null } }
watch([step, have, asked], () => { try { visit.value && ['count', 'howmany', 'show'].includes(step.value) ? localStorage.setItem(COUNTER, JSON.stringify({ id: visit.value.id, step: step.value, have: have.value, asked: asked.value })) : step.value !== 'home' && localStorage.removeItem(COUNTER) } catch {} })
const howMany = () => { asked.value = false; step.value = 'howmany' }
const notAll = () => { asked.value = true; step.value = 'howmany' }
/** One arrow, always one step back. From the first one: started by mistake, nothing is recorded. */
const back = () => {
  if (reading.value) reading.value = false
  else if (step.value === 'show') howMany()
  else if (step.value === 'howmany' && asked.value) { asked.value = false; step.value = have.value < expected.value ? 'show' : 'count' }
  else if (step.value === 'howmany' && expected.value != null) step.value = 'count'
  else void notNow()
}
const notNow = async () => {
  setPending({ id: visit.value.id, cancel: true })
  visit.value = null
  scan.forget()
  home.value = ''
  step.value = 'home'
  passing.value = boss
  await load()
  if (boss && !pending) return leave(SAN_DIEGO)
  passing.value = false
}
/** From the camera, with nothing scanned yet: what he said was wrong. */
const recount = () => { have.value = visit.value.counted ?? 0; asked.value = false; step.value = expected.value != null && visit.value.counted === expected.value ? 'count' : 'howmany' }
let holding = null
const change = (d) => { have.value = Math.max(0, Math.min(999, have.value + d)) }
const hold = (d) => { release(); change(d); holding = setTimeout(function more() { change(d); holding = setTimeout(more, 90) }, 450) }
const release = () => { clearTimeout(holding); holding = null }
const byKey = (e, d) => { if (e.detail === 0) change(d) } // keyboard and screen readers have no pointer
const typeCount = (e) => { have.value = Math.min(999, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0); e.target.value = String(have.value) }
const haveCounted = () => {
  if (expected.value == null || have.value >= expected.value) return counted(have.value, asked.value ? 'rest_given' : 'all')
  if (asked.value) return counted(have.value, 'not_there')
  step.value = 'show'
}
const counted = async (n, answer) => {
  const extra = expected.value != null && n > expected.value
  saveCount(n, answer)
  if (!n) return finish(0, expected.value || 0)
  await scan.open(visit.value)
  if (extra) scan.thanks()
  step.value = 'scan'
}
/** A number given before is corrected: `recount` says it is not an old answer arriving late. */
const saveCount = (n, answer) => {
  const again = visit.value.counted != null
  visit.value = { ...visit.value, counted: n, clerk_answer: answer }
  setPending({ id: visit.value.id, counted: n, clerk_answer: answer, ...(again || pending?.recount ? { recount: true } : {}) })
  scan.recounted()
  void sendCount()
}
let counting = null // one at a time, and always the last number
const sendCount = () => (counting ??= (async () => {
  const { id } = pending
  let sent = pending
  const fresh = () => pending?.id === id && !pending.cancel && (pending.counted !== sent.counted || pending.clerk_answer !== sent.clerk_answer)
  try {
    do {
      await withRetry(() => { if (fresh()) sent = pending; return api(`/visits/${id}`, { method: 'PATCH', body: { counted: sent.counted, clerk_answer: sent.clerk_answer, recount: sent.recount, scanning: true } }) }, { sleep: scan.sleep })
    } while (fresh())
  } catch (e) { console.error('[pickup] count', e) } finally { counting = null }
})())
const loadCustomers = async () => {
  if (customers.value) return
  try {
    const list = (await withRetry(() => $customFetch(`${ns}/label-scans/customers`), { sleep: scan.sleep })).data.map(([id, name, city]) => ({ id, name, city }))
    list.forEach((c) => names.set(c.id, c.name))
    customers.value = indexCustomers(list)
  } catch (e) { console.warn('[pickup] customers: searching on the API instead', e?.status) }
}

// ---- the end ----------------------------------------------------------------------------------
const cantFind = () => { step.value = 'scan'; scan.send({ type: 'finish' }) }
const finish = (total, notFound) => {
  end.value = { total, left: notFound, counted: visit.value.counted, clerk_answer: visit.value.clerk_answer }
  ended.add(visit.value.id)
  setPending({ ...pending, id: visit.value.id, end: end.value })
  step.value = notFound ? 'told' : 'done'
  holdOn()
}
/**
 * NOT TOLD AT ONCE: a moment to say "I found it" or "I have one more" before the team gets a mail. Told when he closes, when the moment is
 * over, or when he puts the phone away.
 */
const HOLD_MS = { told: 10_000, done: 60_000 }
const held = ref(false)
let holdTimer = null
const holdOn = () => { held.value = true; clearTimeout(holdTimer); holdTimer = setTimeout(tellNow, HOLD_MS[step.value]) }
const letGo = () => { clearTimeout(holdTimer); held.value = false }
const tellNow = () => { letGo(); return tellFinish() }
const takeBack = () => { letGo(); ended.delete(visit.value.id); const { end: _, ...rest } = pending; setPending(rest) }
const goOn = (add) => {
  takeBack()
  scan.send({ type: 'more', add })
  const n = scan.state.value.target, { clerk_answer: said } = visit.value
  if (add) saveCount(n, said === 'not_there' && n >= expected.value ? 'rest_given' : said)
  step.value = 'scan'
}
const undoNone = () => { takeBack(); have.value = 0; asked.value = true; step.value = 'howmany' }
watch(() => scan.state.value?.phase, (p) => { if (p === 'end' && ['scan', 'look'].includes(step.value)) finish(done(scan.state.value), missing.value) })
// THE API IS TOLD LAST: only when every kept scan is there. A visit finished with packages still on this phone would look like packages missing.
let telling = null
const tellFinish = () => (telling ??= (async () => {
  await null // so `telling` is set before this can end
  try {
    const s = scan.state.value
    if (held.value || !pending?.end || (s && s.visit === pending.id && !drained(s))) return
    await counting
    if (held.value || !pending?.end) return // he goes on
    const { id, end: told, recount: again } = pending
    await withRetry(() => api(`/visits/${id}/finish`, { method: 'POST', body: { counted: told.counted, clerk_answer: told.clerk_answer, recount: again } }), { sleep: scan.sleep })
    setPending(null)
    scan.forget()
    visit.value = null
  } catch (e) {
    console.error('[pickup] finish', e)
    if (!retryable(e)) { setPending(null); scan.forget() } // closed already
  } finally {
    telling = null
  }
})())
watch(() => !!scan.state.value && drained(scan.state.value), (ok) => { if (ok && pending?.end) void tellFinish() })
const close = async () => {
  if (pending) setPending({ ...pending, closed: true })
  home.value = ''
  step.value = 'home'
  await Promise.race([tellNow(), new Promise((r) => setTimeout(r, 4000))]) // what waits now is counted without this one
  if (boss && !pending) return leave(HOME) // told; without a signal he stays, so it can be
  await load()
}

// two people in one visit: what the other one scanned counts here too
let polling = null
const look = async () => {
  if (!document.hidden && step.value === 'home' && home.value === 'failed' && !busy.value) return void load()
  // finished, and not all of it is there yet: a small question says whether the signal is back (phones do not always)
  if (!document.hidden && pending?.end) { try { await api('/visits/current', { query: { waiting: 0 } }); scan.alive(); void tellFinish() } catch {} return }
  if (!['scan', 'look'].includes(step.value) || document.hidden || !scan.state.value) return
  const before = scan.settled()
  try {
    const { visit: v } = await api('/visits/current', { query: { waiting: 0 } })
    scan.alive()
    if (v) { if (!counting) scan.sync(v, before) }
    else if (visit.value && !busy.value && scan.state.value?.phase !== 'ask') await endedByOther(visit.value.id)
  } catch {}
}
/** The other one in this pickup finished it: the same end here, with what the API has (asking it to finish again changes nothing). */
const endedByOther = async (id) => {
  const { visit: v } = await api(`/visits/${id}/finish`, { method: 'POST', body: {} })
  if (visit.value?.id !== id || !['scan', 'look'].includes(step.value)) return
  end.value = { total: v.scanned, left: v.left_count || 0, counted: v.counted, clerk_answer: v.clerk_answer }
  ended.add(id)
  setPending({ id, end: end.value })
  step.value = end.value.left ? 'told' : 'done'
  void tellFinish()
}

// ---- everything else --------------------------------------------------------------------------
const PATHS = props.admin ? { scans: '/app/admin/label-scans', check: '/app/admin/mailbox-check' }
  : { scans: '/app/employee/label-scans', check: '/app/employee/mailbox-check', boxes: '/app/employee/box-photos', map: '/app/employee/map', drops: '/app/employee/drop-off-receipts' }
const pages = Object.keys(PATHS)
const go = (p, replace = false) => navigateTo(PATHS[p], { replace })
const logout = async () => { try { await $customFetch('/auth/logout', { method: 'POST' }) } catch {} user.value = null; await navigateTo('/login') }

const onBack = () => { if (document.hidden && held.value) void tellNow(); if (!document.hidden && step.value === 'home' && !busy.value) void load() }
const onOnline = () => { if (step.value === 'home' && home.value === 'failed' && !busy.value) void load(); else if (pending?.end) void tellFinish(); else if (pending && visit.value) void sendCount() }
const route = useRoute()
onMounted(async () => {
  // ready before he needs them: the reader, the label finder
  void scan.warmReader()
  loadCv().catch(() => {})
  polling = setInterval(look, 20_000)
  document.addEventListener('visibilitychange', onBack)
  window.addEventListener('online', onOnline)
  await load()
  // he said "start" on the page before: not once more here. Reloading later does not start another
  if (!boss || !route.query.go) return
  window.history.replaceState(window.history.state, '', route.path)
  if (step.value === 'home' && ['some', 'count', 'theirs'].includes(home.value)) await begin(false)
  passing.value = false
})
onBeforeUnmount(() => { release(); clearTimeout(holdTimer); clearInterval(polling); document.removeEventListener('visibilitychange', onBack); window.removeEventListener('online', onOnline) })
</script>
