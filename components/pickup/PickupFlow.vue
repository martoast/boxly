<template>
  <div class="pk" :lang="lang">
    <!-- 3. SCAN, one at a time -->
    <PickupScan v-if="step === 'scan' && scanning" ref="camera" :state="scan.state.value" :now="scan.now.value" :photo="scan.photo.value" :t="t" :index="customers" :ask="scan.askCustomers" :send="scan.send" :shot="scan.shot" :want="scan.wantAnyway" :another="scan.another" @done="step = 'look'" />

    <!-- only for what was kept without a signal: one by one, before the finish -->
    <section v-else-if="step === 'scan' && asking" class="s">
      <div class="top"><span class="dots"><i class="d" /><i class="d" /><i /></span><span>{{ t.questions(questions(scan.state.value)) }}</span></div>
      <div class="mid high"><PickupWhose :key="scan.state.value.now.id" :item="scan.state.value.now" :t="t" :index="customers" :ask="scan.askCustomers" @pick="(e) => scan.send({ type: 'pick', ...e })" @unknown="(e) => scan.send({ type: 'unknown', ...e })" @other="(e) => scan.send({ type: 'other', ...e })" /></div>
    </section>

    <!-- 1. HOME -->
    <section v-else-if="step === 'home'" class="s">
      <div class="top"><span>{{ t.hi(me) }}</span><button type="button" class="menu" :aria-label="t.menu" @click="menu = true">☰</button></div>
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
      <button v-if="home" type="button" class="l" @click="go('scans')">{{ t.else }}</button>
    </section>

    <!-- somebody is on it already -->
    <section v-else-if="step === 'join'" class="s">
      <div class="top" />
      <div class="mid"><h1>{{ t.already(firstName(other?.by)) }}</h1></div>
      <p v-if="error" class="bad" role="alert">{{ error }}</p>
      <button type="button" class="b" :disabled="busy" @click="begin(true)">{{ t.join }}</button>
      <button type="button" class="g" @click="step = 'home'">{{ t.notNow }}</button>
    </section>

    <!-- 2. COUNT, at the counter, before paying -->
    <section v-else-if="['count', 'howmany', 'show'].includes(step)" class="s">
      <div class="top"><span class="dots"><i class="d" /><i /><i /></span><span>{{ t.count }}</span></div>
      <template v-if="step === 'count'">
        <div class="mid"><h1>{{ t.did }}</h1><div class="num" style="margin-top:14px">{{ expected }}</div><p>{{ t.before }}</p></div>
        <button type="button" class="b" @click="counted(expected, 'all')">{{ t.yes(expected) }}</button>
        <button type="button" class="g" @click="step = 'howmany'">{{ t.no }}</button>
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
      <template v-else>
        <div class="mid">
          <h1>{{ t.show }}</h1>
          <div class="card" lang="en">
            <small>{{ t.card }}</small>
            <table><tbody><tr><td>{{ t.told }}</td><td>{{ expected }}</td></tr><tr><td>{{ t.received }}</td><td>{{ have }}</td></tr><tr><td>{{ t.find }}</td><td>{{ expected - have }}</td></tr></tbody></table>
            <template v-if="numbers.length"><small>{{ t.numbers }}</small><ul><li v-for="x in numbers" :key="x">{{ x }}</li></ul></template>
          </div>
        </div>
        <button type="button" class="b" @click="counted(expected, 'rest_given')">{{ t.rest }}</button>
        <button type="button" class="g" @click="counted(have, 'not_there')">{{ t.notThere }}</button>
      </template>
    </section>

    <!-- 4. LOOK -->
    <section v-else-if="step === 'look'" class="s">
      <div class="top"><span class="dots"><i class="d" /><i class="d" /><i class="d" /></span><span>{{ t.finish }}</span></div>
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
    </section>
    <section v-else-if="step === 'told'" class="s">
      <div class="top" />
      <div class="mid"><h1>{{ t.take }}</h1><p>{{ t.knows(end.left) }}<br>{{ t.youreDone(me) }}</p></div>
      <button type="button" class="b" @click="close">{{ t.close }}</button>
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
import PickupScan from '~/components/pickup/PickupScan.vue'
import PickupWhose from '~/components/pickup/PickupWhose.vue'
import { indexCustomers } from '~/utils/customerSearch'
import { done, drained, left, questions } from '~/utils/pickupScan'
import { allNumbers, firstName, pickupLang, pickupText, stepOf } from '~/utils/pickupVisit'
import { retryable, withRetry } from '~/utils/labelUploadOutbox'
import { loadCv } from '~/utils/labelQuad'

const props = defineProps({ admin: { type: Boolean, default: false } })
const { $customFetch } = useNuxtApp()
const user = useState('user')
const ns = props.admin ? '/admin' : '/employee'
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
const end = ref({ total: 0, left: 0 })
const camera = ref(null)
const customers = shallowRef(null) // name and city, once per session, in memory only
const names = new Map()

const scan = usePickupScan({ ns, location: props.admin ? 'san_diego' : null, nameOf: (id) => names.get(id), onSignal: (k) => camera.value?.signal(k), onAgain: () => camera.value?.rearm() })
const scanning = computed(() => ['aim', 'reading', 'saving', 'ask', 'wrap'].includes(scan.state.value?.phase))
const asking = computed(() => scan.state.value?.phase === 'questions' && scan.state.value.now)
const missing = computed(() => (scan.state.value ? left(scan.state.value) : 0))

