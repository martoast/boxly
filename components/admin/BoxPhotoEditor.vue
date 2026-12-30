<template>
  <!-- The order's editor: each box's photos. Add (from the phone or the computer), take off, and the star: the one the customer
       receives. Each change is saved at once, apart from the form around it -->
  <section id="fotos" class="scroll-mt-24 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:rounded-2xl sm:p-6 lg:p-8" :aria-label="t.panel">
    <h2 class="text-lg font-bold text-gray-900 sm:text-xl">{{ order?.boxes.length > 1 ? t.panelMany : t.panel }}</h2>
    <p class="mt-0.5 text-xs text-gray-500 sm:text-sm">{{ t.starHint }}</p>

    <p v-if="!order && !failed" class="py-8 text-center text-[15px] text-gray-600" role="status">{{ t.loading }}</p>
    <div v-else-if="failed" class="py-6 text-center" role="alert"><p class="text-[15px] font-medium text-gray-900">{{ failed }}</p><button type="button" class="mt-3 h-11 rounded-xl bg-gray-900 px-5 text-sm font-semibold text-white" @click="load">{{ t.retry }}</button></div>
    <template v-else>
      <BoxPhotoQueueBar class="mt-4 empty:hidden" :lang="lang" @choose="choosing = $event" />
      <div v-for="g in groups" :key="g.number ?? 'x'" class="mt-5">
        <h3 class="text-base font-bold text-gray-900">{{ boxTitle(g.number, order.boxes.length, lang) }}<span v-if="g.label" class="ml-2 text-[13px] font-normal text-gray-600">{{ g.label }}</span></h3>
        <p v-if="needsPacked(g)" class="mt-1 text-sm font-semibold text-amber-800">{{ t.needPacked }}</p>

        <div class="mt-2 grid grid-cols-3 gap-3 rounded-xl sm:grid-cols-4" :class="over === g.number && takes(g) && 'ring-2 ring-primary-500 ring-offset-4'" @dragover.prevent="over = g.number" @dragleave="leave" @drop.prevent="over = undefined; takes(g) && add(g, $event.dataTransfer.files)">
          <div v-for="(p, i) in g.photos" :key="p.id">
            <div style="aspect-ratio: 1" class="relative overflow-hidden rounded-xl bg-gray-100 ring-1 ring-black/10">
              <button type="button" class="block h-full w-full" :aria-label="`${boxTitle(g.number, order.boxes.length, lang)}, ${i + 1}`" @click="number = g.number; at = i">
                <img v-if="p.thumb_url || p.url" :src="p.thumb_url || p.url" alt="" loading="lazy" class="h-full w-full object-cover" :class="(p.local || p.hidden) && 'opacity-50'"><PhotoIcon v-else class="m-auto h-7 w-7 text-gray-400" />
              </button>
              <button type="button" :disabled="saving" class="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full bg-black/70 text-white hover:bg-red-600" :aria-label="t.removeIt" :title="t.removeIt" @click="remove(p)"><XMarkIcon class="h-5 w-5" /></button>
              <button v-if="g.number != null && !p.local && !p.hidden" type="button" :disabled="saving" class="absolute bottom-1 right-1 grid h-9 w-9 place-items-center rounded-full bg-black/70 hover:bg-black" :class="p.main ? 'text-yellow-300' : 'text-white'" :aria-label="p.main ? t.main : t.star" :aria-pressed="!!p.main" :title="p.main ? t.main : t.star" @click="star(g, p)"><component :is="p.main ? StarFull : StarIcon" class="h-5 w-5" /></button>
              <span v-if="p.local && p.state !== 'refused'" class="absolute inset-x-0 bottom-0 bg-black/70 py-1 text-center text-xs font-semibold text-white">{{ t.uploading }}</span>
              <span v-else-if="p.hidden" class="absolute inset-x-0 bottom-0 bg-black/70 px-1 py-1 text-center text-xs font-semibold text-white">{{ t.hidden }}</span>
            </div>
            <!-- a photo that has no box while the order has some -->
            <button v-if="g.number == null && order.boxes.length" type="button" class="mt-1 h-10 w-full rounded-lg bg-amber-100 text-sm font-semibold text-amber-900" @click="choosing = { ...p, order_id: orderId, box_number: null }">{{ t.chooseBox }}</button>
          </div>
          <label v-if="takes(g)" style="aspect-ratio: 1" class="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 px-1 text-center text-[13px] font-semibold leading-tight text-gray-700 focus-within:border-primary-500 hover:border-primary-400 hover:bg-primary-50">
            <PlusIcon class="h-7 w-7" aria-hidden="true" />{{ t.addPhotos }}
            <input type="file" accept="image/*,.heic,.heif" multiple class="sr-only" @change="add(g, $event.target.files); $event.target.value = ''">
          </label>
        </div>
      </div>
      <p class="mt-3 hidden text-[13px] text-gray-500 sm:block">{{ t.dropHere }}</p>
      <p v-if="newBox" class="mt-3 text-sm font-semibold text-gray-700">{{ t.saveFirst }}</p>
    </template>

    <BoxPhotoSlides v-model:at="at" :photos="shown?.photos" :title="shown && order ? boxTitle(shown.number, order.boxes.length, lang) : ''" :lang="lang" :renew="read" />
    <BoxPhotoMoveSheet v-if="order" :open="!!choosing" :order="order" :number="choosing?.box_number ?? null" :lang="lang" ns="/admin" :saving="saving" @close="choosing = null" @move="place" />
  </section>
