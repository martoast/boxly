<template>
  <MailboxSheet :open="!!row" :title="t.title" :close-label="t.close" @close="emit('close')">
    <div v-if="shown" class="space-y-4">
      <div>
        <MailboxStatus :tone="status.tone">{{ status.text }}</MailboxStatus>
        <p v-if="help" class="mt-1 text-sm text-gray-600">{{ help }}</p>
      </div>

      <a v-if="shown.image_url" :href="shown.image_url" target="_blank" rel="noopener" :aria-label="t.openPhoto" class="block">
        <img :src="shown.image_url" :alt="t.photo" class="w-full rounded-2xl bg-gray-100 object-contain" :class="pair ? 'max-h-44' : 'max-h-56'">
      </a>

      <!-- a doubt: both numbers, one under the other and lined up at the end, what differs marked -->
      <dl v-if="pair" class="space-y-2 rounded-2xl bg-gray-50 p-3">
        <div v-for="p in pair" :key="p.label">
          <dt class="text-xs font-semibold text-gray-500">{{ p.label }}</dt>
          <dd class="break-all text-right font-mono text-[14px] leading-6 tabular-nums text-gray-900"><template v-for="(x, i) in p.pieces" :key="i"><mark v-if="x.differs" class="rounded bg-amber-200 font-bold text-gray-900">{{ x.text }}</mark><template v-else>{{ x.text }}</template></template></dd>
        </div>
      </dl>
      <div v-else class="flex items-center gap-3 rounded-2xl bg-gray-50 p-3">
        <div class="min-w-0 flex-1">
          <p class="text-xs font-semibold text-gray-500">{{ t.number }}<template v-if="shown.carrier"> · {{ carrierName(shown.carrier) }}</template></p>
          <MailboxTracking :tracking="shown.tracking" :empty="t.noNumber" />
        </div>
        <button v-if="shown.tracking" type="button" class="h-11 shrink-0 rounded-xl bg-gray-900 px-4 text-sm font-semibold text-white active:scale-[.97]" @click="emit('copy', shown.tracking)">{{ t.copy }}</button>
      </div>

      <dl class="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1.5 text-sm">
        <template v-for="[k, v] in facts" :key="k"><dt class="text-gray-500">{{ k }}</dt><dd class="break-words text-gray-900">{{ v }}</dd></template>
      </dl>

      <button v-if="linkKey" type="button" class="h-11 w-full rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50" @click="emit('open-chapter', linkKey)">{{ t.openChapter }}</button>

      <p v-if="error" role="alert" class="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>

      <!-- already settled: who, why, and undo -->
      <button v-if="shown.status === 'resolved' && shown.resolution" type="button" :disabled="saving" class="h-12 w-full rounded-xl border border-gray-300 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50" @click="emit('undo', shown.resolution.id)">{{ t.undo }}</button>

      <div v-else-if="shown.status === 'probable' && reasons.length" class="space-y-2">
        <h3 class="text-sm font-bold text-gray-900">{{ t.same }}</h3>
        <button type="button" :disabled="saving" class="h-12 w-full rounded-xl bg-primary-500 text-sm font-semibold text-white hover:bg-primary-600 disabled:opacity-50" @click="emit('resolve', { row: shown, reason: 'found', note: '' })">{{ t.yes }}</button>
        <button type="button" :disabled="saving" class="h-12 w-full rounded-xl border border-gray-300 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50" @click="emit('resolve', { row: shown, reason: 'other', note: t.notSameNote(shown.notice.tracking) })">{{ t.no2 }}</button>
        <p class="text-xs text-gray-600">{{ t.ifNot }}</p>
      </div>

      <div v-else-if="reasons.length" class="space-y-2">
        <h3 class="text-sm font-bold text-gray-900">{{ t.what }}</h3>
        <input v-model="note" type="text" maxlength="500" :placeholder="t.note" :aria-label="t.note" class="h-11 w-full rounded-xl border border-gray-200 px-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary-500">
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="(r, i) in reasons"
            :key="r"
            type="button"
            :disabled="saving"
            class="min-h-[48px] rounded-xl border px-3 py-2 text-sm font-semibold leading-tight disabled:opacity-50"
            :class="i === 0 ? 'col-span-2 border-primary-500 bg-primary-500 text-white hover:bg-primary-600' : 'border-gray-200 text-gray-800 hover:bg-gray-50'"
            @click="emit('resolve', { row: shown, reason: r, note: note.trim() })"
          >{{ reasonLabel(r, shown, lang) }}</button>
        </div>
      </div>
    </div>
  </MailboxSheet>
