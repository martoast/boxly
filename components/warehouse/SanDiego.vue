<template>
  <div class="pk" :lang="lang">
    <section class="s">
      <div class="top"><NuxtLink :to="HOME" class="back" :aria-label="t.back"><ChevronLeftIcon aria-hidden="true" />{{ t.sd }}</NuxtLink><span>{{ failed && data ? t.offline : t.today }}</span></div>
      <div class="sd" aria-live="polite">
        <template v-if="data">
          <!-- the pickup going on -->
          <template v-if="visit">
            <p class="who"><i class="live" aria-hidden="true" />{{ who(visit, lang) }}</p>
            <div v-if="visit.counted != null" class="big"><div class="num">{{ visit.scanned }}</div><h1>{{ t.of(visit.counted) }}</h1></div>
            <div v-else-if="visit.plain" class="big"><div class="num">{{ visit.scanned }}</div><h1>{{ t.soFar }}</h1></div>
            <div v-else-if="visit.expected" class="big"><div class="num">{{ visit.expected }}</div><h1>{{ t.waiting }}</h1></div>
            <div v-if="visit.counted" class="bar"><i :style="{ width: `${visitShare(visit)}%` }" /></div>
            <ol class="t"><li v-for="(s, i) in steps" :key="s.key" :class="s.state"><div class="o" aria-hidden="true"><CheckIcon v-if="s.state === 'done'" /><template v-else-if="s.state === 'bad'">!</template><template v-else-if="s.state === 'now'">{{ i + 1 }}</template></div><div>{{ s.text }}<small v-if="s.note">{{ s.note }}</small></div><span>{{ s.at }}</span></li></ol>
          </template>
          <!-- nobody is at it: what waits -->
          <div v-else-if="data.waiting.state === 'some'" class="big" style="margin-top:0"><div class="num">{{ data.waiting.count }}</div><h1>{{ t.waiting }}</h1></div>
          <h1 v-else>{{ data.waiting.state === 'stopped' ? t.stopped : t.noneWaiting }}</h1>

          <template v-if="missing">
            <h2>{{ t.missing(missing) }}</h2>
            <ul class="lines">
              <li v-for="r in rows" :key="r.notice_id" class="line"><div class="no">{{ r.tracking?.slice(0, -4) }}<b>{{ r.tracking?.slice(-4) }}</b><small>{{ [carrierName(r.carrier), when(r.announced_at, lang).split(',')[0]].filter(Boolean).join(' · ') }}</small></div><button type="button" class="f" :disabled="saving === r.notice_id" @click="found(r)">{{ t.found }}</button></li>
              <li v-if="data.missing_more" class="line">{{ t.noNumber(data.missing_more) }}</li>
            </ul>
          </template>

          <ul v-if="last.length" class="lines"><li v-for="l in last" :key="l.key" class="line">{{ when(l.at, lang) }}<b :class="result(l, lang).bad && 'red'">{{ result(l, lang).text }}</b></li></ul>
        </template>
        <template v-else-if="failed"><h1>{{ t.offline }}</h1><p>{{ t.offlineHint }}</p></template>
      </div>
      <p v-if="error" class="bad" role="alert">{{ error }}</p>
      <NuxtLink v-if="data && (data.enabled || visit?.mine)" to="/app/employee/pickup?go=1" class="g">{{ visit?.mine ? t.goOn : t.myself }}</NuxtLink>
    </section>
    <p v-if="undone" class="undone"><span role="status">{{ t.foundSaid }}<button type="button" @click="undo">{{ t.undo }}</button></span></p>
  </div>
</template>

<script setup>
/** San Diego, for who oversees it: the pickup going on in steps, what is missing, and how the last ones went (design ~/box-photos/rails: sd). No amounts. */
import '~/components/pickup/pickup.css'
import '~/components/warehouse/warehouse.css'
import { CheckIcon, ChevronLeftIcon } from '@heroicons/vue/24/solid'
import { carrierName } from '~/utils/mailboxCheck'
import { pickupLang, visitShare } from '~/utils/pickupVisit'
import { HOME, current, homeText, liveSteps, missingCount, result, when, who } from '~/utils/warehouseHome'

const { $customFetch } = useNuxtApp()
const user = useState('user')
const lang = computed(() => pickupLang(user.value, false))
const t = computed(() => homeText(lang.value))
const { data, failed, look } = useSanDiego()
const visit = computed(() => current(data.value))
const last = computed(() => (visit.value?.plain ? data.value.last.slice(1) : data.value.last)) // the one going on is shown above
const steps = computed(() => (visit.value ? liveSteps(visit.value, lang.value) : []))

// ---- "Found it": said at once, and undone with one tap for a few seconds ----
const gone = ref(new Set()) // said here, while an older answer may still list it
const rows = computed(() => data.value.missing.filter((r) => !gone.value.has(r.notice_id)))
const missing = computed(() => (data.value ? missingCount(data.value) - data.value.missing.length + rows.value.length : 0))
const saving = ref(null)
const error = ref('')
const undone = ref(null) // { resolution, notice_id }
let timer = null
const hide = (id, on) => { const s = new Set(gone.value); if (on) s.add(id); else s.delete(id); gone.value = s }
const found = async (r) => {
  saving.value = r.notice_id
  error.value = ''
  try {
    const { resolution } = await $customFetch('/employee/mailbox-check/resolutions', { method: 'POST', body: { notice_id: r.notice_id, reason: 'found' } })
    hide(r.notice_id, true)
    undone.value = { resolution: resolution.id, notice_id: r.notice_id }
    clearTimeout(timer)
    timer = setTimeout(() => { undone.value = null }, 7000)
    void look()
  } catch { error.value = t.value.failed } finally { saving.value = null }
}
const undo = async () => {
  const u = undone.value
  clearTimeout(timer)
  undone.value = null
  error.value = ''
  try { await $customFetch(`/employee/mailbox-check/resolutions/${u.resolution}`, { method: 'DELETE' }); await look(); hide(u.notice_id, false) } catch { error.value = t.value.failed }
}
onBeforeUnmount(() => clearTimeout(timer))
</script>
