<template>
  <!-- One number, one big button, two quiet rows. The rest is behind the menu -->
  <div class="pk" :lang="lang">
    <section class="s">
      <div class="top"><span>{{ t.hi(firstName(user?.name)) }}</span><button type="button" class="menu" :aria-label="t.menu" @click="menu = true">☰</button></div>
      <div class="mid" aria-live="polite">
        <template v-if="state === 'some'"><div class="num">{{ count.missing }}</div><h1>{{ t.boxes(count.missing) }}</h1></template>
        <template v-else-if="state === 'done'"><h1>{{ t.allDone }}</h1><p>{{ t.have(count.total) }}</p><NuxtLink to="/app/employee/box-photos" class="g">{{ t.see }}</NuxtLink></template>
        <h1 v-else-if="state === 'none'">{{ t.none }}</h1>
        <template v-else-if="state === 'failed'"><h1>{{ t.offline }}</h1><p>{{ t.offlineHint }}</p></template>
      </div>
      <NuxtLink v-if="refused" to="/app/employee/box-photos" class="note" role="alert">{{ t.notSaved(refused) }}</NuxtLink>
      <p v-else-if="trouble" class="note" role="status">{{ trouble }}</p>
      <button v-if="state === 'some'" type="button" class="b" @click="start">{{ t.start }}</button>
      <button v-else-if="state === 'failed'" type="button" class="b" @click="load(); look()">{{ t.retry }}</button>
      <div class="rows">
        <button v-if="nobodys.length" type="button" class="row" @click="asking = true">{{ t.whose }}<span class="red">{{ nobodys.length }}</span><ChevronRightIcon aria-hidden="true" /></button>
        <NuxtLink :to="SAN_DIEGO" class="row"><i v-if="sd.live" class="live" aria-hidden="true" />{{ t.sd }}<span :class="sd.bad && 'red'">{{ sd.text }}</span><ChevronRightIcon aria-hidden="true" /></NuxtLink>
        <NuxtLink to="/app/employee/label-scans" class="row">{{ t.scan }}<span /><ChevronRightIcon aria-hidden="true" /></NuxtLink>
      </div>
    </section>

    <div v-if="menu" class="cover" @click.self="menu = false">
      <div class="sheet" role="dialog" aria-modal="true" :aria-label="t.menu">
        <NuxtLink v-for="(path, p) in PAGES" :key="p" :to="path" class="pick one" style="margin-top:8px">{{ t.pages[p] }}</NuxtLink>
        <button type="button" class="pick one" style="margin-top:8px" @click="logout">{{ t.pages.out }}</button>
        <button type="button" class="l" @click="menu = false">{{ t.close }}</button>
      </div>
    </div>
  </div>
  <WhoseQueue v-if="asking" :rows="nobodys" :lang="lang" @changed="lookNobodys" @close="asking = false; lookNobodys()" />
  <BoxPhotoFlow v-if="camera" :key="`${camera.order.order_id}-${camera.number}`" :order="live(camera.order)" :number="camera.number" :next="next" :all-done="!next && !count.missing" :lang="lang" ns="/employee" :back="t.backHome" @next="shoot(next.order, next.number)" @close="camera = null" @changed="fresh(camera.order.order_id)" />
</template>

<script setup>
/** Who oversees both warehouses lands here (Alex 2026-12-29, design ~/box-photos/rails: home, after). It keeps itself up to date while it is looked at. */
import '~/components/pickup/pickup.css'
import '~/components/warehouse/warehouse.css'
import { ChevronRightIcon } from '@heroicons/vue/24/solid'
import BoxPhotoFlow from '~/components/admin/BoxPhotoFlow.vue'
import WhoseQueue from '~/components/warehouse/WhoseQueue.vue'
import { visibleInterval } from '~/utils/sharedPoll'
import { progress, todayIn } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'
import { firstName, pickupLang } from '~/utils/pickupVisit'
import { SAN_DIEGO, homeText, isLate, phrase } from '~/utils/warehouseHome'

const { $customFetch } = useNuxtApp()
const user = useState('user')
const lang = computed(() => pickupLang(user.value, false))
const t = computed(() => homeText(lang.value))
const menu = ref(false)
const PAGES = { boxes: '/app/employee/box-photos', map: '/app/employee/map', drops: '/app/employee/drop-off-receipts' }

// ---- his boxes: today's, and those left from the day before ----
const queue = useBoxPhotoQueue()
const today = ref(todayIn())
const { loading, failed, staleAt, load, fresh, live, ordersNow, pendingNow, camera, shoot, first, next } = useBoxDay({ ns: ref('/employee'), lang, date: today, today, late: (o) => isLate(o, today.value) })
const count = computed(() => progress([...ordersNow.value, ...pendingNow.value], queue.waiting.value))
const state = computed(() => (loading.value ? '' : failed.value ? 'failed' : count.value.missing ? 'some' : count.value.total ? 'done' : 'none'))
const start = () => { if (first.value) shoot(first.value.order, first.value.number) }
useBackCloses(() => !!camera.value, () => { camera.value = null })
const refused = computed(() => queue.waiting.value.filter((p) => p.state === 'refused').length)
const trouble = computed(() => { const s = queue.summary.value; return s?.unsafe ? t.value.dontClose : s?.stuck ? WORDS[lang.value].stillHere : staleAt.value ? t.value.offline : '' })

// ---- the packages scanned that nobody has said whose they are, in both warehouses ----
const nobodys = ref([])
const asking = ref(false)
const lookNobodys = async () => { try { nobodys.value = (await $customFetch('/employee/label-scans/to-ask')).data } catch (e) { console.warn('[whose]', e?.status) } }
useBackCloses(() => asking.value, () => { asking.value = false })
let stopLooking = () => {}
onMounted(() => { void lookNobodys(); stopLooking = visibleInterval(() => { if (!asking.value) void lookNobodys() }, 60_000) })
onBeforeUnmount(() => stopLooking())

// ---- San Diego ----
const { data, look } = useSanDiego()
const sd = computed(() => phrase(data.value, lang.value))

const logout = async () => { try { await $customFetch('/auth/logout', { method: 'POST' }) } catch {} user.value = null; await navigateTo('/login') }
</script>
