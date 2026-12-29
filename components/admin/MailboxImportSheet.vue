<template>
  <MailboxSheet :open="open" :title="t.title" :close-label="t.close" @close="emit('close')">
    <div class="space-y-4">
      <template v-if="!preview">
        <p class="text-sm text-gray-600">{{ t.how }}</p>
        <label class="flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-gray-300 px-4 text-center hover:border-primary-400 focus-within:ring-2 focus-within:ring-primary-500" :class="working && 'pointer-events-none opacity-50'">
          <span class="text-sm font-semibold text-primary-600">{{ working ? t.reading : t.pick }}</span>
          <span class="text-xs text-gray-500">{{ t.nothingYet }}</span>
          <input type="file" accept=".txt,.zip,text/plain" class="sr-only" :disabled="working" @change="pick">
        </label>
      </template>

      <template v-else>
        <p class="truncate text-sm text-gray-500">{{ t.messages(preview.messages) }} · {{ file.name }}</p>
        <!-- another time zone: the words would land on the wrong notices, or on none -->
        <p v-if="preview.warning" role="alert" class="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{{ preview.warning.code === 'time_zone' ? t.zone(preview.warning.shift_hours) : preview.warning.message }}</p>
        <dl class="grid grid-cols-2 gap-2">
          <div v-for="[k, v, warn] in figures" :key="k" class="rounded-2xl p-3" :class="warn ? 'bg-amber-50' : 'bg-gray-50'">
            <dd class="text-2xl font-extrabold tabular-nums">{{ v }}</dd>
            <dt class="text-xs" :class="warn ? 'text-amber-900' : 'text-gray-600'">{{ k }}</dt>
          </div>
        </dl>
        <!-- only one person's messages are the PO box's: say whose, and let it be changed -->
        <fieldset>
          <legend class="text-sm font-bold">{{ t.who }}</legend>
          <div class="mt-1 space-y-2">
            <label v-for="s in preview.senders.slice(0, 5)" :key="s.name" class="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-3 text-sm" :class="s.name === sender ? 'border-primary-500 bg-primary-50' : 'border-gray-200'">
              <input type="radio" name="mbx-sender" :value="s.name" :checked="s.name === sender" :disabled="working" class="h-5 w-5 text-primary-600 focus:ring-primary-500" @change="send(true, s.name)">
              <span class="min-w-0 flex-1 truncate font-semibold">{{ s.name }}</span>
              <span class="shrink-0 text-xs text-gray-600">{{ t.numbers(s.tracking_numbers) }}</span>
            </label>
          </div>
          <p class="mt-1 text-xs" :class="sender ? 'text-gray-600' : 'font-semibold text-amber-800'">{{ sender ? t.onlyTheirs : t.choose }}</p>
        </fieldset>
        <div v-if="sample.length">
          <h3 class="text-sm font-bold">{{ t.sample }}</h3>
          <ul class="mt-1 divide-y divide-gray-100">
            <li v-for="(r, i) in sample" :key="i" class="flex items-baseline justify-between gap-3 py-2">
              <MailboxTracking :tracking="r.tracking" :empty="t.noNumber" />
              <span class="shrink-0 text-xs text-gray-500">{{ whenText(r.received_at, lang) }}</span>
            </li>
          </ul>
        </div>
        <p v-if="!total" class="text-sm text-gray-600">{{ t.nothing }}</p>
        <button v-if="total" type="button" :disabled="working || !sender" class="h-14 w-full rounded-2xl text-base font-bold disabled:opacity-50" :class="preview.warning ? 'border border-gray-300 text-gray-800 hover:bg-gray-50' : 'bg-primary-500 text-white hover:bg-primary-600'" @click="send(false)">{{ working ? t.importing : preview.warning ? t.anyway : t.go(total) }}</button>
        <button type="button" :disabled="working" class="h-11 w-full rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50" @click="reset">{{ t.other }}</button>
      </template>
      <p v-if="error" role="alert" class="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
    </div>
  </MailboxSheet>
</template>

<script setup>
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import MailboxTracking from '~/components/admin/MailboxTracking.vue'
import { whenText } from '~/utils/mailboxCheck'

const props = defineProps({ open: Boolean, ns: { type: String, required: true }, lang: { type: String, required: true } })
const emit = defineEmits(['close', 'imported'])
const { $customFetch } = useNuxtApp()

const file = ref(null)
const preview = ref(null)
const working = ref(false)
const error = ref('')
// whose messages are saved. The PO box we have on file is taken as it is; anybody else is a guess until a person says so
const sender = ref(null)
const reset = () => { file.value = null; sender.value = null; preview.value = null; error.value = '' }
watch(() => props.open, (isOpen) => { if (isOpen) reset() })

