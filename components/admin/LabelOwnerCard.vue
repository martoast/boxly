<template>
  <div class="fixed inset-0 z-[120] bg-black/60 flex items-end sm:items-center justify-center" @click.self="emit('close')">
    <div class="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white text-gray-900 rounded-t-3xl sm:rounded-3xl p-4 space-y-3" style="padding-bottom: max(1rem, env(safe-area-inset-bottom))">
      <div class="flex items-start justify-between gap-3">
        <h2 class="text-lg font-extrabold">{{ t.title }}</h2>
        <button type="button" class="p-1.5 -mr-1.5 rounded-full text-gray-400 hover:bg-gray-100" :aria-label="t.later" @click="emit('close')">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>

      <!-- what the label says: the photo + what was read -->
      <div class="flex gap-3">
        <a v-if="scan.image_url" :href="scan.image_url" target="_blank" rel="noopener" class="shrink-0"><img :src="scanPhotoSrc(scan.image_url)" alt="" class="w-24 h-24 object-cover rounded-xl bg-gray-100"></a>
        <div class="min-w-0 text-sm">
          <p class="text-gray-500">{{ t.read }}</p>
          <p class="font-semibold break-words">{{ scan.recipient_name || '—' }}</p>
          <p class="font-mono text-xs text-gray-500 mt-1 break-all">{{ scan.tracking_number || t.noTracking }}</p>
        </div>
      </div>

      <!-- the people it could be: one tap -->
      <div class="space-y-2">
        <p v-if="loading" class="text-sm text-gray-400">{{ t.loading }}</p>
        <p v-else-if="!candidates.length" class="text-sm text-gray-500">{{ query ? t.noneFound : t.noneSuggested }}</p>
        <button
          v-for="c in candidates"
          :key="c.id"
          type="button"
          class="w-full text-left px-4 py-3 rounded-2xl border border-gray-200 hover:border-primary-400 hover:bg-primary-50 disabled:opacity-50"
          :disabled="saving"
          @click="pick(c)"
        >
          <span class="block font-semibold">{{ c.name }}</span>
          <span class="block text-xs text-gray-500">{{ [c.city, c.phone_last4 ? `${t.phone} …${c.phone_last4}` : ''].filter(Boolean).join(' · ') }}</span>
        </button>
        <input
          v-model="query"
          type="search"
          :placeholder="t.search"
          class="w-full px-4 py-3 border border-gray-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          @input="searchSoon"
        >
      </div>

      <!-- not this box's owner at all / a bad photo -->
      <div class="grid grid-cols-2 gap-2 pt-1">
        <button type="button" class="col-span-2 px-3 py-2.5 rounded-2xl bg-gray-900 text-white text-sm font-semibold disabled:opacity-50" :disabled="saving" @click="emit('retake', scan)">{{ t.retake }}</button>
        <button v-for="r in ['not_customer', 'return', 'staff']" :key="r" type="button" class="px-3 py-2.5 rounded-2xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50" :class="r === 'not_customer' ? 'col-span-2' : ''" :disabled="saving" @click="dismiss(r)">{{ t.dismiss[r] }}</button>
      </div>
      <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
    </div>
  </div>
</template>

<script setup>
/**
 * WHOSE IS THIS BOX? (Alex 2026-12-08) — a scan the matcher was not sure about, fixed at the scanner while the box is in hand
 * instead of later in Erick's no-owner chat. The API offers the customers the label could name (name, city, phone last 4 only);
 * a person taps one (PUT user_id = 'manual', so the arrival WhatsApp goes out as for any match), searches, asks for another photo,
 * or says it is nobody's (not a customer / a return / staff: never asked about again). Never picks by itself.
 */
const props = defineProps({
  scan: { type: Object, required: true },
  ns: { type: String, required: true }, // '/admin' | '/employee'
  english: { type: Boolean, default: false },
})
const emit = defineEmits(['resolved', 'retake', 'close'])
const { $customFetch } = useNuxtApp()

const t = computed(() => (props.english
  ? { title: 'Whose box is this?', read: 'The label says', noTracking: 'no tracking number read', loading: 'Looking…', phone: 'phone',
      noneSuggested: 'No customer looks like this name. Search below.', noneFound: 'Nobody found.', search: 'Search name, phone or email',
      retake: 'Take another photo', later: 'Later', dismiss: { not_customer: 'Not a customer', return: 'Return', staff: 'Staff / Boxly' } }
  : { title: '¿De quién es esta caja?', read: 'La etiqueta dice', noTracking: 'sin número de guía', loading: 'Buscando…', phone: 'tel.',
      noneSuggested: 'Ningún cliente se parece a este nombre. Busca abajo.', noneFound: 'No se encontró a nadie.', search: 'Buscar nombre, teléfono o correo',
      retake: 'Tomar otra foto', later: 'Después', dismiss: { not_customer: 'No es cliente', return: 'Devolución', staff: 'Staff / Boxly' } }))

const candidates = ref([])
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const query = ref('')

let asked = 0
async function load() {
  const n = ++asked
  loading.value = true
  try {
    const r = await $customFetch(`${props.ns}/label-scans/${props.scan.id}/candidates`, { method: 'POST', body: query.value.trim() ? { q: query.value.trim() } : {} })
    if (n === asked) candidates.value = r.data || []
  } catch (e) {
    if (n === asked) error.value = e?.data?.message || e?.message || String(e)
  } finally {
    if (n === asked) loading.value = false
  }
}
let timer = null
// the search answers in ~0.2 s now: wait only 150 ms after typing
const searchSoon = () => { clearTimeout(timer); timer = setTimeout(load, 150) }
onMounted(load)
onBeforeUnmount(() => clearTimeout(timer))

async function save(body) {
  saving.value = true
  error.value = ''
  try {
    const r = await $customFetch(`${props.ns}/label-scans/${props.scan.id}`, { method: 'PUT', body })
    emit('resolved', r.data)
  } catch (e) {
    error.value = e?.data?.message || e?.message || String(e)
  } finally {
    saving.value = false
  }
}
// a person chose: with a tracking number the row is checked too; without one it stays flagged for the number
const pick = (c) => save(props.scan.tracking_number ? { user_id: c.id, needs_check: false } : { user_id: c.id })
const dismiss = (reason) => save({ dismiss: reason })
</script>
