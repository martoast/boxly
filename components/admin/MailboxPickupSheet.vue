<template>
  <MailboxSheet :open="open" :title="pickup ? t.edit : t.title" :close-label="t.close" @close="emit('close')" @shown="input?.focus()">
    <form class="space-y-4" @submit.prevent="save">
      <div>
        <label for="mbx-count" class="block text-base font-semibold text-gray-900">{{ t.howMany }}</label>
        <input
          id="mbx-count"
          ref="input"
          v-model="count"
          type="text"
          :inputmode="phone ? 'none' : 'numeric'"
          pattern="[0-9]*"
          maxlength="4"
          autocomplete="off"
          placeholder="0"
          aria-describedby="mbx-hint"
          class="mt-2 h-20 w-full rounded-2xl border border-gray-200 text-center text-5xl font-extrabold tabular-nums placeholder:text-gray-300 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
          style="font-size: 3rem"
          @input="count = count.replace(/\D/g, '')"
        >
        <p id="mbx-hint" class="mt-2 text-center text-sm tabular-nums" :class="tooMany ? 'font-semibold text-red-700' : 'text-gray-500'">{{ tooMany ? t.max : count ? t.receipt(Number(count)) : t.empty }}</p>
      </div>

      <!-- the phone's keypad, on the page: opens with the sheet, no keyboard covering the button -->
      <div class="grid grid-cols-3 gap-2 sm:hidden">
        <template v-for="k in ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']" :key="k">
          <span v-if="!k" />
          <button v-else type="button" class="grid h-14 place-items-center rounded-2xl bg-gray-100 text-2xl font-bold text-gray-900 active:bg-gray-200" :aria-label="k === 'del' ? t.del : k" @click="press(k)">
            <BackspaceIcon v-if="k === 'del'" class="h-6 w-6" /><template v-else>{{ k }}</template>
          </button>
        </template>
      </div>

      <div class="rounded-2xl bg-gray-50 px-3">
        <div v-if="!editTime" class="flex min-h-[48px] items-center justify-between gap-3">
          <p class="text-sm text-gray-700">{{ whenText(at, lang) }} <span class="text-gray-500">({{ t.tz }})</span></p>
          <button type="button" class="h-11 px-2 text-sm font-semibold text-primary-600" @click="editTime = true">{{ t.change }}</button>
        </div>
        <label v-else class="block py-3">
          <span class="text-xs font-semibold text-gray-500">{{ t.when }} ({{ t.tz }})</span>
          <input v-model="local" type="datetime-local" required :max="toLocalField(new Date(Date.now() + 600000))" class="mt-1 h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 text-base">
        </label>
        <!-- which scans this pickup is about: at another hour it would stand alone, and these would never get their charge -->
        <div v-if="target" class="border-t border-gray-200 py-2 text-sm">
          <p v-if="joins && !another" class="text-gray-900">{{ t.forThese(target.counts.scanned, scannedAt) }}</p>
          <p v-else-if="joins" class="text-gray-700">{{ t.addsTo(scannedAt) }}</p>
          <p v-else-if="another" class="text-gray-700">{{ t.apart }}</p>
          <p v-else role="alert" class="font-semibold text-amber-800">{{ t.notJoined(target.counts.scanned, scannedAt) }}</p>
          <button v-if="suggested || !joins" type="button" class="-mb-2 h-11 font-semibold text-primary-600" @click="another || !joins ? useScans() : useNow()">{{ another || !joins ? t.theseScans(scannedAt) : t.another }}</button>
        </div>
      </div>

      <p v-if="error" role="alert" class="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>

      <button type="submit" :disabled="saving || count === '' || tooMany" class="h-14 w-full rounded-2xl bg-primary-500 text-base font-bold text-white shadow-lg shadow-primary-500/20 hover:bg-primary-600 disabled:opacity-50">{{ saving ? t.saving : t.save }}</button>
      <button v-if="count === ''" type="button" :disabled="saving" class="h-11 w-full rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50" @click="save">{{ t.noReceipt }}</button>
      <button v-if="pickup" type="button" :disabled="saving" class="h-11 w-full rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50" @click="remove">{{ t.remove }}</button>
    </form>
  </MailboxSheet>
</template>

