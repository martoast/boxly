<template>
  <!-- WHOSE IS THIS? One tap settles it. Over the still photo while scanning (sheet), or on its own at the end (kept scans). -->
  <div class="whose" :class="{ sheet, typing }" :style="sheet && kb ? { bottom: `${kb}px` } : undefined">
    <template v-if="!typing && mode === 'who'">
      <h1>{{ t.whose }}</h1>
      <p v-if="sheet" class="sub"><template v-if="item.name">{{ t.says }} <b>{{ item.name }}</b></template><template v-else>{{ t.noName }}</template></p>
      <div v-else class="name"><small>{{ item.name ? t.says : t.noName }}</small><b v-if="item.name">{{ item.name }}</b></div>
      <button v-for="c in item.candidates || []" :key="c.id" type="button" class="pick" @click="pick(c)">{{ c.name }}<small>{{ c.city || '\u00a0' }}</small></button>
    </template>

    <template v-if="mode === 'who'">
      <!-- one field, there from the start: a tap on it opens the keyboard at once (iPhone only allows that from the tap itself) -->
      <label class="find" :class="{ on: typing }"><span aria-hidden="true">🔍</span><input ref="field" v-model="query" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" :placeholder="t.search" :aria-label="t.search" @focus="focused = true" @blur="focused = false"></label>
      <template v-if="typing">
        <button v-for="c in found" :key="c.id" type="button" class="pick" @pointerdown.prevent @click="pick(c)">{{ c.name }}<small>{{ c.city || '\u00a0' }}</small></button>
        <p v-if="query.trim() && !found.length && !looking" class="sub">{{ t.nobody }}</p>
      </template>
      <div v-if="!focused" class="links">
        <button type="button" :class="sheet ? 'l' : 'g'" @click="settle('unknown')">{{ t.unknown }}</button>
        <button type="button" class="l small" @click="mode = 'other'">{{ t.other }}</button>
      </div>
    </template>

    <template v-else-if="mode === 'other'">
      <h1>{{ t.other }}</h1>
      <button v-for="r in ['return', 'staff', 'not_customer']" :key="r" type="button" class="pick one" @click="settle('other', { reason: r })">{{ t.reasons[r] }}</button>
      <button v-if="!item.tracking" type="button" class="pick one" @click="typeNumber">{{ t.type }}</button>
      <button type="button" class="l" @click="mode = 'who'">{{ t.back }}</button>
    </template>

    <form v-else @submit.prevent="mode = 'who'">
      <h1>{{ t.number }}</h1>
      <label class="find on"><input ref="numberField" v-model="number" type="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" :aria-label="t.number"></label>
      <button type="submit" class="b">{{ number.trim() ? 'OK' : t.back }}</button>
    </form>
  </div>
</template>

<script setup>
import { searchCustomers } from '~/utils/customerSearch'

const props = defineProps({
  item: { type: Object, required: true }, // { name, tracking, scanId, candidates }
  t: { type: Object, required: true },
  sheet: { type: Boolean, default: false },
  index: { type: Array, default: null }, // the customers of this session, in memory; null: ask the API instead
  ask: { type: Function, required: true }, // (scanId, q) => Promise<customer[]>
})
const emit = defineEmits(['pick', 'unknown', 'other'])

const mode = ref('who') // who | other | number
const query = ref('')
const number = ref('')
const focused = ref(false)
const field = ref(null)
const numberField = ref(null)
const typing = computed(() => mode.value === 'who' && (focused.value || !!query.value.trim()))
const typed = () => (number.value.trim() ? { tracking: number.value.trim().toUpperCase().replace(/\s+/g, '') } : {})
const pick = (customer) => emit('pick', { customer: { id: customer.id, name: customer.name, city: customer.city }, ...typed() })
const settle = (what, more = {}) => emit(what, { ...more, ...typed() })
const typeNumber = async () => { mode.value = 'number'; await nextTick(); numberField.value?.focus() }

// on the phone, on every letter; from the API only when the list could not be read
const remote = ref([])
const looking = ref(false)
const found = computed(() => (props.index ? searchCustomers(props.index, query.value) : remote.value))
let timer = null, asked = 0
watch(query, (q) => {
  clearTimeout(timer)
  if (props.index || !q.trim()) { remote.value = []; return }
  looking.value = true
  timer = setTimeout(async () => {
    const n = ++asked
    const list = await props.ask(props.item.scanId, q.trim()).catch(() => [])
    if (n === asked) { remote.value = list; looking.value = false }
  }, 150)
})

// the iPhone's keyboard covers the bottom of the page instead of shrinking it: the sheet sits on top of it
const kb = ref(0)
const onView = () => { const v = window.visualViewport; kb.value = v && (focused.value || mode.value === 'number') ? Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)) : 0 }
watch([focused, mode], () => nextTick(onView))
onMounted(() => { window.visualViewport?.addEventListener('resize', onView); window.visualViewport?.addEventListener('scroll', onView) })
onBeforeUnmount(() => { clearTimeout(timer); window.visualViewport?.removeEventListener('resize', onView); window.visualViewport?.removeEventListener('scroll', onView) })
</script>