</template>

<script setup>
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import MailboxStatus from '~/components/admin/MailboxStatus.vue'
import MailboxTracking from '~/components/admin/MailboxTracking.vue'
import { carrierName, compareNumbers, reasonLabel, reasonsFor, rowHelp, rowStatus, whenText } from '~/utils/mailboxCheck'

const props = defineProps({
  row: { type: Object, default: null },
  chapter: { type: Object, default: null }, // the chapter the row belongs to, when known
  here: { type: String, default: null }, // the chapter on screen: no link to where the person already is
  lang: { type: String, required: true },
  saving: Boolean,
  error: { type: String, default: '' },
})
const emit = defineEmits(['close', 'copy', 'resolve', 'undo', 'open-chapter'])

// the row stays drawn while the sheet slides away
const shown = ref(null)
const note = ref('')
watch(() => props.row, (r) => { if (r) { if (r.id !== shown.value?.id) note.value = ''; shown.value = r } }, { immediate: true })
watch(() => !!props.row, (isOpen) => { if (isOpen) note.value = '' })

const t = computed(() => (props.lang === 'es'
  ? { title: 'Paquete', close: 'Cerrar', photo: 'Foto de la etiqueta', openPhoto: 'Abrir la foto', number: 'Número de rastreo', noNumber: 'Sin número', copy: 'Copiar', openChapter: 'Ver su recolección', undo: 'Deshacer', what: '¿Qué pasó con este paquete?', same: '¿Es el mismo paquete?', note: 'Nota (opcional)', yes: 'Sí, es el mismo', no2: 'No es el mismo', ifNot: 'Si no es el mismo, el que avisó el buzón queda como faltante.', notSameNote: (n) => `No es el mismo que ${n}`, theirs: 'El buzón avisó', ours: 'La etiqueta dice',
      announced: 'Avisado', scanned: 'Escaneado', inTijuana: 'En Tijuana', name: 'Nombre', message: 'Mensaje', by: 'Resuelto', noteK: 'Nota', no: 'No' }
  : { title: 'Package', close: 'Close', photo: 'Label photo', openPhoto: 'Open the photo', number: 'Tracking number', noNumber: 'No number', copy: 'Copy', openChapter: 'See its pickup', undo: 'Undo', what: 'What happened to this package?', same: 'Is it the same package?', note: 'Note (optional)', yes: 'Yes, it is the same', no2: 'No, it is another one', ifNot: 'If it is another one, the package the PO box announced counts as missing.', notSameNote: (n) => `Not the same as ${n}`, theirs: 'The PO box announced', ours: 'The label says',
      announced: 'Announced', scanned: 'Scanned', inTijuana: 'In Tijuana', name: 'Name', message: 'Message', by: 'Resolved', noteK: 'Note', no: 'No' }))
const status = computed(() => rowStatus(shown.value, props.lang, props.chapter))
const help = computed(() => rowHelp(shown.value, props.lang, props.chapter))
const pair = computed(() => {
  const { notice, scan, status: s } = shown.value
  if (s !== 'probable' || !notice?.tracking || !scan?.tracking) return null
  const [a, b] = compareNumbers(notice.tracking, scan.tracking)
  return [{ label: t.value.theirs, pieces: a }, { label: t.value.ours, pieces: b }]
})
const reasons = computed(() => reasonsFor(shown.value, props.chapter))
const linkKey = computed(() => {
  const k = shown.value.late_chapter || shown.value.chapter_key
  return k && k !== props.here ? k : null
})
const facts = computed(() => {
  const r = shown.value, L = props.lang
  return [
    [t.value.announced, r.notice ? whenText(r.notice.received_at, L) : t.value.no],
    [t.value.scanned, r.scan ? whenText(r.scan.created_at, L) : t.value.no],
    r.tijuana && [t.value.inTijuana, whenText(r.tijuana.created_at, L)],
    r.recipient_name && [t.value.name, r.recipient_name],
    r.notice?.text && !pair.value && [t.value.message, r.notice.text],
    r.resolution && [t.value.by, [whenText(r.resolution.at, L), r.resolution.by].filter(Boolean).join(' · ')],
    r.resolution?.note && [t.value.noteK, r.resolution.note],
  ].filter(Boolean)
})
</script>
