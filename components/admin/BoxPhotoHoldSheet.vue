<template>
  <!-- "No se puede enviar": a photo, a reason, done. Our own flag for a person to decide, never a verdict; it waits for signal like the photos -->
  <MailboxSheet :open="open" :title="t.holdTitle" :close-label="t.close" @close="emit('close')">
    <!-- while packing: one tap on the reason; the photo he had open is the proof -->
    <div v-if="quick" class="mt-2">
      <img v-if="proof" :src="proof" alt="" class="mx-auto h-24 w-24 rounded-xl object-cover ring-[3px] ring-primary-500">
      <button v-for="r in REASONS" :key="r.key" type="button" :disabled="saving" class="mt-2 h-[58px] w-full rounded-[18px] border-2 border-gray-200 px-5 text-left text-lg font-bold disabled:opacity-50" @click="reason = r.key; save()">{{ r[lang] }}</button>
    </div>
    <template v-else>
    <p class="mt-1 text-[15px] text-gray-700"><b class="font-semibold text-gray-900">{{ order.customer }}</b><template v-if="namesBox(order) || number == null"> · {{ boxTitle(number, boxTotal(order), lang) }}</template></p>
    <div class="mt-3 grid grid-cols-2 gap-2" role="radiogroup" :aria-label="t.holdTitle">
      <button v-for="r in REASONS" :key="r.key" type="button" role="radio" :aria-checked="reason === r.key" class="min-h-[52px] rounded-2xl border px-3 py-2 text-left text-[15px] font-semibold leading-tight" :class="[reason === r.key ? 'border-primary-500 bg-primary-50 text-primary-900 ring-1 ring-primary-500' : 'border-gray-200 text-gray-900', r.key === 'otro' && 'col-span-2']" @click="reason = r.key">{{ r[lang] }}</button>
    </div>
    <p class="mt-4 text-[13px] font-semibold text-gray-700">{{ t.holdPhotos }}</p>
    <div class="mt-1 flex gap-2 overflow-x-auto p-1">
      <button v-for="(p, i) in ordered" :key="p.id" type="button" class="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-100" :class="chosen.has(p.id) ? 'ring-[3px] ring-primary-500' : 'opacity-60'" :aria-pressed="chosen.has(p.id)" :aria-label="`${t.see} ${i + 1}`" @click="toggle(p.id)">
        <img v-if="p.thumb_url" :src="p.thumb_url" alt="" class="h-full w-full object-cover"><PhotoIcon v-else class="m-auto h-7 w-7 text-gray-400" />
        <CheckCircleIcon v-if="chosen.has(p.id)" class="absolute right-1 top-1 h-6 w-6 rounded-full bg-white text-primary-500" aria-hidden="true" />
      </button>
    </div>
    <label class="mt-3 block text-[13px] font-semibold text-gray-700">{{ t.holdNote }}<input v-model="note" type="text" maxlength="500" autocomplete="off" :placeholder="t.holdNoteHint" class="mt-1 h-12 w-full rounded-xl border border-gray-200 px-3 text-base font-normal text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500"></label>
    <p class="mt-3 text-[13px] text-gray-600">{{ t.holdHint }}</p>
    <button type="button" :disabled="!reason || !chosen.size || saving" class="mt-3 h-14 w-full rounded-2xl bg-red-600 text-base font-bold text-white hover:bg-red-700 disabled:bg-gray-200 disabled:text-gray-600" @click="save">{{ !reason ? t.holdNeedReason : !chosen.size ? t.holdNeedPhoto : t.holdSave }}</button>
    </template>
  </MailboxSheet>
</template>

<script setup>
import { PhotoIcon } from '@heroicons/vue/24/outline'
import { CheckCircleIcon } from '@heroicons/vue/24/solid'
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import { REASONS, boxTitle, boxTotal, namesBox } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({
  open: Boolean,
  order: { type: Object, required: true },
  number: { type: Number, default: null },
  photos: { type: Array, required: true }, // this box's: of the API and of this phone
  picked: { type: Array, default: () => [] },
  quick: Boolean,
  lang: { type: String, required: true },
})
const emit = defineEmits(['close', 'saved'])
const queue = useBoxPhotoQueue()
const t = computed(() => WORDS[props.lang])
const reason = ref('')
const note = ref('')
const chosen = ref(new Set())
const saving = ref(false)
const first = ref([]) // chosen when it opened: at the start of the row, where they are seen
const ordered = computed(() => [...props.photos.filter((p) => first.value.includes(p.id)), ...props.photos.filter((p) => !first.value.includes(p.id))])
const proof = computed(() => { const p = props.photos.find((x) => chosen.value.has(x.id)); return p?.thumb_url || p?.url || '' })
const toggle = (id) => { const s = new Set(chosen.value); s.has(id) ? s.delete(id) : s.add(id); chosen.value = s }
watch(() => props.open, (o) => { if (o) { first.value = props.picked.length || props.photos.length !== 1 ? props.picked : [props.photos[0].id]; chosen.value = new Set(first.value); saving.value = false } }, { immediate: true })
// one of them went up while the reason was being chosen: it has its number now
watch(() => props.photos, () => { chosen.value = new Set([...chosen.value].map((id) => queue.idOf(id))); first.value = first.value.map((id) => queue.idOf(id)) })
const save = async () => {
  saving.value = true
  await queue.addHold({ order_id: props.order.order_id, order_number: props.order.order_number, customer: props.order.customer, box_number: props.number }, { reason: reason.value, note: note.value.trim() || null, photoIds: [...chosen.value] })
  reason.value = note.value = ''
  emit('saved')
}
</script>
