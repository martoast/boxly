<template>
  <!-- "Ya explicado": packages the PO box charged and nobody scanned, and a person knows why. Covers that many only. -->
  <MailboxSheet :open="gap > 0" :title="t.title" :close-label="t.close" @close="emit('close')">
    <form class="space-y-4" @submit.prevent="emit('save', note.trim())">
      <p class="text-sm text-gray-700">{{ t.what(shown) }}</p>
      <div>
        <label for="mbx-gap-note" class="block text-base font-semibold text-gray-900">{{ t.why }}</label>
        <textarea id="mbx-gap-note" v-model="note" rows="2" maxlength="500" required :placeholder="t.example" class="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500" />
      </div>
      <p v-if="error" role="alert" class="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
      <button type="submit" :disabled="saving || !note.trim()" class="h-14 w-full rounded-2xl bg-primary-500 text-base font-bold text-white hover:bg-primary-600 disabled:opacity-50">{{ saving ? t.saving : t.save }}</button>
    </form>
  </MailboxSheet>
</template>

<script setup>
import MailboxSheet from '~/components/admin/MailboxSheet.vue'

const props = defineProps({
  gap: { type: Number, default: 0 }, // how many packages; 0: closed
  before: { type: String, default: '' }, // what this pickup already said, so it is not lost
  lang: { type: String, required: true },
  saving: Boolean,
  error: { type: String, default: '' },
})
const emit = defineEmits(['close', 'save'])
const note = ref('')
const shown = ref(0) // stays while the sheet slides away
watch(() => props.gap, (n) => { if (n) { shown.value = n; note.value = props.before } }, { immediate: true })
const t = computed(() => (props.lang === 'es'
  ? { title: 'Explicar el cobro', close: 'Cerrar', what: (n) => `Cobraron ${n} ${n === 1 ? 'paquete' : 'paquetes'} que no escaneamos. Si después cobran más, vuelve a avisar.`, why: '¿Por qué?', example: 'Ej. nos cobraron un paquete de otra empresa', save: 'Guardar', saving: 'Guardando…' }
  : { title: 'Explain the charge', close: 'Close', what: (n) => `They charged for ${n} ${n === 1 ? 'package' : 'packages'} we did not scan. If they charge more later, it shows again.`, why: 'Why?', example: 'E.g. they charged us for another company\'s package', save: 'Save', saving: 'Saving…' }))
</script>