// ---- what this phone still has to tell the API about the visit (no signal at the counter or at the end) ----
const PENDING = 'boxly-pickup-visit'
let pending = null // { id, counted?, clerk_answer?, end?: {total, left}, closed? }
const readPending = () => { try { pending = JSON.parse(localStorage.getItem(PENDING) || 'null') } catch { pending = null } }
const setPending = (p) => { pending = p; try { p ? localStorage.setItem(PENDING, JSON.stringify(p)) : localStorage.removeItem(PENDING) } catch {} }

const ended = new Set() // visits finished here: an answer on its way must not open them again
const load = async () => {
  if (home.value === 'failed') busy.value = true
  error.value = ''
  readPending()
  try {
    const current = await api('/visits/current')
    if (step.value !== 'home') return // he has already started
    const open = current.visit, v = ended.has(open?.id) ? null : open
    if (!current.enabled && !v) return go(props.admin ? 'check' : 'scans', true) // the API's own setting is off for this person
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
  if (pending?.id === v.id && v.counted == null && pending.counted != null) { v = { ...v, counted: pending.counted, clerk_answer: pending.clerk_answer }; void sendCount() }
  visit.value = v
  void loadCustomers() // before the first label: its customer's name is said from this list
  expected.value = v.expected
  if (stepOf(v) !== 'scan') { have.value = v.expected ?? 0; step.value = v.expected == null ? 'howmany' : 'count'; return }
  await scan.open(v)
  if (pending?.end) { // finished here, not yet there
    end.value = pending.end
    step.value = pending.end.left ? 'told' : 'done'
    void tellFinish()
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
let holding = null
const change = (d) => { have.value = Math.max(0, Math.min(999, have.value + d)) }
const hold = (d) => { release(); change(d); holding = setTimeout(function more() { change(d); holding = setTimeout(more, 90) }, 450) }
const release = () => { clearTimeout(holding); holding = null }
const byKey = (e, d) => { if (e.detail === 0) change(d) } // keyboard and screen readers have no pointer
const typeCount = (e) => { have.value = Math.min(999, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0); e.target.value = String(have.value) }
const haveCounted = () => {
  if (expected.value == null || have.value >= expected.value) return counted(have.value, 'all')
  step.value = 'show'
}
const counted = async (n, answer) => {
  const extra = expected.value != null && n > expected.value
  visit.value = { ...visit.value, counted: n, clerk_answer: answer }
  setPending({ id: visit.value.id, counted: n, clerk_answer: answer })
  void sendCount()
  if (!n) return finish(0, expected.value || 0)
  await scan.open(visit.value)
  if (extra) scan.thanks()
  step.value = 'scan'
}
let countSent = Promise.resolve()
const sendCount = () => {
  const { id, counted: n, clerk_answer } = pending
  countSent = withRetry(() => api(`/visits/${id}`, { method: 'PATCH', body: { counted: n, clerk_answer, scanning: true } }), { sleep: scan.sleep }).catch((e) => console.error('[pickup] count', e))
  return countSent
}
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
  void tellFinish()
}
watch(() => scan.state.value?.phase, (p) => { if (p === 'end' && ['scan', 'look'].includes(step.value)) finish(done(scan.state.value), missing.value) })
// THE API IS TOLD LAST: only when every kept scan is there. A visit finished with packages still on this phone would look like packages missing.
let telling = null
const tellFinish = () => (telling ??= (async () => {
  await null // so `telling` is set before this can end
  try {
    const s = scan.state.value
    if (!pending?.end || (s && s.visit === pending.id && !drained(s))) return
    await countSent
    const { id, end: told } = pending
    await withRetry(() => api(`/visits/${id}/finish`, { method: 'POST', body: { counted: told.counted, clerk_answer: told.clerk_answer } }), { sleep: scan.sleep })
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
  await load()
}

// two people in one visit: what the other one scanned counts here too
let polling = null
const look = async () => {
  if (!document.hidden && step.value === 'home' && home.value === 'failed' && !busy.value) return void load()
  // finished, and not all of it is there yet: a small question says whether the signal is back (phones do not always)
  if (!document.hidden && pending?.end) { try { await api('/visits/current', { query: { waiting: 0 } }); scan.alive(); void tellFinish() } catch {} return }
  if (!['scan', 'look'].includes(step.value) || document.hidden || !scan.state.value) return
  const asked = scan.settled()
  try {
    const { visit: v } = await api('/visits/current', { query: { waiting: 0 } })
    scan.alive()
    if (v) scan.sync(v, asked)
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
  : { scans: '/app/employee/label-scans', check: '/app/employee/mailbox-check', map: '/app/employee/map', drops: '/app/employee/drop-off-receipts' }
const pages = Object.keys(PATHS)
const go = (p, replace = false) => navigateTo(PATHS[p], { replace })
const logout = async () => { try { await $customFetch('/auth/logout', { method: 'POST' }) } catch {} user.value = null; await navigateTo('/login') }

const onBack = () => { if (!document.hidden && step.value === 'home' && !busy.value) void load() }
const onOnline = () => { if (step.value === 'home' && home.value === 'failed' && !busy.value) void load(); else if (pending?.end) void tellFinish(); else if (pending && visit.value) void sendCount() }
onMounted(() => {
  void load()
  // ready before he needs them: the reader, the label finder
  void scan.warmReader()
  loadCv().catch(() => {})
  polling = setInterval(look, 20_000)
  document.addEventListener('visibilitychange', onBack)
  window.addEventListener('online', onOnline)
})
onBeforeUnmount(() => { release(); clearInterval(polling); document.removeEventListener('visibilitychange', onBack); window.removeEventListener('online', onOnline) })
</script>
