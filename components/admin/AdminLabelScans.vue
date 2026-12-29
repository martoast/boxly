<template>
  <section :class="isEmployee ? '' : 'min-h-screen bg-gray-50'">
    <div :class="isEmployee ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6'">
      <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4 mb-6">
        <div class="sm:shrink-0">
          <h1 class="text-2xl sm:text-3xl font-extrabold text-gray-900 flex items-center gap-2 flex-wrap">
            {{ t.title }}
            <span v-if="isEmployee" class="text-sm font-semibold px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 border border-primary-100">{{ t.loc[myWarehouse] }}</span>
          </h1>
          <p class="text-sm text-gray-500 mt-1">{{ t.subtitle }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 sm:shrink-0">
          <!-- Admin: which warehouse these scans are in. Tijuana unless switched — an employee is always their own. -->
          <div v-if="!isEmployee" class="w-full sm:w-auto inline-flex rounded-xl bg-gray-100 p-1" role="radiogroup" :aria-label="t.scanAt">
            <button
              v-for="l in ['tijuana', 'san_diego']"
              :key="l"
              type="button"
              role="radio"
              :aria-checked="scanLocation === l"
              class="flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors"
              :class="scanLocation === l ? (l === 'tijuana' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-sky-600 text-white shadow-sm') : 'text-gray-500 hover:text-gray-700'"
              @click="scanLocation = l"
            >{{ t.scanIn }} {{ t.loc[l] }}</button>
          </div>
          <NuxtLink
            v-if="!isEmployee"
            to="/app/admin/wall"
            class="inline-flex items-center gap-2 px-3 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold rounded-xl transition-colors"
            :aria-label="t.map"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/></svg>
            <span class="hidden sm:inline">{{ t.map }}</span>
          </NuxtLink>
          <button
            type="button"
            class="inline-flex items-center gap-2 px-3 py-2.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold rounded-xl transition-colors"
            :aria-label="t.upload"
            @click="picker?.click()"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg>
            <span class="hidden sm:inline">{{ t.upload }}</span>
          </button>
          <button
            type="button"
            class="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-semibold rounded-xl shadow-lg shadow-primary-500/20 transition-colors"
            @click="openScanner"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.66-.9l.82-1.2A2 2 0 0110.07 4h3.86a2 2 0 011.66.9l.82 1.2a2 2 0 001.66.9H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
            <span>{{ t.scan }}</span>
          </button>
        </div>
        <input ref="picker" type="file" accept="image/*" multiple class="hidden" @change="onPick">
      </div>

      <!-- Upload progress: rows land in the table below as each photo finishes -->
      <div v-if="queue.length" class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5">
        <div class="flex items-center justify-between gap-3 text-sm">
          <p class="font-semibold text-gray-900">
            {{ busy ? t.processing : t.finished }} {{ doneCount }}/{{ queue.length }}
            <span v-if="failed.length" class="text-red-600 font-medium"> · {{ failed.length }} {{ t.failedCount }}</span>
          </p>
          <div class="flex items-center gap-3">
            <button v-if="!busy && failed.length" type="button" class="text-primary-600 font-medium hover:text-primary-700" @click="retryFailed">{{ t.retry }}</button>
            <button v-if="!busy" type="button" class="text-gray-400 hover:text-gray-600" @click="queue = []">{{ t.dismiss }}</button>
          </div>
        </div>
        <div class="mt-3 h-2 bg-gray-100 rounded-full overflow-hidden">
          <div class="h-full bg-primary-500 transition-all" :style="{ width: `${(100 * doneCount) / queue.length}%` }" />
        </div>
        <ul v-if="failed.length" class="mt-3 space-y-1 text-xs text-red-600">
          <li v-for="item in failed" :key="item.id" class="truncate">{{ item.name }} — {{ item.error }}</li>
        </ul>
        <!-- weak signal: these are still being sent (kept on the phone until the API has them) -->
        <ul v-if="retrying.length" class="mt-2 space-y-1 text-xs text-amber-600">
          <li v-for="item in retrying" :key="item.id" class="truncate">{{ item.name }} — {{ item.error }}</li>
        </ul>
      </div>

      <!-- Whose box is this? — scans the matcher was not sure about, fixed now while the box is in hand -->
      <div v-if="asks.length" class="bg-amber-50 rounded-2xl border border-amber-200 p-4 mb-5">
        <p class="text-sm font-semibold text-amber-900">{{ t.askTitle }} ({{ asks.length }})</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <button v-for="a in asks" :key="a.id" type="button" class="px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-sm text-gray-800 hover:border-amber-400 max-w-full truncate" @click="asking = a">{{ a.recipient_name || a.tracking_number || '—' }}</button>
        </div>
      </div>

      <!-- San Diego: did the last PO box pickup add up? -->
      <MailboxCheckCard v-if="showMailbox" ref="mailboxCard" :ns="apiNs" :lang="isEmployee ? 'en' : 'es'" />

      <!-- At a glance: today / this week / this month / this year — tap one to open it below -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <button
          v-for="q in quickStats"
          :key="q.kind"
          type="button"
          class="text-left bg-white rounded-2xl border shadow-sm p-4 transition-colors hover:border-primary-200"
          :class="period?.kind === q.kind && isCurrent ? 'border-primary-500 ring-1 ring-primary-500' : 'border-gray-100'"
          @click="setKind(q.kind)"
        >
          <p class="text-xs font-semibold text-gray-500 uppercase tracking-wide">{{ t.quick[q.kind] }}</p>
          <p class="text-3xl font-extrabold text-gray-900 tabular-nums mt-1 leading-none">{{ q.count ?? '—' }}</p>
        </button>
      </div>

      <!-- Period: today / week / month / year — the table and the count follow it -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="inline-flex rounded-xl bg-gray-100 p-1">
            <button
              v-for="k in periodKinds"
              :key="k"
              type="button"
              class="px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors"
              :class="periodKind === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'"
              @click="setKind(k)"
            >{{ t.period[k] }}</button>
          </div>
          <div v-if="period" class="flex items-center gap-1">
            <button type="button" class="p-2 rounded-lg text-gray-500 hover:bg-gray-100" :aria-label="t.prev" @click="step(-1)">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <span class="text-sm font-medium text-gray-700 min-w-[9rem] text-center">{{ periodLabel }}</span>
            <button type="button" class="p-2 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent" :disabled="isCurrent" :aria-label="t.next" @click="step(1)">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
            </button>
          </div>
        </div>

        <div v-if="period" class="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
          <div>
            <p class="text-4xl font-extrabold text-gray-900 tabular-nums leading-none">{{ stats ? stats.total : '—' }}</p>
            <p class="text-sm text-gray-500 mt-1">{{ t.packagesScanned }}</p>
            <p v-if="stats?.needs_check" class="text-xs text-amber-700 mt-1">{{ stats.needs_check }} {{ t.toCheck }}</p>
          </div>
          <!-- packages per day (week / month): tap a day to see just that day -->
          <div v-if="period.kind !== 'day'" class="flex-1 min-w-[14rem]">
            <p class="text-xs text-gray-500 h-4 mb-1 tabular-nums">{{ hoverDay ? `${formatDay(hoverDay.day, locale, hoverDay.month ? { month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' })} · ${hoverDay.count} ${t.packagesShort}` : '' }}</p>
            <div class="flex items-end gap-[2px] h-16 border-b border-gray-200" @mouseleave="hoverDay = null">
              <button
                v-for="d in dayBars"
                :key="d.day"
                type="button"
                class="flex-1 h-full flex items-end group"
                :aria-label="`${d.day}: ${d.count}`"
                :disabled="d.day > today"
                @mouseenter="hoverDay = d"
                @focus="hoverDay = d"
                @click="openDay(d.day)"
              >
                <span
                  class="w-full rounded-t-[4px] transition-colors"
                  :class="(d.month ? d.day.slice(0, 7) === today.slice(0, 7) : d.day === today) ? 'bg-primary-600' : 'bg-primary-400 group-hover:bg-primary-500'"
                  :style="{ height: d.count ? `${Math.max(6, (100 * d.count) / maxDay)}%` : '0' }"
                />
              </button>
            </div>
            <div class="flex gap-[2px] mt-1">
              <span v-for="(d, i) in dayBars" :key="d.day" class="flex-1 text-center text-[10px] text-gray-400 tabular-nums">{{ dayTick(d.day, i) }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5 flex flex-col sm:flex-row gap-3 sm:items-center">
        <input v-model="search" :placeholder="t.searchPlaceholder" class="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500">
        <div v-if="!isEmployee" class="inline-flex rounded-xl bg-gray-100 p-1 shrink-0">
          <button
            v-for="l in ['', 'san_diego', 'tijuana']"
            :key="l || 'all'"
            type="button"
            class="px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors"
            :class="locationFilter === l ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'"
            @click="locationFilter = l"
          >{{ l ? t.loc[l] : t.locAll }}</button>
        </div>
        <label class="inline-flex items-center gap-2 text-sm text-gray-600 shrink-0">
          <input v-model="onlyCheck" type="checkbox" class="rounded border-gray-300 text-primary-500 focus:ring-primary-500">
          {{ t.onlyCheck }}
        </label>
        <button
          v-if="dupIds.size"
          type="button"
          class="shrink-0 px-3 py-2 rounded-xl text-sm font-semibold bg-orange-50 text-orange-700 border border-orange-100 hover:bg-orange-100"
          @click="selectDuplicates"
        >{{ t.selectDups(dupIds.size) }}</button>
      </div>

      <div v-if="loading" class="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400">{{ t.loading }}</div>

      <div v-else-if="scans.length === 0" class="bg-white rounded-2xl border border-gray-100 p-12 text-center">
        <p class="text-gray-700 font-semibold">{{ t.emptyTitle }}</p>
        <p class="text-gray-400 text-sm mt-1">{{ t.emptyHint }}</p>
      </div>

      <div v-else class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div class="flex items-center bg-gray-50 border-b border-gray-100">
          <label class="pl-4 py-3 shrink-0 flex items-center" :title="t.selectAll">
            <input type="checkbox" class="w-4 h-4 rounded border-gray-300 text-primary-500 focus:ring-primary-500" :checked="allSelected" :indeterminate="selected.size > 0 && !allSelected" :aria-label="t.selectAll" @change="toggleAll">
          </label>
          <div class="hidden sm:grid flex-1 grid-cols-[3.5rem_1fr_1fr_7rem_8rem] gap-4 px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
            <span />
            <span>{{ t.colName }}</span>
            <span>{{ t.colTracking }}</span>
            <span>{{ t.colCarrier }}</span>
            <span>{{ t.colDate }}</span>
          </div>
          <span class="sm:hidden px-3 text-xs font-semibold text-gray-500">{{ t.selectAll }}</span>
        </div>
        <div v-for="s in scans" :key="s.id" class="border-b border-gray-100 last:border-0" :class="selected.has(s.id) ? 'bg-primary-50/60' : ''">
          <div class="flex items-center">
            <!-- tick several rows to delete them together (doubles: the same package scanned twice) -->
            <label class="pl-4 py-3 self-stretch shrink-0 flex items-center cursor-pointer">
              <input type="checkbox" class="w-4 h-4 rounded border-gray-300 text-primary-500 focus:ring-primary-500" :checked="selected.has(s.id)" :aria-label="s.recipient_name || s.tracking_number || ''" @change="toggleSelect(s.id)">
            </label>
            <button type="button" class="flex-1 min-w-0 text-left grid grid-cols-[3.5rem_1fr] sm:grid-cols-[3.5rem_1fr_1fr_7rem_8rem] gap-x-4 gap-y-1 px-4 py-3 items-center hover:bg-gray-50" @click="toggle(s)">
              <img :src="scanPhotoSrc(s.image_url)" alt="" loading="lazy" class="w-14 h-14 object-cover rounded-lg bg-gray-100 row-span-3 sm:row-span-1">
              <span class="min-w-0">
                <span class="font-medium text-gray-900 truncate block">{{ s.recipient_name || '—' }}</span>
                <span v-if="!isEmployee && s.location" class="inline-flex mt-0.5 mr-1 px-2 py-0.5 rounded-full text-xs font-semibold border" :class="s.location === 'tijuana' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-sky-50 text-sky-700 border-sky-100'">{{ t.locShort[s.location] }}</span>
                <span v-if="s.needs_check" class="inline-flex mt-0.5 mr-1 px-2 py-0.5 rounded-full text-xs font-semibold border bg-amber-50 text-amber-700 border-amber-100">{{ t.needsCheck }}</span>
                <span v-if="dupIds.has(s.id)" class="inline-flex mt-0.5 px-2 py-0.5 rounded-full text-xs font-semibold border bg-orange-50 text-orange-700 border-orange-100">{{ t.duplicate }}</span>
              </span>
              <span class="font-mono text-xs text-gray-600 break-all">{{ s.tracking_number || '—' }}</span>
              <span class="text-xs text-gray-500 uppercase">{{ s.carrier || '—' }}</span>
              <span class="text-xs text-gray-400 hidden sm:block">{{ formatDate(s.created_at) }}</span>
            </button>
          </div>

          <div v-if="openId === s.id" class="px-4 pb-4 grid gap-4 sm:grid-cols-[16rem_1fr]">
            <a :href="s.image_url" target="_blank" rel="noopener"><img :src="scanPhotoSrc(s.image_url)" alt="" class="w-full rounded-xl border border-gray-100"></a>
            <div class="space-y-3 text-sm">
              <div class="grid sm:grid-cols-2 gap-3">
                <label class="block">
                  <span class="text-xs text-gray-500">{{ t.colName }}</span>
                  <input v-model="edit.recipient_name" class="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500">
                </label>
                <label class="block">
                  <span class="text-xs text-gray-500">{{ t.colTracking }}</span>
                  <input v-model="edit.tracking_number" class="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-500">
                </label>
              </div>
              <label class="inline-flex items-center gap-2 text-gray-600">
                <input v-model="edit.needs_check" type="checkbox" class="rounded border-gray-300 text-primary-500 focus:ring-primary-500" @change="edit.checkTouched = true">
                {{ t.needsCheck }}
              </label>
              <!-- Admin: scanned in the wrong warehouse? Move this package, or its whole scanning session. -->
              <div v-if="!isEmployee && s.location" class="flex flex-wrap items-center gap-2 text-xs">
                <span class="text-gray-500">{{ t.warehouse }}: <strong class="text-gray-800">{{ t.loc[s.location] }}</strong></span>
                <button type="button" :disabled="moving" class="px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 font-semibold text-gray-700 disabled:opacity-50" @click="move(s, false)">{{ t.moveTo }} {{ t.loc[otherLoc(s)] }}</button>
                <button v-if="s.batch" type="button" :disabled="moving" class="px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 font-semibold text-gray-700 disabled:opacity-50" @click="move(s, true)">{{ t.moveBatchTo }} {{ t.loc[otherLoc(s)] }}</button>
              </div>
              <dl class="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1 text-xs">
                <template v-for="row in details(s)" :key="row[0]">
                  <dt class="text-gray-400">{{ row[0] }}</dt>
                  <dd class="text-gray-700 break-all">{{ row[1] }}</dd>
                </template>
              </dl>
              <div class="flex flex-wrap gap-2 pt-1">
                <button type="button" :disabled="saving" class="px-3 py-2 bg-primary-500 hover:bg-primary-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg" @click="save(s)">{{ t.save }}</button>
                <button type="button" class="px-3 py-2 bg-green-50 hover:bg-green-100 text-green-700 text-sm font-semibold rounded-lg border border-green-100" @click="copyMessage(s)">{{ t.copyMessage }}</button>
                <button type="button" class="px-3 py-2 text-red-600 hover:bg-red-50 text-sm font-semibold rounded-lg" @click="remove(s)">{{ t.delete }}</button>
              </div>
            </div>
          </div>
        </div>
        <div v-if="hasMore" class="p-4 text-center">
          <button type="button" class="text-primary-600 font-medium hover:text-primary-700 text-sm" @click="fetchScans(page + 1)">{{ t.loadMore }}</button>
        </div>
      </div>
    </div>
    <!-- bulk actions: shown while any row is ticked -->
    <div v-if="selected.size" class="fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pointer-events-none">
      <div class="pointer-events-auto max-w-xl mx-auto flex items-center gap-3 bg-gray-900 text-white rounded-2xl shadow-2xl px-4 py-3">
        <p class="text-sm font-semibold flex-1">{{ t.selectedCount(selected.size) }}</p>
        <button type="button" class="text-sm text-white/70 hover:text-white" @click="selected = new Set()">{{ t.cancel }}</button>
        <button type="button" :disabled="deleting" class="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-sm font-semibold" @click="removeSelected">{{ deleting ? t.deleting : t.deleteSelected }}</button>
      </div>
    </div>
    <LabelCameraScanner v-if="scannerOpen" :items="queue" :english="isEmployee" :place="isEmployee ? '' : t.loc[scanLocation]" :paused="!!asking" @capture="onCapture" @ask="(row) => (asking = row)" @close="scannerOpen = false" />
    <LabelOwnerCard v-if="asking" :key="asking.id" :scan="asking" :ns="apiNs" :english="isEmployee" @resolved="onOwnerResolved" @retake="onOwnerRetake" @close="asking = null" />
  </section>
</template>

<script setup>
import { prepareLabelPhoto, uploadCopy } from '~/utils/labelPhoto'
import { labelReader } from '~/utils/labelReaderClient'
import { createLimiter, withRetry, outboxPut, outboxDelete, outboxList, UPLOAD_PARALLEL, RETRY_DELAYS_MS } from '~/utils/labelUploadOutbox'
import LabelCameraScanner from '~/components/admin/LabelCameraScanner.vue'
import MailboxCheckCard from '~/components/admin/MailboxCheckCard.vue'
import LabelOwnerCard from '~/components/admin/LabelOwnerCard.vue'
import { trackingsFrom, trackingFrom, assignTracking } from '~/utils/labelTracking'
import { warehouseDay, periodOf, shiftPeriod, formatDay } from '~/utils/warehouseTime'

const { $customFetch } = useNuxtApp()
const route = useRoute()
const toast = useToast()

const isEmployee = computed(() => route.path.includes('/employee/'))
const apiNs = computed(() => (isEmployee.value ? '/employee' : '/admin'))

const t = computed(() => (isEmployee.value
  ? {
      title: 'Label scans',
      subtitle: 'Photos of arrived packages → name + tracking number',
      upload: 'Upload photos',
      scan: 'Scan with camera',
      processing: 'Reading labels…',
      finished: 'Done',
      failedCount: 'failed',
      retry: 'Retry failed',
      retrying: 'Weak signal, sending again',
      photoPending: 'Saved — the photo will send when the signal allows',
      dismiss: 'Hide',
      searchPlaceholder: 'Search by name or tracking number...',
      onlyCheck: 'Only to check',
      loading: 'Loading...',
      emptyTitle: 'No label scans yet',
      emptyHint: 'Upload the label photos of the packages that arrived.',
      needsCheck: 'Check',
      colName: 'Name',
      colTracking: 'Tracking',
      colCarrier: 'Carrier',
      colDate: 'Uploaded',
      save: 'Save',
      saved: 'Saved',
      copyMessage: 'Copy WhatsApp message',
      copied: 'Message copied',
      delete: 'Delete',
      confirmDelete: 'Delete this package?',
      loadMore: 'Load more',
      leaveWarning: 'Photos are still uploading. Leave anyway?',
      d: { other: 'Other tracking', barcodes: 'Barcodes', modelRead: 'Model read', confidence: 'Confidence', by: 'Uploaded by' },
      period: { day: 'Today', week: 'Week', month: 'Month', year: 'Year', all: 'All' },
      quick: { day: 'Today', week: 'This week', month: 'This month', year: 'This year' }, map: 'Customer map',
      loc: { san_diego: 'San Diego', tijuana: 'Tijuana' }, locShort: { san_diego: 'SD', tijuana: 'TJ' }, locAll: 'All',
      selectAll: 'Select all', duplicate: 'Duplicate', selectDups: (n) => `Select ${n} duplicate${n === 1 ? '' : 's'}`,
      selectedCount: (n) => `${n} selected`, cancel: 'Cancel', deleteSelected: 'Delete', deleting: 'Deleting…',
      confirmDeleteMany: (n) => `Delete ${n} package${n === 1 ? '' : 's'}?`, deletedMany: (n) => `${n} deleted`,
      prev: 'Previous', next: 'Next',
      packagesScanned: 'packages scanned', packagesShort: 'packages', toCheck: 'to check',
      askTitle: 'Whose box is this? Tap to fix it now',
    }
  : {
      title: 'Escaneo de etiquetas',
      subtitle: 'Fotos de los paquetes que llegaron → nombre + tracking number',
      upload: 'Subir fotos',
      scan: 'Escanear con cámara',
      processing: 'Leyendo etiquetas…',
      finished: 'Listo',
      failedCount: 'con error',
      retry: 'Reintentar fallidas',
      retrying: 'Señal débil, reenviando',
      photoPending: 'Guardada — la foto se enviará cuando haya señal',
      dismiss: 'Ocultar',
      searchPlaceholder: 'Buscar por nombre o tracking number...',
      onlyCheck: 'Solo por revisar',
      loading: 'Cargando...',
      emptyTitle: 'Aún no hay etiquetas',
      emptyHint: 'Sube las fotos de las etiquetas de los paquetes que llegaron.',
      needsCheck: 'Revisar',
      colName: 'Nombre',
      colTracking: 'Tracking number',
      colCarrier: 'Paquetería',
      colDate: 'Subida',
      save: 'Guardar',
      saved: 'Guardado',
      copyMessage: 'Copiar mensaje de WhatsApp',
      copied: 'Mensaje copiado',
      delete: 'Eliminar',
      confirmDelete: '¿Eliminar este paquete?',
      loadMore: 'Cargar más',
      leaveWarning: 'Todavía se están subiendo fotos. ¿Salir de todos modos?',
      d: { other: 'Otros tracking numbers', barcodes: 'Códigos leídos', modelRead: 'Lectura del modelo', confidence: 'Confianza', by: 'Subida por' },
      period: { day: 'Hoy', week: 'Semana', month: 'Mes', year: 'Año', all: 'Todo' },
      quick: { day: 'Hoy', week: 'Esta semana', month: 'Este mes', year: 'Este año' }, map: 'Mapa de clientes',
      loc: { san_diego: 'San Diego', tijuana: 'Tijuana' }, locShort: { san_diego: 'SD', tijuana: 'TJ' }, locAll: 'Todos',
      selectAll: 'Seleccionar todos', duplicate: 'Duplicado', selectDups: (n) => `Seleccionar ${n} duplicado${n === 1 ? '' : 's'}`,
      selectedCount: (n) => `${n} seleccionado${n === 1 ? '' : 's'}`, cancel: 'Cancelar', deleteSelected: 'Eliminar', deleting: 'Eliminando…',
      confirmDeleteMany: (n) => `¿Eliminar ${n} paquete${n === 1 ? '' : 's'}?`, deletedMany: (n) => `${n} eliminado${n === 1 ? '' : 's'}`,
      scanAt: 'Bodega donde escaneas', scanIn: 'Escanear en', warehouse: 'Bodega', moveTo: 'Mover a', moveBatchTo: 'Mover todo el lote a',
      moved: (n, place) => `${n} paquete${n === 1 ? '' : 's'} movido${n === 1 ? '' : 's'} a ${place}`,
      prev: 'Anterior', next: 'Siguiente',
      packagesScanned: 'paquetes escaneados', packagesShort: 'paquetes', toCheck: 'por revisar',
      askTitle: '¿De quién es? Toca para resolverlo ahora',
    }))

// ---- warehouse: San Diego or Tijuana (2026-10-09) -------------------------------------------
// An employee is scoped to their own warehouse by the API; the admin sees both or picks one.
const myWarehouse = computed(() => useState('user').value?.warehouse_location || 'san_diego')
const locationFilter = ref('')
const locationQuery = () => (!isEmployee.value && locationFilter.value ? { location: locationFilter.value } : {})
// Where the admin's NEW scans are saved. Tijuana by default (Alex, 2026-10-31: admins almost never scan in San
// Diego, and the old silent San Diego default mislabelled a whole Tijuana session). Not remembered between
// visits on purpose: a San Diego day must not leak into the next Tijuana one.
const scanLocation = ref('tijuana')
// The PO box check is San Diego's: its own people, or an admin looking at San Diego
const showMailbox = computed(() => (isEmployee.value ? myWarehouse.value === 'san_diego' : [locationFilter.value, scanLocation.value].includes('san_diego')))
const mailboxCard = ref(null)
const otherLoc = (s) => (s.location === 'tijuana' ? 'san_diego' : 'tijuana')

// ---- period: today / week / month (warehouse days, San Diego time) -----------------------
// The employee page is only this (Alex, 2026-10-08): what got scanned today, this week, this
// month, and how many. Admin keeps "All" as its default.
const locale = computed(() => (isEmployee.value ? 'en-US' : 'es-MX'))
const periodKinds = computed(() => (isEmployee.value ? ['day', 'week', 'month', 'year'] : ['all', 'day', 'week', 'month', 'year']))
const periodKind = ref(isEmployee.value ? 'day' : 'all')
const today = ref(warehouseDay())
const period = ref(periodKind.value === 'all' ? null : periodOf(periodKind.value, today.value))
const stats = ref(null)
const hoverDay = ref(null)

const isCurrent = computed(() => !!period.value && period.value.to >= today.value)
const periodLabel = computed(() => {
  const p = period.value
  if (!p) return ''
  const L = locale.value
  if (p.kind === 'day') return p.from === today.value ? t.value.period.day : formatDay(p.from, L, { weekday: 'short', day: 'numeric', month: 'short' })
  if (p.kind === 'week') return `${formatDay(p.from, L, { day: 'numeric', month: 'short' })} – ${formatDay(p.to, L, { day: 'numeric', month: 'short' })}`
  if (p.kind === 'year') return p.from.slice(0, 4)
  return formatDay(p.from, L, { month: 'long', year: 'numeric' })
})
const dayBars = computed(() => {
  const counts = Object.fromEntries((stats.value?.per_day || []).map((r) => [r.day, r.count]))
  const p = period.value
  if (p?.kind === 'year') { // one bar per month
    return Array.from({ length: 12 }, (_, m) => {
      const prefix = `${p.from.slice(0, 4)}-${String(m + 1).padStart(2, '0')}`
      const count = (stats.value?.per_day || []).filter((r) => r.day.startsWith(prefix)).reduce((a, r) => a + r.count, 0)
      return { day: `${prefix}-01`, count, month: true }
    })
  }
  return (p?.days || []).map((day) => ({ day, count: counts[day] || 0 }))
})
const maxDay = computed(() => Math.max(1, ...dayBars.value.map((d) => d.count)))
const dayTick = (day, i) => (period.value?.kind === 'year'
  ? formatDay(day, locale.value, { month: 'narrow' })
  : period.value?.kind === 'week'
  ? formatDay(day, locale.value, { weekday: 'narrow' })
  : (i % 7 === 0 || i === dayBars.value.length - 1 ? String(Number(day.slice(8))) : ''))

const fetchStats = async () => {
  const p = period.value
  if (!p) { stats.value = null; return }
  try {
    const res = await $customFetch(`${apiNs.value}/label-scans/stats`, { query: { since: p.since.toISOString(), until: p.until.toISOString(), ...locationQuery() } })
    if (period.value === p) stats.value = res.data
  } catch (e) {
    console.error(e)
  }
}
// Today / this week / this month / this year, from ONE request (the per-day counts summed per window)
const quick = ref(null)
const fetchQuick = async () => {
  const d = warehouseDay()
  const since = [periodOf('week', d).since, periodOf('year', d).since].sort((a, b) => a - b)[0]
  try {
    const res = await $customFetch(`${apiNs.value}/label-scans/stats`, { query: { since: since.toISOString(), until: periodOf('day', d).until.toISOString(), ...locationQuery() } })
    quick.value = { d, per_day: res.data?.per_day || [] }
  } catch (e) {
    console.error(e)
  }
}
const quickStats = computed(() => ['day', 'week', 'month', 'year'].map((kind) => {
  if (!quick.value) return { kind, count: null }
  const p = periodOf(kind, quick.value.d)
  return { kind, count: quick.value.per_day.filter((r) => r.day >= p.from && r.day <= p.to).reduce((a, r) => a + r.count, 0) }
}))

const setKind = (k) => {
  periodKind.value = k
  today.value = warehouseDay()
  period.value = k === 'all' ? null : periodOf(k, today.value)
}
const step = (n) => { if (period.value) period.value = shiftPeriod(period.value, n) }
const openDay = (day) => {
  const k = period.value?.kind === 'year' ? 'month' : 'day' // a month bar opens that month
  periodKind.value = k
  period.value = periodOf(k, day)
}

// ---- table ----------------------------------------------------------------------------
const scans = ref([])
const loading = ref(true)
const search = ref('')
const onlyCheck = ref(false)
const page = ref(1)
const hasMore = ref(false)
let searchTimer = null

const formatDate = (value) => (value ? new Date(value).toLocaleString(isEmployee.value ? 'en-US' : 'es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')

const fetchScans = async (p = 1) => {
  if (p === 1) loading.value = true
  try {
    const res = await $customFetch(`${apiNs.value}/label-scans`, {
      query: {
        search: search.value || undefined,
        needs_check: onlyCheck.value ? 1 : undefined,
        since: period.value?.since.toISOString(),
        until: period.value?.until.toISOString(),
        ...locationQuery(),
        per_page: 100,
        page: p,
      },
    })
    const rows = res.data?.data ?? []
    scans.value = p === 1 ? rows : [...scans.value, ...rows]
    page.value = p
    hasMore.value = (res.data?.current_page ?? 1) < (res.data?.last_page ?? 1)
  } catch (e) {
    console.error(e)
  } finally {
    loading.value = false
  }
}

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => fetchScans(1), 300)
})
watch(onlyCheck, () => fetchScans(1))
watch(locationFilter, () => { fetchScans(1); fetchStats(); fetchQuick() })
watch(period, () => { hoverDay.value = null; stats.value = null; fetchScans(1); fetchStats() })
onMounted(() => { fetchScans(1); fetchStats(); fetchQuick() })

