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
        <p id="mbx-hint" class="mt-2 text-center text-sm text-gray-500 tabular-nums">{{ count ? t.receipt(Number(count)) : t.empty }}</p>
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
      </div>

      <p v-if="error" role="alert" class="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>

      <button type="submit" :disabled="saving" class="h-14 w-full rounded-2xl bg-primary-500 text-base font-bold text-white shadow-lg shadow-primary-500/20 hover:bg-primary-600 disabled:opacity-50">{{ saving ? t.saving : count ? t.save : t.saveEmpty }}</button>
      <button v-if="pickup" type="button" :disabled="saving" class="h-11 w-full rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50" @click="remove">{{ t.remove }}</button>
    </form>
  </MailboxSheet>
</template>

<script setup>
import { BackspaceIcon } from '@heroicons/vue/24/outline'
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import { fromLocalField, toLocalField, whenText } from '~/utils/mailboxCheck'

const props = defineProps({
  open: Boolean,
  pickup: { type: Object, default: null }, // the one being edited
  defaultAt: { type: String, default: null }, // adding the charge of a pickup already scanned: its first scan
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
const at = computed(() => fromLocalField(local.value))
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  phone.value = window.matchMedia('(max-width: 639px)').matches
  count.value = props.pickup?.charged_count != null ? String(props.pickup.charged_count) : ''
  local.value = toLocalField(props.pickup?.picked_up_at || props.defaultAt || new Date())
  editTime.value = false
})
const press = (k) => { count.value = k === 'del' ? count.value.slice(0, -1) : (count.value + k).slice(0, 4) }

const t = computed(() => (props.lang === 'es'
  ? { title: 'Registrar recolección', edit: 'Editar recolección', close: 'Cerrar', howMany: '¿Cuántos paquetes cobraron?', empty: 'Es el número de paquetes del recibo.', receipt: (n) => `A $1 por paquete, el recibo debe decir $${n}.00 USD`, del: 'Borrar', tz: 'hora de San Diego', change: 'Cambiar', when: 'Fecha y hora', save: 'Guardar', saveEmpty: 'Guardar sin el número', saving: 'Guardando…', remove: 'Eliminar recolección', sure: '¿Eliminar esta recolección?' }
  : { title: 'Register pickup', edit: 'Edit pickup', close: 'Close', howMany: 'How many packages did they charge?', empty: 'It is the number of packages on the receipt.', receipt: (n) => `At $1 per package, the receipt should say $${n}.00 USD`, del: 'Delete', tz: 'San Diego time', change: 'Change', when: 'Date and time', save: 'Save', saveEmpty: 'Save without the number', saving: 'Saving…', remove: 'Delete pickup', sure: 'Delete this pickup?' }))

const save = () => { if (at.value) emit('save', { picked_up_at: at.value, charged_count: count.value === '' ? null : Number(count.value) }) }
const remove = () => { if (confirm(t.value.sure)) emit('remove') }
</script>
