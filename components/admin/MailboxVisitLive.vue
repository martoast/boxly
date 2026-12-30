<template>
  <!-- somebody is at the PO box right now: how far they are, every 10 s while this screen is looked at -->
  <section v-for="visit in visits" :key="visit.id" class="mb-4 max-w-xl rounded-[22px] border border-gray-200 bg-white p-5 shadow-sm" aria-live="polite">
    <p class="flex items-center gap-2 text-sm font-bold text-green-700"><i class="ml-1 mr-0.5 h-[9px] w-[9px] rounded-full bg-green-500 ring-[5px] ring-green-500/20" aria-hidden="true" />{{ es ? 'En curso' : 'In progress' }}<template v-if="visit.by"> · {{ (visit.people?.length ? visit.people : [visit.by]).map(firstName).join(', ') }}</template></p>
    <h2 class="mb-3.5 mt-2.5 text-[25px] font-extrabold leading-tight tracking-tight tabular-nums text-gray-900">{{ visitTitle(visit, lang) }}</h2>
    <div class="h-2.5 overflow-hidden rounded-full bg-slate-200/70"><div class="h-full rounded-full bg-primary-500 transition-all" :style="{ width: `${visitShare(visit)}%` }" /></div>
    <MailboxVisitSteps class="mt-5" :visit="visit" :lang="lang" />
    <NuxtLink v-if="visit.id === mine" to="/app/admin/pickup" class="mt-5 flex h-12 items-center justify-center rounded-xl bg-primary-500 text-sm font-bold text-white hover:bg-primary-600">{{ es ? 'Seguir escaneando' : 'Go on' }}</NuxtLink>
  </section>
  <NuxtLink v-if="enabled && !visits.length" to="/app/admin/pickup" class="mb-4 flex h-12 items-center justify-center rounded-xl bg-primary-500 px-6 text-sm font-bold text-white hover:bg-primary-600 sm:inline-flex">{{ es ? 'Iniciar recolección' : 'Start pickup' }}</NuxtLink>
</template>

<script setup>
import MailboxVisitSteps from '~/components/admin/MailboxVisitSteps.vue'
import { firstName, visitShare, visitTitle } from '~/utils/pickupVisit'
import { visibleInterval } from '~/utils/sharedPoll'

const props = defineProps({ lang: { type: String, required: true } })
const emit = defineEmits(['finished', 'open'])
const { $customFetch } = useNuxtApp()
const es = computed(() => props.lang === 'es')
const visits = ref([])
const mine = ref(null) // the one this account is in: go on with it here
const enabled = ref(false) // the API's setting
const load = async () => {
  try {
    const res = await $customFetch('/admin/mailbox-check/visits/current', { query: { waiting: 0 } })
    const before = visits.value.length
    visits.value = [res.visit, ...(res.others || [])].filter(Boolean)
    mine.value = res.visit?.id ?? null
    emit('open', visits.value)
    enabled.value = !!res.enabled
    if (visits.value.length < before) emit('finished') // its result is in the pickup below
  } catch (e) { console.warn('[mailbox] visit', e?.status) }
}
let stop = () => {}
onMounted(() => { load(); stop = visibleInterval(load, 10_000) })
onBeforeUnmount(() => stop())
</script>