let statsTimer = null
const refreshStatsSoon = () => { clearTimeout(statsTimer); statsTimer = setTimeout(() => { fetchStats(); fetchQuick(); mailboxCard.value?.refresh() }, 1500) }

// ---- expand / edit ----------------------------------------------------------------------
const openId = ref(null)
const edit = reactive({ recipient_name: '', tracking_number: '', needs_check: false, checkTouched: false })
const saving = ref(false)

const toggle = (s) => {
  openId.value = openId.value === s.id ? null : s.id
  Object.assign(edit, { recipient_name: s.recipient_name || '', tracking_number: s.tracking_number || '', needs_check: !!s.needs_check, checkTouched: false })
}

const details = (s) => [
  [t.value.d.other, (s.other_tracking || []).join(', ') || '—'],
  [t.value.d.barcodes, (s.barcodes || []).map((b) => b.replace(/\u001d/g, ' ')).join(' · ') || '—'],
  [t.value.d.modelRead, s.model_tracking_read || '—'],
  [t.value.d.confidence, s.confidence || '—'],
  [t.value.d.by, `${s.creator?.name || '—'} · ${formatDate(s.created_at)}`],
]

const replaceRow = (row) => {
  const i = scans.value.findIndex((x) => x.id === row.id)
  if (i >= 0) scans.value[i] = row
}

