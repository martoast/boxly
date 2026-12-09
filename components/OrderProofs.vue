<template>
  <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between gap-3">
      <h2 class="font-semibold text-gray-900">{{ t.title }} <span v-if="list.length" class="text-xs font-medium text-gray-500">{{ list.length }}</span></h2>
      <button type="button" class="text-sm font-semibold text-primary-600 hover:text-primary-700 disabled:opacity-50" :disabled="uploading" @click="input?.click()">
        {{ uploading ? t.uploading : t.add }}
      </button>
      <input ref="input" type="file" accept="application/pdf,.pdf" multiple class="hidden" @change="upload">
    </div>
    <div class="p-4 space-y-2">
      <p v-if="!list.length" class="text-sm text-gray-500">{{ t.empty }}</p>
      <div v-for="(f, i) in list" :key="f.path || i" class="flex items-center justify-between gap-3 p-3 rounded-lg border border-gray-100">
        <a :href="f.url" target="_blank" rel="noopener" class="flex items-center gap-2 min-w-0 group">
          <svg class="w-5 h-5 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
          <span class="text-sm font-medium text-gray-700 truncate group-hover:text-primary-700">{{ f.filename || `${t.file} ${i + 1}` }}</span>
        </a>
        <div class="flex items-center gap-3 flex-shrink-0">
          <a :href="f.url" target="_blank" rel="noopener" class="text-xs font-semibold text-primary-600">{{ t.view }}</a>
          <button v-if="canDelete" type="button" class="text-xs font-semibold text-red-600 hover:text-red-700" @click="remove(i)">{{ t.remove }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * PROOF OF PURCHASE on an order — receipts / store invoices as PDFs — added at ANY stage (Alex 2026-12-09: a paid customer sent her
 * receipts on WhatsApp and nobody could attach them). Used on the customer's order page (endpoint /orders/{id}/proofs) and the
 * admin's (/admin/orders/{id}/proofs). Both answer with data.proof_of_purchase_files; the list updates from that.
 */
const props = defineProps({
  files: { type: Array, default: () => [] },
  endpoint: { type: String, required: true }, // '/orders/123/proofs' | '/admin/orders/123/proofs'
  canDelete: { type: Boolean, default: true },
})
const emit = defineEmits(['update'])
const { $customFetch, $toast } = useNuxtApp()
const { t: createTranslations } = useLanguage()
const t = createTranslations({
  title: { es: 'Comprobantes de compra', en: 'Proof of purchase' },
  add: { es: '+ Agregar recibo (PDF)', en: '+ Add receipt (PDF)' },
  uploading: { es: 'Subiendo…', en: 'Uploading…' },
  empty: { es: 'Aún no hay recibos. Agrega los tickets o facturas de tus compras en PDF.', en: 'No receipts yet. Add your store receipts or invoices as PDFs.' },
  file: { es: 'Archivo', en: 'File' },
  view: { es: 'Ver', en: 'View' },
  remove: { es: 'Quitar', en: 'Remove' },
  pdfOnly: { es: 'Solo se aceptan archivos PDF.', en: 'Only PDF files are accepted.' },
  tooBig: { es: 'Archivo muy grande (máx. 25 MB).', en: 'File too large (max 25 MB).' },
  uploaded: { es: 'Recibo agregado', en: 'Receipt added' },
  error: { es: 'No se pudo subir el archivo', en: 'Could not upload the file' },
})

const list = ref([...props.files])
watch(() => props.files, (v) => { list.value = [...(v || [])] })
const input = ref(null)
const uploading = ref(false)

const done = (res) => {
  const files = res?.data?.proof_of_purchase_files
  if (Array.isArray(files)) { list.value = files; emit('update', files) }
}

async function upload(event) {
  const files = [...(event.target.files || [])]
  event.target.value = ''
  if (!files.length) return
  // PDF only — legal / law enforcement need the order-confirmation PDF, not images (same rule as the API)
  if (!files.every((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) return $toast.error(t.value.pdfOnly)
  if (files.some((f) => f.size > 25 * 1024 * 1024)) return $toast.error(t.value.tooBig)
  uploading.value = true
  try {
    for (const f of files) { // one per request: phone PDFs of receipts run 10–17 MB
      const form = new FormData()
      form.append('files[]', f)
      done(await $customFetch(props.endpoint, { method: 'POST', body: form }))
    }
    $toast.success(t.value.uploaded)
  } catch (e) {
    $toast.error(e?.data?.message || t.value.error)
  } finally {
    uploading.value = false
  }
}

async function remove(i) {
  try { done(await $customFetch(`${props.endpoint}/${i}`, { method: 'DELETE' })) } catch (e) { $toast.error(e?.data?.message || t.value.error) }
}
</script>