</template>

<script setup>
import { PhotoIcon, PlusIcon, StarIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { StarIcon as StarFull } from '@heroicons/vue/24/solid'
import BoxPhotoSlides from '~/components/BoxPhotoSlides.vue'
import BoxPhotoMoveSheet from '~/components/admin/BoxPhotoMoveSheet.vue'
import BoxPhotoQueueBar from '~/components/admin/BoxPhotoQueueBar.vue'
import { boxTitle, errorText, photoGroups, readDetail, withSent } from '~/utils/boxPhotos'
import { photoFromFile } from '~/utils/boxPhotoImage'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({ orderId: { type: Number, required: true }, orderNumber: { type: String, default: '' }, customer: { type: String, default: '' }, newBox: Boolean /* one in the form that is not saved yet */ })
const { $customFetch } = useNuxtApp()
const toast = useToast()
const { language: lang } = useLanguage()
const queue = useBoxPhotoQueue()
const t = computed(() => WORDS[lang.value])

const detail = shallowRef(null)
const failed = ref('')
const read = async () => { detail.value = await $customFetch(`/admin/orders/${props.orderId}/box-photos`) }
const load = async () => { failed.value = ''; try { await read() } catch (e) { failed.value = errorText(e, lang.value) } }
const order = computed(() => (detail.value ? { ...readDetail(detail.value), order_id: props.orderId, order_number: props.orderNumber, customer: props.customer } : null))
const groups = computed(() => (detail.value ? photoGroups(detail.value, queue.waiting.value, props.orderId) : []))
/** Photos are added to a box; to the order itself only while it has none. */
const takes = (g) => g.number != null || !order.value.boxes.length
const boxOf = (g) => detail.value.boxes?.find((b) => Number(b.number) === g.number)
const packed = (g) => g.photos.some((p) => p.kind === 'packed')
const needsPacked = (g) => g.photos.length > 0 && !!boxOf(g)?.confirmed_at && !packed(g)

const number = ref(null) // the box whose photos are on the full screen
const at = ref(null)
const shown = computed(() => groups.value.find((g) => g.number === number.value) || null)

const over = ref()
const leave = (e) => { if (!e.currentTarget.contains(e.relatedTarget)) over.value = undefined }
const WHY = { video: 'video', not_photo: 'notPhoto', too_big: 'tooBig' }
const add = async (g, files) => {
  const to = { order_id: props.orderId, order_number: props.orderNumber, customer: props.customer, box_number: g.number, box_label: g.label, box_ref: boxOf(g)?.ref || null }
  // one after the other: a phone cannot open ten big photos at once
  for (const f of [...files]) {
    try { await queue.add(to, await photoFromFile(f), 'admin') } catch (e) { toast.show({ message: t.value[WHY[e?.message]] || t.value.notPhoto, type: 'error' }) }
  }
}

const saving = ref(false)
const save = async (work, done) => {
  saving.value = true
  try { await work(); await read(); if (done) toast.show({ type: 'success', ...done }) } catch (e) { toast.show({ message: errorText(e, lang.value), type: 'error' }) } finally { saving.value = false }
}
const call = (id, method, path = '', body) => $customFetch(`/admin/box-photos/${id}${path}`, { method, body })
const remove = (p) => (p.local ? queue.remove(p.id) : save(() => call(p.id, 'DELETE'), { message: t.value.deleted, duration: 8000, action: { label: t.value.undo, callback: () => save(() => call(p.id, 'POST', '/restore'), { message: t.value.restored }) } }))
/** The star is the packed box: when that photo is missing, the one with the star takes its place. */
const star = (g, p) => { if (!p.main || !packed(g)) save(() => call(p.id, 'PATCH', '', { main: true, ...(packed(g) ? {} : { kind: 'packed' }) }), { message: t.value.mainSaid }) }
const choosing = ref(null)
const place = (to) => {
  const p = choosing.value
  choosing.value = null
  return typeof p.id === 'string' ? queue.move(p.id, to) : save(() => call(p.id, 'PATCH', '', { order_id: to.order_id, box_number: to.box_number }))
}

const off = queue.onSent((photo) => { detail.value = withSent(detail.value, photo, props.orderId); read().catch(() => {}) })
onMounted(() => { queue.resume(); load().then(() => { if (useRoute().hash === '#fotos') nextTick(() => document.getElementById('fotos')?.scrollIntoView()) }) })
onBeforeUnmount(off)
</script>