const save = async (s) => {
  saving.value = true
  try {
    const res = await $customFetch(`${apiNs.value}/label-scans/${s.id}`, {
      method: 'PUT',
      // Saving the form IS the person's check: "Revisar" clears unless they ticked it themselves in this edit.
      body: { recipient_name: edit.recipient_name || null, tracking_number: edit.tracking_number || null, needs_check: edit.checkTouched ? edit.needs_check : false },
    })
    replaceRow(res.data)
    toast.show({ message: t.value.saved, type: 'success' })
  } catch (e) {
    toast.show({ message: e?.data?.message || String(e), type: 'error' })
  } finally {
    saving.value = false
  }
}

// ---- multi-select: tick doubles and delete them together ------------------------------------
const selected = ref(new Set())
const allSelected = computed(() => scans.value.length > 0 && scans.value.every((s) => selected.value.has(s.id)))
const toggleSelect = (id) => {
  const next = new Set(selected.value)
  next.has(id) ? next.delete(id) : next.add(id)
  selected.value = next
}
const toggleAll = () => { selected.value = allSelected.value ? new Set() : new Set(scans.value.map((s) => s.id)) }
// A double = the same tracking number scanned again AT THE SAME WAREHOUSE (the San Diego and the Tijuana scan
// of one package are both real). The first scan of each is kept; every later copy is a duplicate.
const dupIds = computed(() => {
  const first = new Map()
  const dups = new Set()
  for (const s of [...scans.value].sort((a, b) => a.id - b.id)) {
    if (!s.tracking_number) continue
    const key = `${s.location || ''}|${s.tracking_number}`
    first.has(key) ? dups.add(s.id) : first.set(key, s.id)
  }
  return dups
})
const selectDuplicates = () => { selected.value = new Set(dupIds.value) }
// The list changes (filters, period, search): a ticked row that is no longer shown can't be deleted by surprise.
watch(scans, (rows) => {
  const shown = new Set(rows.map((s) => s.id))
  if ([...selected.value].some((id) => !shown.has(id))) selected.value = new Set([...selected.value].filter((id) => shown.has(id)))
})

