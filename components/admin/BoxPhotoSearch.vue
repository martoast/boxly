<template>
  <div>
    <div class="relative">
      <MagnifyingGlassIcon class="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
      <input ref="input" v-model="q" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" spellcheck="false" :placeholder="t.searchHint" :aria-label="t.search" class="h-14 w-full rounded-2xl border border-gray-200 bg-white pl-11 pr-14 text-base text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500">
      <button v-if="q || closable" type="button" class="absolute right-1 top-1 grid h-12 w-12 place-items-center text-gray-500" :aria-label="t.close" @click="clear"><XMarkIcon class="h-6 w-6" /></button>
    </div>
    <p v-if="said" class="px-1 pt-2 text-[15px]" :class="failed ? 'font-medium text-red-700' : 'text-gray-600'" role="status">{{ said }}</p>
  </div>
</template>

<script setup>
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { errorText, readOrders } from '~/utils/boxPhotos'
import { WORDS } from '~/utils/boxPhotoWords'

const props = defineProps({ ns: { type: String, required: true }, lang: { type: String, required: true }, autofocus: Boolean, closable: Boolean })
const emit = defineEmits(['found', 'close'])
const { $customFetch } = useNuxtApp()
const t = computed(() => WORDS[props.lang])
const q = ref('')
const input = ref(null)
const said = ref('')
const failed = ref(false)
let timer = null, run = 0
const search = async () => {
  const text = q.value.trim(), mine = ++run
  failed.value = false
  if (text.length < 2) { emit('found', []); said.value = text ? t.value.searchMore : ''; return }
  said.value = t.value.loading
  try {
    const res = await $customFetch(`${props.ns}/box-photos/orders`, { query: { search: text } })
    const rows = readOrders(res)
    if (mine !== run) return
    emit('found', rows)
    said.value = rows.length ? t.value.results(rows.length) + (res?.more ? `. ${t.value.moreResults}` : '') : t.value.none(text)
  } catch (e) {
    if (mine !== run) return
    failed.value = true
    said.value = errorText(e, props.lang)
  }
}
watch(q, () => { clearTimeout(timer); timer = setTimeout(search, 300) })
const clear = () => { if (q.value) { q.value = ''; input.value?.focus() } else emit('close') }
onMounted(() => { if (props.autofocus) nextTick(() => input.value?.focus()) })
onBeforeUnmount(() => { clearTimeout(timer); run++ })
</script>