<script setup>
import { BackspaceIcon } from '@heroicons/vue/24/outline'
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import { chargedOf, fromLocalField, joinedBy, toLocalField, whenText } from '~/utils/mailboxCheck'

const props = defineProps({
  open: Boolean,
  pickup: { type: Object, default: null }, // the one being edited
  target: { type: Object, default: null }, // the chapter whose scans this pickup is for; none: a pickup at this moment
  suggested: Boolean, // the screen picked the target, the person did not: it can be another pickup
  chapters: { type: Array, default: () => [] },
  lang: { type: String, required: true },
  saving: Boolean,
  error: { type: String, default: '' },
})
const emit = defineEmits(['close', 'save', 'remove'])

const input = ref(null)
const count = ref('')
const local = ref('')
const editTime = ref(false)
const phone = ref(false)
const another = ref(false)
const at = computed(() => fromLocalField(local.value))
const MAX = 5000 // the API's limit
const tooMany = computed(() => Number(count.value) > MAX)
const scannedAt = computed(() => (props.target ? whenText(props.target.first_scan_at, props.lang) : ''))
const joins = computed(() => !!props.target && joinedBy(at.value, props.chapters, props.pickup?.id)?.key === props.target.key)
const useScans = () => { another.value = false; local.value = toLocalField(props.target.first_scan_at) }
const useNow = () => { another.value = true; local.value = toLocalField(new Date()) }
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  phone.value = window.matchMedia('(max-width: 639px)').matches
  count.value = String((props.pickup && chargedOf(props.pickup)) ?? '')
  local.value = toLocalField(props.pickup?.picked_up_at || props.target?.first_scan_at || new Date())
  editTime.value = false
  another.value = false
})
const press = (k) => { count.value = k === 'del' ? count.value.slice(0, -1) : (count.value + k).slice(0, 4) }

const t = computed(() => (props.lang === 'es'
  ? { title: 'Registrar recolección', edit: 'Editar recolección', close: 'Cerrar', howMany: '¿Cuántos paquetes cobraron?', empty: 'Es el número de paquetes del recibo.', receipt: (n) => `A $1 por paquete, el recibo debe decir $${n}.00 USD`, del: 'Borrar', tz: 'hora de San Diego', change: 'Cambiar', when: 'Fecha y hora', save: 'Guardar', noReceipt: 'No tengo el recibo', max: 'El máximo es 5000. Revisa el número.',
      forThese: (n, w) => `Para ${n === 1 ? 'el paquete escaneado' : `los ${n} paquetes escaneados`} ${w}`, another: 'Es otra recolección', theseScans: (w) => `Es la que se escaneó ${w}`, apart: 'Queda aparte, por escanear.',
      addsTo: (w) => `Por la hora, se suma a lo escaneado ${w}.`, notJoined: (n, w) => `A esa hora no se une a ${n === 1 ? 'lo escaneado' : `los ${n} paquetes escaneados`} ${w}: queda como otra recolección.`, saving: 'Guardando…', remove: 'Eliminar recolección', sure: '¿Eliminar esta recolección?' }
  : { title: 'Register pickup', edit: 'Edit pickup', close: 'Close', howMany: 'How many packages did they charge?', empty: 'It is the number of packages on the receipt.', receipt: (n) => `At $1 per package, the receipt should say $${n}.00 USD`, del: 'Delete', tz: 'San Diego time', change: 'Change', when: 'Date and time', save: 'Save', noReceipt: 'I do not have the receipt', max: 'The most is 5000. Check the number.',
      forThese: (n, w) => `For the ${n === 1 ? 'package' : `${n} packages`} scanned ${w}`, another: 'It is another pickup', theseScans: (w) => `It is the one scanned ${w}`, apart: 'It stays separate, to be scanned.',
      addsTo: (w) => `At this time it is added to what was scanned ${w}.`, notJoined: (n, w) => `At that time it does not join the ${n === 1 ? 'package' : `${n} packages`} scanned ${w}: it becomes another pickup.`, saving: 'Saving…', remove: 'Delete pickup', sure: 'Delete this pickup?' }))

const save = () => { if (at.value) emit('save', { picked_up_at: at.value, charged_count: count.value === '' ? null : Number(count.value) }) }
const remove = () => { if (confirm(t.value.sure)) emit('remove') }
</script>