const deleting = ref(false)
const removeSelected = async () => {
  const ids = [...selected.value]
  if (!ids.length || !confirm(t.value.confirmDeleteMany(ids.length))) return
  deleting.value = true
  const gone = new Set()
  const errors = []
  const queueIds = [...ids]
  const worker = async () => {
    for (let id = queueIds.shift(); id; id = queueIds.shift()) {
      try {
        await $customFetch(`${apiNs.value}/label-scans/${id}`, { method: 'DELETE' })
        gone.add(id)
      } catch (e) {
        errors.push(e?.data?.message || String(e))
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, ids.length) }, worker))
  scans.value = scans.value.filter((s) => !gone.has(s.id))
  selected.value = new Set(ids.filter((id) => !gone.has(id))) // failures stay ticked for a retry
  if (gone.has(openId.value)) openId.value = null
  deleting.value = false
  refreshStatsSoon()
  toast.show(errors.length
    ? { message: `${t.value.deletedMany(gone.size)} · ${errors[0]}`, type: 'error' }
    : { message: t.value.deletedMany(gone.size), type: 'success' })
}

const moving = ref(false)
const move = async (s, wholeBatch) => {
  const to = otherLoc(s)
  moving.value = true
  try {
    const res = await $customFetch(`${apiNs.value}/label-scans/${s.id}`, { method: 'PUT', body: { location: to, whole_batch: wholeBatch } })
    toast.show({ message: t.value.moved(res.moved ?? 0, t.value.loc[to]), type: 'success' })
    openId.value = null
    fetchScans(1)
    refreshStatsSoon()
  } catch (e) {
    toast.show({ message: e?.data?.message || String(e), type: 'error' })
  } finally {
    moving.value = false
  }
}

