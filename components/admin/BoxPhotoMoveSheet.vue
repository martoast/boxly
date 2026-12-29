<template>
  <!-- Where does this photo go: another box of the order, no box, or another order (found by name, phone, email or number) -->
  <MailboxSheet :open="open" :title="t.moveTitle" :close-label="t.close" @close="emit('close')">
    <p class="mt-1 text-[15px] text-gray-700"><b class="font-semibold text-gray-900">{{ to.customer }}</b> · {{ to.order_number }}</p>
    <p v-if="error" role="alert" class="mt-3 rounded-xl bg-red-50 px-4 py-3 text-[15px] font-medium text-red-800">{{ error }}</p>
    <p v-if="loading" class="py-6 text-center text-[15px] text-gray-600" role="status">{{ t.loading }}</p>
    <div v-else-if="!searching" class="mt-3 space-y-2">
      <button v-for="b in choices" :key="b.number ?? 'x'" type="button" :disabled="saving || b.here" class="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2 text-left" :class="b.here ? 'border-gray-100 bg-gray-50 text-gray-500' : 'border-gray-200 text-gray-900 hover:border-primary-300 hover:bg-primary-50'" @click="emit('move', { ...to, box_number: b.number, box_label: b.label, total: boxTotal(to) })">
        <span class="min-w-0"><b class="block text-[17px] font-bold">{{ b.name }}</b><span v-if="b.label" class="block truncate text-[13px] text-gray-600">{{ b.label }}</span></span>
        <span v-if="b.here" class="shrink-0 text-sm font-semibold">{{ t.here }}</span><ChevronRightIcon v-else class="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
      </button>
      <button type="button" class="h-12 w-full text-[15px] font-semibold text-primary-600" @click="openSearch">{{ t.otherOrder }}</button>
    </div>
    <div v-else class="mt-3">
      <BoxPhotoSearch :ns="ns" :lang="lang" autofocus @found="found = $event" />
      <button v-for="o in found" :key="o.order_id" type="button" class="mt-2 flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-gray-200 px-4 py-2 text-left hover:border-primary-300 hover:bg-primary-50" @click="chosen = o; searching = false; found = []">
        <span class="min-w-0"><b class="block truncate text-[17px] font-bold text-gray-900">{{ o.customer }}</b><span class="block truncate text-[13px] text-gray-600">{{ o.order_number }} · {{ o.boxes.length ? t.boxes(o.boxes.length) : t.noBoxYet }}</span></span>
        <ChevronRightIcon class="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
      </button>
    </div>
  </MailboxSheet>
</template>

<script setup>
import { ChevronRightIcon } from '@heroicons/vue/24/outline'
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import BoxPhotoSearch from '~/components/admin/BoxPhotoSearch.vue'
import { boxTitle, boxTotal, readDetail } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({ open: Boolean, order: { type: Object, default: null }, number: { type: Number, default: null }, ns: { type: String, required: true }, lang: { type: String, required: true }, saving: Boolean, error: { type: String, default: '' } })
const emit = defineEmits(['close', 'move'])
const { $customFetch } = useNuxtApp()
const t = computed(() => WORDS[props.lang])
const chosen = ref(null)
const searching = ref(false)
const loading = ref(false)
const found = ref([])
const to = computed(() => chosen.value || props.order || { boxes: [] })
const same = computed(() => !props.order?.unknown && to.value.order_id === props.order?.order_id)
const choices = computed(() => [
  ...to.value.boxes.map((b) => ({ number: b.number, label: b.label, name: boxTitle(b.number, boxTotal(to.value), props.lang), here: same.value && b.number === props.number })),
  { number: null, label: null, name: to.value.boxes.length ? t.value.withoutBox : t.value.noBoxYet, here: same.value && props.number == null },
])
const openSearch = () => { searching.value = true; found.value = [] }
watch(() => props.open, async (o) => {
  if (!o) return
  chosen.value = null
  searching.value = false
  found.value = []
  if (!props.order?.unknown) return
  // a photo still on this phone, of an order this screen has not read: its boxes as they are now. The order is gone: another one
  const asked = props.order.order_id
  loading.value = true
  try {
    const now = readDetail(await $customFetch(`${props.ns}/orders/${asked}/box-photos`))
    if (props.order?.order_id !== asked) return
    if (now.gone) openSearch(); else chosen.value = now
  } catch (e) { if (props.order?.order_id === asked && e?.response?.status === 404) openSearch() } finally { loading.value = false }
})
</script>
