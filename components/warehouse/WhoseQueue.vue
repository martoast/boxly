<template>
  <!-- The packages nobody has said whose they are, one at a time: the photo of the label, and the scanner's own question under it -->
  <div class="pk cover-all" :lang="lang" role="dialog" aria-modal="true" :aria-label="t.whose">
    <section class="s dark">
      <div class="look" @click="zoom">
        <img v-if="item?.photo" :src="item.photo" alt="" :style="at && { transform: 'scale(2.6)', transformOrigin: at }">
      </div>
      <div class="hud"><button type="button" class="back" :aria-label="t.back" @click="emit('close')"><ChevronLeftIcon /></button><div class="n small">{{ i + 1 }} <span>{{ t.of(list.length) }}</span></div></div>
      <PickupWhose v-if="item" :key="item.id" :item="item" :t="t" :index="index" :ask="ask" kept @pick="(e) => save({ user_id: e.customer.id, needs_check: false }, e.tracking)" @other="(e) => save({ dismiss: e.reason }, e.tracking)" @unknown="next" />
      <p v-if="error" class="oops" role="alert">{{ error }}</p>
    </section>
  </div>
</template>

<script setup>
/** Alex 2026-12-30: "this one should show up for Erick to select which user it is. It should be his job to know". "I don't know" leaves it on his list. */
import '~/components/pickup/pickup.css'
import '~/components/warehouse/warehouse.css'
import { ChevronLeftIcon } from '@heroicons/vue/24/solid'
import PickupWhose from '~/components/pickup/PickupWhose.vue'
import { indexCustomers } from '~/utils/customerSearch'
import { labelName, pickupText } from '~/utils/pickupVisit'

const props = defineProps({ rows: { type: Array, required: true }, lang: { type: String, required: true } })
const emit = defineEmits(['close', 'changed'])
const { $customFetch } = useNuxtApp()
const t = computed(() => pickupText(props.lang))

const list = props.rows.map((r) => ({ id: `id:${r.id}`, scanId: r.id, name: labelName(r.recipient_name), tracking: r.tracking_number, candidates: r.candidates, photo: r.image_url })) // as it was when he opened it
const i = ref(0)
const item = computed(() => list[i.value] || null)
const at = ref('') // where the photo is enlarged: a name can be tiny
const zoom = (e) => { const b = e.currentTarget.getBoundingClientRect(); at.value = at.value ? '' : `${Math.round((100 * (e.clientX - b.left)) / b.width)}% ${Math.round((100 * (e.clientY - b.top)) / b.height)}%` }
const next = () => { at.value = ''; error.value = ''; if (i.value + 1 < list.length) i.value++; else emit('close') }

const error = ref('')
let saving = false
const save = async (body, tracking) => {
  if (saving) return
  saving = true
  error.value = ''
  try {
    await $customFetch(`/employee/label-scans/${item.value.scanId}`, { method: 'PUT', body: { ...body, ...(tracking ? { tracking_number: tracking } : {}) } })
    emit('changed')
    next()
  } catch (e) { console.error('[whose]', e); error.value = t.value.offlineHint } finally { saving = false }
}

const index = ref(null) // every customer's name and city, searched on the phone; until it is here the API searches
const ask = (id, q) => $customFetch(`/employee/label-scans/${id}/candidates`, { method: 'POST', body: q ? { q } : {} }).then((r) => r.data || [])
onMounted(async () => { try { index.value = indexCustomers((await $customFetch('/employee/label-scans/customers')).data.map(([id, name, city]) => ({ id, name, city }))) } catch (e) { console.error('[whose]', e) } })
</script>