const remove = async (s) => {
  if (!confirm(t.value.confirmDelete)) return
  try {
    await $customFetch(`${apiNs.value}/label-scans/${s.id}`, { method: 'DELETE' })
    scans.value = scans.value.filter((x) => x.id !== s.id)
    openId.value = null
  } catch (e) {
    toast.show({ message: e?.data?.message || String(e), type: 'error' })
  }
}

const copyMessage = async (s) => {
  const name = String(s.recipient_name || '').replace(/^BOXLY\s+/i, '').trim()
  const tracking = s.tracking_number ? `${s.tracking_number}${s.carrier ? ` (${String(s.carrier).toUpperCase()})` : ''}` : '—'
  const text = `¡Hola ${name}! 📦 Llegó un paquete tuyo a nuestra bodega en ${t.value.loc[s.location] || 'San Diego'}.\nNúmero de guía: ${tracking}`
  try {
    await navigator.clipboard.writeText(text)
    toast.show({ message: t.value.copied, type: 'success' })
  } catch {
    prompt('', text)
  }
}

// ---- upload: every picked photo is read and saved on its own; rows appear as they finish ----
const picker = ref(null)
const queue = ref([])
const PARALLEL = 6
let nextId = 0
let batch = ''
// Each photo keeps the warehouse picked when it was taken, so switching mid-upload never relabels it.
const queueLocation = () => (isEmployee.value ? null : scanLocation.value)