const total = computed(() => (preview.value?.created || 0) + (preview.value?.updated || 0))
const sample = computed(() => (preview.value?.sample || []).slice(0, 5))
const t = computed(() => (props.lang === 'es'
  ? { title: 'Importar chat de WhatsApp', close: 'Cerrar', how: 'En WhatsApp abre el chat del buzón → Exportar chat → Sin archivos. Si te da un .zip, ábrelo y elige el .txt.', pick: 'Elegir el archivo .txt', nothingYet: 'Primero ves qué se va a guardar.', reading: 'Leyendo…', who: '¿Quién es el buzón?', numbers: (n) => `${n} ${n === 1 ? 'número' : 'números'}`, zip: 'Es un .zip: ábrelo y elige el .txt que trae.', messages: (n) => `${n} ${n === 1 ? 'mensaje' : 'mensajes'}`, filled: 'avisos vacíos que se completan', created: 'avisos nuevos', blank: 'avisos que siguen vacíos', without: 'mensajes sin número de rastreo', reopened: 'resueltos que se revisan otra vez', onlyTheirs: 'Solo se guardan sus mensajes.', choose: 'Elige quién es el buzón para poder guardar.', zone: (h) => `Las horas de este archivo no coinciden con los avisos: parecen ir ${Math.abs(h)} h ${h > 0 ? 'atrasadas' : 'adelantadas'}. El teléfono estaba en otra zona horaria. No lo guardes: exporta el chat con la hora de San Diego.`, sample: 'Así se leen', noNumber: 'Sin número', nothing: 'No hay nada nuevo en este archivo.', go: (n) => `Guardar ${n} ${n === 1 ? 'aviso' : 'avisos'}`, anyway: 'Guardar de todos modos', importing: 'Guardando…', other: 'Elegir otro archivo', failed: 'No se pudo leer el archivo. Revisa que sea el .txt del chat.' }
  : { title: 'Import WhatsApp chat', close: 'Close', how: 'In WhatsApp open the PO box chat → Export chat → Without media. If you get a .zip, open it and choose the .txt.', pick: 'Choose the .txt file', nothingYet: 'You see what will be saved first.', reading: 'Reading…', who: 'Who is the PO box?', numbers: (n) => `${n} ${n === 1 ? 'number' : 'numbers'}`, zip: 'It is a .zip: open it and choose the .txt inside.', messages: (n) => `${n} ${n === 1 ? 'message' : 'messages'}`, filled: 'blank notices completed', created: 'new notices', blank: 'notices still blank', without: 'messages without a tracking number', reopened: 'resolved ones to check again', onlyTheirs: 'Only their messages are saved.', choose: 'Choose who the PO box is to be able to save.', zone: (h) => `The times in this file do not match the notices: they seem ${Math.abs(h)} h ${h > 0 ? 'behind' : 'ahead'}. The phone was in another time zone. Do not save it: export the chat with San Diego time.`, sample: 'This is how they read', noNumber: 'No number', nothing: 'There is nothing new in this file.', go: (n) => `Save ${n} ${n === 1 ? 'notice' : 'notices'}`, anyway: 'Save anyway', importing: 'Saving…', other: 'Choose another file', failed: 'The file could not be read. Check that it is the chat .txt.' }))
const figures = computed(() => [
  [t.value.filled, preview.value.filled], [t.value.created, preview.value.created],
  [t.value.blank, preview.value.left_blank, preview.value.left_blank > 0], [t.value.without, preview.value.without_tracking, preview.value.without_tracking > 0],
  ...(preview.value.reopened ? [[t.value.reopened, preview.value.reopened, true]] : []),
])

const send = async (dry, who = sender.value) => {
  working.value = true
  error.value = ''
  try {
    const body = new FormData()
    body.append('file', file.value)
    if (who) body.append('sender', who)
    const res = await $customFetch(`${props.ns}/mailbox-check/import`, { method: 'POST', body, query: dry ? { dry_run: 1 } : undefined })
    if (dry) {
      preview.value = res
      sender.value = who || (res.sender_known ? res.sender : null)
    }
    else emit('imported', res)
  } catch (e) {
    console.error(e)
    error.value = t.value.failed
  } finally {
    working.value = false
  }
}
const pick = (e) => {
  file.value = e.target.files?.[0] || null
  e.target.value = ''
  if (!file.value) return
  if (/\.zip$/i.test(file.value.name)) error.value = t.value.zip
  else send(true)
}
</script>
