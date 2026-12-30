<template>
  <!-- The photos and a message to the customer, from the phone's own share menu (WhatsApp). The files are ready BEFORE the button
       is: iPhones only open that menu right after a tap -->
  <MailboxSheet :open="open" :title="t.shareTitle" :close-label="t.close" @close="emit('close')">
    <div class="mt-3 grid grid-cols-4 gap-2">
      <button v-for="p in all" :key="p.id" type="button" style="aspect-ratio: 1" class="relative overflow-hidden rounded-xl bg-gray-100" :class="picked.has(p.id) ? 'ring-[3px] ring-primary-500' : 'opacity-60'" :aria-pressed="picked.has(p.id)" :aria-label="`${p.where} ${p.i + 1}`" @click="toggle(p.id)">
        <img v-if="p.thumb_url" :src="p.thumb_url" alt="" class="h-full w-full object-cover"><PhotoIcon v-else class="m-auto h-7 w-7 text-gray-400" />
        <CheckCircleIcon v-if="picked.has(p.id)" class="absolute right-1 top-1 h-6 w-6 rounded-full bg-white text-primary-500" aria-hidden="true" />
      </button>
    </div>
    <label class="mt-4 block text-[13px] font-semibold text-gray-700">{{ t.message }}<textarea v-model="text" rows="3" class="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-base font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500" /></label>
    <p class="mt-1 text-[13px] text-gray-600">{{ t.bagNote }}</p>
    <p v-if="problem" role="alert" class="mt-3 text-[15px] font-medium text-red-700">{{ problem }}</p>
    <p v-else-if="!canShare" class="mt-3 text-[15px] text-gray-700">{{ t.noFiles }}</p>
    <button v-if="problem" type="button" class="mt-3 h-14 w-full rounded-2xl bg-gray-900 text-base font-bold text-white" @click="prepare">{{ t.retry }}</button>
    <button v-else type="button" :disabled="!picked.size || !ready" class="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary-500 text-base font-bold text-white hover:bg-primary-600 disabled:bg-gray-200 disabled:text-gray-600" @click="canShare ? share() : download()">
      <component :is="canShare ? ShareIcon : ArrowDownTrayIcon" class="h-6 w-6" aria-hidden="true" />{{ !picked.size ? t.chooseOne : !ready ? t.preparing : canShare ? t.shareFiles(picked.size) : t.download(picked.size) }}
    </button>
    <button type="button" class="mt-2 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 text-base font-bold text-gray-800 hover:bg-gray-50" @click="copy"><component :is="copied ? CheckIcon : ClipboardDocumentIcon" class="h-6 w-6" :class="copied && 'text-green-600'" aria-hidden="true" />{{ copied ? t.copied : t.copy }}</button>
  </MailboxSheet>
</template>

<script setup>
import { ArrowDownTrayIcon, CheckIcon, ClipboardDocumentIcon, PhotoIcon, ShareIcon } from '@heroicons/vue/24/outline'
import { CheckCircleIcon } from '@heroicons/vue/24/solid'
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import { boxTitle, fileName, fileSrc, openHolds, shareMessage } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({ open: Boolean, order: { type: Object, required: true }, groups: { type: Array, required: true }, lang: { type: String, required: true } })
const emit = defineEmits(['close'])
const queue = useBoxPhotoQueue()
const t = computed(() => WORDS[props.lang])
const all = computed(() => props.groups.flatMap((g) => g.photos.map((p, i) => ({ ...p, i, number: g.number, where: boxTitle(g.number, props.order.boxes.length, props.lang) }))))
const picked = ref(new Set())
const text = ref('')
const problem = ref('')
const copied = ref(false)
const canShare = ref(true)
const files = shallowRef(new Map()) // photo id → File
const ready = computed(() => [...picked.value].every((id) => files.value.has(id)))

// the message is for the customer: always in Spanish, whatever language the staff screen is in
const message = () => { const g = props.groups.length === 1 ? props.groups[0] : null; return shareMessage({ customer: props.order.customer, order_number: props.order.order_number, number: g?.number ?? null, total: props.order.boxes.length, photos: picked.value.size }, 'es') }
let written = ''
const toggle = (id) => { const s = new Set(picked.value); s.has(id) ? s.delete(id) : s.add(id); picked.value = s; if (text.value === written) text.value = written = message() }

let run = 0
const prepare = async () => {
  const mine = ++run
  problem.value = ''
  for (const p of all.value) {
    if (files.value.has(p.id)) continue
    try {
      let blob
      if (p.local) blob = await queue.blob(p.id)
      else { const r = await fetch(fileSrc(p.url || p.original_url)); if (!r.ok) throw new Error(String(r.status)); blob = await r.blob() }
      if (mine !== run) return
      if (!blob?.type.startsWith('image/')) throw new Error('not a photo')
      files.value = new Map(files.value).set(p.id, new File([blob], fileName(props.order.order_number, p.number, p.i, blob.type), { type: blob.type }))
    } catch (e) { console.error(e); if (mine === run) problem.value = t.value.filesFailed; return }
  }
}
const chosen = () => all.value.filter((p) => picked.value.has(p.id)).map((p) => files.value.get(p.id))
const share = async () => {
  try { await navigator.share({ files: chosen(), text: text.value }) } catch (e) { if (e?.name !== 'AbortError') { console.error(e); canShare.value = false } }
}
const download = () => { for (const f of chosen()) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000) } }
const copy = async () => {
  try { await navigator.clipboard.writeText(text.value); copied.value = true; setTimeout(() => { copied.value = false }, 2500) } catch { prompt('', text.value) }
}
watch(() => props.open, (o) => {
  if (!o) { run++; return }
  files.value = new Map()
  copied.value = false
  // one the customer must not see is only sent if a person picks it
  const held = new Set(openHolds(props.order).flatMap((h) => h.photo_ids))
  picked.value = new Set(all.value.filter((p) => !p.hidden && !p.on_hold && !p.needs_check && !held.has(p.id)).map((p) => p.id))
  text.value = written = message()
  try { canShare.value = !!navigator.canShare?.({ files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] }) } catch { canShare.value = false }
  prepare()
})
</script>