const busy = computed(() => queue.value.some((i) => i.status === 'waiting' || i.status === 'working' || i.status === 'uploading'))
const doneCount = computed(() => queue.value.filter((i) => ['done', 'retake', 'duplicate'].includes(i.status)).length)
const failed = computed(() => queue.value.filter((i) => i.status === 'failed'))
const retrying = computed(() => queue.value.filter((i) => i.status === 'uploading' && i.error))

// ---- THE LABEL IS READ ON THE PHONE (Alex 2026-12-08: no OpenAI) ----
// The barcodes give the exact tracking (labelTracking); the phone's own reader (utils/labelReaderClient: the model fine-tuned on
// our labels, 87/156 customers and 0 wrong on the 185 gold labels) reads the name lines of every rotation it looked at, and the
// API matches them to a customer (sure → assigned; likely / two possible / nobody → the "¿De quién es?" card). A reader failure
// never blocks a scan: it is saved with what the barcodes give and the card asks.
const readerGet = (path) => $customFetch(path, { responseType: 'arrayBuffer' })
// the phone, as numbers (label_scans.timing only takes numbers): cores, whether the page is cross-origin isolated (the reader
// can use several threads only then), and iPhone (1) / Android (2) / other (0)
const deviceInfo = () => {
  const ua = navigator.userAgent || ''
  return { cores: navigator.hardwareConcurrency || 0, isolated: globalThis.crossOriginIsolated ? 1 : 0, os: /iPhone|iPad|iPod/.test(ua) ? 1 : /Android/.test(ua) ? 2 : 0 }
}
const readOne = createLimiter(1) // one onnxruntime session: one read at a time (photos are prepared 6 at once)
const warmReader = () => labelReader(apiNs.value, readerGet).then((r) => r.ready()).catch(() => {})
const readLocally = async (barcodes, image, turn = null, stats = {}) => {
  const codes = trackingsFrom(barcodes)
  const [{ pick, others }] = assignTracking([null], codes) // UPS first on a SurePost label, else the first tracking
  const name2d = codes.map((c) => c.name).filter(Boolean)
  let passes = null
  let printed = null // the number read off the print, only when no barcode gave one
  try {
    const reader = await labelReader(apiNs.value, readerGet)
    const r = await readOne(async () => {
      const bmp = await createImageBitmap(image)
      // An UPRIGHT barcode (turn 0) whose first read already found a name candidate stops there: the other 3 rotations of an
      // upright label read sideways text (2026-12-18: 5 of 18 live reads ran all 4, ~2.5 s instead of ~0.8). Any other turn is only
      // recorded (timing.turn): reading it first changes which pass names the label.
      try { return await reader.readLabel(bmp, { tracking: pick?.tracking ?? null, carrier: pick?.carrier ?? null, name2d, raw: barcodes }, { firstTurn: turn === 0 ? 0 : null }) } finally { bmp.close() }
    })
    // where the phone's read time goes (label_scans.timing): model parts, how many rotations it took
    if (!('error' in r)) Object.assign(stats, { det_ms: r.ms?.det, cls_ms: r.ms?.cls, rec_ms: r.ms?.rec, passes: r.passes_run, first_priority: r.first_priority, turn: turn ?? -1 })
    if ('error' in r) console.error('[label-reader]', r.error, r.detail || '')
    else {
      passes = r.passes.slice(0, 4).map((p) => ({ rotation: p.rotation, name: p.name ? p.name.slice(0, 255) : null, name_lines: p.name_lines.slice(0, 40).map((l) => ({ text: l.text.slice(0, 255), score: l.score, source: l.source })) }))
      // No barcode tracking: an OCR'd number that IS a decoded barcode (1 edit) is that exact barcode; else a printed number that
      // passes its carrier's check. USPS / FedEx check digits caught every one-digit misread on the gold numbers (0/688, 1/270);
      // UPS's lets ~1 in 5 through (3↔8 at even positions) and OnTrac / LaserShip have none — those are saved FLAGGED for a person.
      // A carrier with no pattern yet (SpeedX, 2026-12-10: both codes decoded, the number was thrown away and the camera asked for
      // a retake forever): the barcode the print matches is still the exact number — saved, flagged so a person checks it.
      const raw = !pick && r.printed_matches_barcode ? r.printed_matches_barcode.replace(/[\x00-\x1f\s]+/g, '') : null
      const exact = raw ? trackingFrom(raw) : null
      if (exact) printed = { tracking: exact.tracking, carrier: exact.carrier, trusted: true }
      else if (raw) printed = { tracking: raw, carrier: null, trusted: false }
      else if (!pick && r.printed_tracking) printed = { tracking: r.printed_tracking, carrier: r.printed_carrier, trusted: r.printed_why === 'check_digit' && ['usps', 'fedex'].includes(r.printed_carrier) }
    }
  } catch (e) {
    console.error('[label-reader]', e)
  }
  const track = pick || printed
  return [{
    tracking_number: track?.tracking ?? null,
    carrier: track?.carrier ?? null,
    other_tracking: others.map((c) => `${c.carrier}:${c.tracking}`),
    recipient_name: passes?.find((p) => p.name)?.name || name2d[0] || null,
    barcodes,
    ...(passes?.length ? { passes } : {}),
    needs_check: !pick && !printed?.trusted, // no barcode number and no trusted printed one: a person checks it
  }]
}

