<template>
  <!-- What a person decided about a box marked "puede que no se pueda enviar". Only on the order page -->
  <MailboxSheet :open="!!hold" :title="t.resolve" :close-label="t.close" @close="emit('close')">
    <template v-if="last">
      <p class="mt-1 text-[15px] text-gray-700"><b class="font-semibold text-gray-900">{{ reasonText(last.reason, lang) }}</b><template v-if="last.note">. {{ last.note }}</template></p>
      <div class="mt-3 space-y-2" role="radiogroup" :aria-label="t.resolve">
        <button v-for="r in RESOLUTIONS" :key="r.key" type="button" role="radio" :aria-checked="pick === r.key" class="min-h-[56px] w-full rounded-2xl border px-4 py-2 text-left text-base font-semibold" :class="pick === r.key ? 'border-primary-500 bg-primary-50 text-primary-900 ring-1 ring-primary-500' : 'border-gray-200 text-gray-900 hover:bg-gray-50'" @click="pick = r.key">{{ r[lang] }}<span v-if="pick === r.key" class="mt-0.5 block text-[13px] font-normal text-gray-700">{{ t.resolveHint[r.key] }}</span></button>
      </div>
      <label class="mt-3 block text-[13px] font-semibold text-gray-700">{{ t.resolveNote }}<input v-model="note" type="text" maxlength="500" autocomplete="off" class="mt-1 h-12 w-full rounded-xl border border-gray-200 px-3 text-base font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500"></label>
      <p v-if="error" role="alert" class="mt-3 text-[15px] font-medium text-red-700">{{ error }}</p>
      <button type="button" :disabled="!pick || saving" class="mt-4 h-14 w-full rounded-2xl bg-primary-500 text-base font-bold text-white hover:bg-primary-600 disabled:bg-gray-200 disabled:text-gray-600" @click="emit('save', { resolution: pick, resolution_note: note.trim() || null })">{{ t.resolveSave }}</button>
    </template>
  </MailboxSheet>
</template>

<script setup>
import MailboxSheet from '~/components/admin/MailboxSheet.vue'
import { RESOLUTIONS, reasonText } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({ hold: { type: Object, default: null }, lang: { type: String, required: true }, saving: Boolean, error: { type: String, default: '' } })
const emit = defineEmits(['close', 'save'])
const t = computed(() => WORDS[props.lang])
const pick = ref('')
const note = ref('')
const last = ref(null) // stays while the sheet slides away
watch(() => props.hold, (h) => { if (h) { last.value = h; pick.value = note.value = '' } })
</script>