const processOne = async (item) => {
  // read once, saved on the phone, only the upload left (a retry, or a label the outbox kept from before a reload)
  if (item.packed) { startUpload(item, []); return }
  item.status = 'working'
  let claimed = []
  try {
    const timing = { ...(item.timing || {}) } // how long this label took on the phone (sent with it; see label_scans.timing)
    let t0 = performance.now()
    const { barcodes, image, turn = null } = item.prepared || await prepareLabelPhoto(item.file)
    if (!item.prepared) timing.prepare_ms = Math.round(performance.now() - t0)
    t0 = performance.now()
    const packages = await readLocally(barcodes, image, turn, timing)
    timing.read_ms = Math.round(performance.now() - t0)
    timing.photo_orig_bytes = image?.size || 0
    Object.assign(timing, deviceInfo())
    // A camera shot without a tracking number is NOT saved: the camera fired before the barcode was readable (Alex's first live
    // scans 2026-12-08: "VIRGINIA AE", "SHARK", a lone "Fernando" were saved as packages). The scanner asks for another photo while
    // the box is still in hand. An upload has no second chance, so it is saved anyway (flagged).
    if (item.fromCamera && !packages[0].tracking_number) {
      item.issue = 'other'
      item.status = 'retake'
      item.prepared = null
      if (item.outboxKey) outboxDelete(item.outboxKey) // retaken: this shot is not kept
      return
    }
    // The same package shot twice: every tracking number on it is already saved, or claimed by a shot read just
    // before it (photos are read 6 at once, so two shots of one box used to both pass and both get saved). Per
    // warehouse: the San Diego and the Tijuana scan of one box are both real.
    const loc = item.location || myWarehouse.value
    const keys = packages.map((p) => p.tracking_number).filter(Boolean).map((tr) => `${loc}|${tr}`)
    if (keys.length === packages.length && keys.every((k) => knownTracking.value.has(k) || claimedTracking.has(k))) {
      item.result = { name: packages[0]?.recipient_name || '—', tracking: packages[0].tracking_number, needs_check: false }
      item.status = 'duplicate'
      item.prepared = null
      if (item.outboxKey) outboxDelete(item.outboxKey)
      return
    }
    claimed = keys
    keys.forEach((k) => claimedTracking.add(k)) // claimed before the upload awaits, so a shot read meanwhile sees it
    item.packed = { image, packages, batch, location: item.location || null, timing }
    item.file = null
    item.prepared = null
    startUpload(item, claimed)
    claimed = [] // the upload releases them when it is done
  } catch (e) {
    item.status = 'failed'
    item.error = e?.data?.message || e?.message || String(e)
  } finally {
    claimed.forEach((k) => claimedTracking.delete(k))
  }
}

// THE UPLOAD, ON ITS OWN (utils/labelUploadOutbox.ts): kept on the phone (outbox) until the API has it, at most UPLOAD_PARALLEL at
// once, sent again when the network drops it — while the next photos are already being read. A failure after every retry stays in
// the outbox: "Reintentar fallidas", the connection coming back, or opening the page again sends it.
const uploadLimit = createLimiter(UPLOAD_PARALLEL)
// what the outbox keeps: PLAIN copies (IndexedDB cannot store Vue's reactive proxies — every put failed silently until 2026-12-02)
const outboxEntry = (key, image, batchId, location, { packages = null, barcodes = null, rows = null, timing = null } = {}) => ({
  key, image: toRaw(image), batch: batchId, location: location || null, ns: apiNs.value, at: Date.now(),
  packages: packages ? JSON.parse(JSON.stringify(packages)) : null, barcodes: barcodes ? JSON.parse(JSON.stringify(barcodes)) : null,
  rows: rows ? [...rows] : null, timing: timing ? { ...timing } : null,
})
// WEAK SIGNAL FIRST (San Diego / Tijuana, 2026-12-13): the READING goes up first — tracking, name, ~3 KB — so the box is saved,
// matched and ✓ in about a second; the PHOTO (a 1200 px copy, ~66 KB instead of ~240 KB) follows in the background, one at a
// time, and never holds the next label. Both are kept in the outbox until the API has them; a reload resumes with what is left.
const photoLimit = createLimiter(1)
const startUpload = (item, claimed) => {
  item.status = 'uploading'
  item.error = ''
  const p = item.packed
  if (!item.outboxKey) item.outboxKey = `${p.batch}|${item.id}|${Date.now()}`
  const keep = () => outboxPut(outboxEntry(item.outboxKey, p.image, p.batch, p.location, { packages: p.packages, rows: p.rows, timing: p.timing }))
  const onRetry = (n) => { item.error = `${t.value.retrying} (${n}/${RETRY_DELAYS_MS.length})` }
  ;(async () => {
    try {
      await keep()
      if (!p.rows) {
        const t0 = performance.now()
        const res = await uploadLimit(() => withRetry(() => $customFetch(`${apiNs.value}/label-scans`, {
          method: 'POST',
          body: { batch: p.batch, packages: p.packages, ...(p.location ? { location: p.location } : {}), timing: p.timing || {} },
        }), { onRetry }))
        p.timing = { ...(p.timing || {}), data_ms: Math.round(performance.now() - t0) }
        const rows = res.data || []
        // the API returns a box this warehouse already has as its existing row (duplicate: true) instead of saving it again
        const added = rows.filter((r) => !r.duplicate)
        if (added.length && (!period.value || period.value.to >= today.value)) scans.value = [...added.slice().reverse(), ...scans.value]
        if (added.length) refreshStatsSoon()
        item.result = { name: rows[0]?.recipient_name || '—', tracking: rows[0]?.tracking_number || '', needs_check: added.some((r) => r.needs_check) }
        item.ask = added.filter(needsOwner)
        item.status = added.length ? 'done' : 'duplicate'
        item.error = ''
        claimed.forEach((k) => claimedTracking.delete(k))
        claimed = []
        p.rows = added.map((r) => r.id)
        if (!p.rows.length) { await outboxDelete(item.outboxKey); item.packed = null; return }
        await keep() // saved: from here only the photo is left, even after a reload
      }
      item.status = item.status === 'uploading' ? 'done' : item.status
      // the photo, in the background — the label is already saved
      const small = await uploadCopy(p.image)
      const t1 = performance.now()
      const res = await photoLimit(() => withRetry(() => {
        const form = new FormData()
        form.append('image', small, 'label.jpg')
        p.rows.forEach((id) => form.append('ids[]', id))
        form.append('timing[photo_bytes]', String(small.size))
        if (p.timing?.data_ms != null) form.append('timing[data_ms]', String(p.timing.data_ms))
        return $customFetch(`${apiNs.value}/label-scans/photo`, { method: 'POST', body: form })
      }, { onRetry }))
      const photoMs = Math.round(performance.now() - t1)
      const urls = new Map((res.data || []).map((r) => [r.id, r.image_url]))
      scans.value = scans.value.map((s) => (urls.has(s.id) ? { ...s, image_url: urls.get(s.id) } : s))
      if (photoMs) console.debug('[label-scan] photo', small.size, 'B in', photoMs, 'ms')
      await outboxDelete(item.outboxKey)
      item.error = ''
      item.packed = null
    } catch (e) {
      // the reading saved but the photo did not: still a saved box (✓ stays); the photo waits in the outbox
      if (p.rows?.length) { item.error = t.value.photoPending; return }
      item.status = 'failed'
      item.error = e?.data?.message || e?.message || String(e)
    } finally {
      claimed.forEach((k) => claimedTracking.delete(k))
    }
  })()
}

let workers = 0
const run = () => { // picking more photos mid-upload only adds to the queue; never more than PARALLEL at once
  const worker = async () => {
    workers++
    try {
      for (;;) {
        const item = queue.value.find((i) => i.status === 'waiting')
        if (!item) return
        await processOne(item)
      }
    } finally {
      workers--
    }
  }
  while (workers < PARALLEL && queue.value.some((i) => i.status === 'waiting')) worker()
}

const onPick = (event) => {
  const files = [...(event.target.files || [])]
  event.target.value = ''
  if (!files.length) return
  warmReader()
  if (!busy.value) {
    queue.value = queue.value.filter((i) => i.status === 'failed')
    batch = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  }
  queue.value.push(...files.map((file) => reactive({ id: nextId++, name: file.name, file, prepared: null, location: queueLocation(), status: 'waiting', error: '', result: null })))
  run()
}

// ---- whose box is this? (Alex 2026-12-08): a scan with no sure customer, or no tracking number, is asked about right away ----
// The card (LabelOwnerCard) offers the customers the label could name; a tap is a person's choice (never an auto-pick).
const needsOwner = (r) => !['matched', 'manual', 'staff'].includes(r.match_status) || !r.tracking_number
const asks = computed(() => queue.value.flatMap((i) => i.ask || []))
const asking = ref(null)
const forgetAsk = (id) => { for (const i of queue.value) if (i.ask?.some((r) => r.id === id)) i.ask = i.ask.filter((r) => r.id !== id) }
const onOwnerResolved = (row) => {
  scans.value = scans.value.map((s) => (s.id === row.id ? { ...s, ...row } : s))
  forgetAsk(row.id)
  asking.value = null
}
const onOwnerRetake = async (row) => { // this photo goes; the scanner is open for the new one
  try {
    await $customFetch(`${apiNs.value}/label-scans/${row.id}`, { method: 'DELETE' })
  } catch (e) {
    toast.error(e?.data?.message || e?.message || String(e))
    return
  }
  scans.value = scans.value.filter((s) => s.id !== row.id)
  forgetAsk(row.id)
  asking.value = null
  if (!scannerOpen.value) openScanner()
}

// ---- live camera: each capture joins the same queue and is sent right away ----
const scannerOpen = ref(false)
const knownTracking = computed(() => new Set(scans.value.filter((s) => s.tracking_number).map((s) => `${s.location || myWarehouse.value}|${s.tracking_number}`)))
const claimedTracking = new Set() // warehouse|tracking of photos read and still uploading

const openScanner = () => { // one batch per scanning session; finished rows from before are cleared off the list
  if (!busy.value) {
    queue.value = queue.value.filter((i) => i.status === 'failed')
    batch = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  }
  scannerOpen.value = true
  warmReader() // models + engine load while the camera starts (cached on the phone after the first time)
}

const onCapture = ({ barcodes, image, label, captureMs, turn = null }) => {
  const id = nextId++
  const outboxKey = `${batch}|${id}|${Date.now()}`
  outboxPut(outboxEntry(outboxKey, image, batch, queueLocation(), { barcodes })) // a camera shot exists nowhere else
  queue.value.push(reactive({ id, outboxKey, name: label || '…', file: null, prepared: { barcodes, image, turn }, location: queueLocation(), fromCamera: true, issue: '', status: 'waiting', error: '', result: null, timing: { capture_ms: captureMs || 0 } }))
  run()
}

const retryFailed = () => {
  for (const item of failed.value) { item.status = 'waiting'; item.error = '' }
  run()
}
// labels read before a reload / a closed tab that never reached the API: sent now (this account's own API namespace only)
const restoreOutbox = async () => {
  const known = new Set(queue.value.map((i) => i.outboxKey).filter(Boolean))
  const left = (await outboxList()).filter((e) => e.ns === apiNs.value && !known.has(e.key))
  if (!left.length) return
  queue.value.push(...left.map((e) => reactive({ id: nextId++, name: e.packages?.[0]?.tracking_number || '…', file: null, outboxKey: e.key,
    prepared: e.packages ? null : { barcodes: e.barcodes || [], image: e.image },
    packed: e.packages ? { image: e.image, packages: e.packages, batch: e.batch, location: e.location, rows: e.rows || null, timing: e.timing || null } : null, location: e.location, status: 'waiting', error: '', result: null })))
  run()
}
const onOnline = () => { if (failed.value.length) retryFailed() }

const beforeUnload = (e) => {
  if (!busy.value) return
  e.preventDefault()
  e.returnValue = ''
}
onMounted(() => { window.addEventListener('beforeunload', beforeUnload); window.addEventListener('online', onOnline); restoreOutbox() })
onBeforeUnmount(() => { window.removeEventListener('beforeunload', beforeUnload); window.removeEventListener('online', onOnline) })
onBeforeRouteLeave(() => (busy.value ? confirm(t.value.leaveWarning) : true))
</script>
