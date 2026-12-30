<template>
  <section :class="isEmployee ? '' : 'min-h-full bg-gray-50'">
    <div :class="isEmployee ? '' : 'max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6'">
      <div class="mb-4 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-xl min-[380px]:text-[22px] leading-tight sm:text-3xl font-extrabold text-gray-900">{{ t.title }}</h1>
          <p class="mt-1 hidden text-sm text-gray-500 sm:block">{{ t.subtitle }}</p>
        </div>
        <button v-if="searchTucked" type="button" class="ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white text-gray-700 sm:hidden" :aria-label="t.search" @click="openSearch"><MagnifyingGlassIcon class="h-5 w-5" /></button>
      </div>

      <MailboxVisitLive v-if="showVisits && view === 'now' && !route.query.c" :lang="lang" :settle="() => load(true)" @open="(v) => (openVisits = v)" />

      <div class="mb-4 gap-4 sm:flex sm:items-center sm:justify-between">
        <nav class="flex rounded-xl bg-gray-200/70 p-1" :aria-label="t.title">
          <NuxtLink
            v-for="v in views"
            :key="v.key"
            :to="{ query: v.query }"
            class="inline-flex h-11 flex-auto items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold sm:px-5"
            :class="view === v.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'"
            :aria-current="view === v.key ? 'page' : undefined"
          >{{ v.label }}<span v-if="v.count" class="rounded-full bg-red-600 px-1.5 text-xs font-bold tabular-nums leading-5 text-white">{{ v.count }}</span><span v-else-if="v.dot" class="h-2.5 w-2.5 rounded-full bg-red-600"><span class="sr-only">{{ t.chargeOpen }}</span></span></NuxtLink>
        </nav>

        <!-- search by the digits people read on a label. On a phone it waits behind the magnifier, so what is missing comes first -->
        <div v-if="canSearch" ref="searchEl" class="relative scroll-mt-20 max-sm:mt-3 sm:w-80" :class="searchTucked && 'max-sm:hidden'">
          <MagnifyingGlassIcon class="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <input ref="searchInput" v-model="query" type="text" inputmode="search" autocomplete="off" autocapitalize="characters" spellcheck="false" :placeholder="t.search" :aria-label="t.search" class="h-12 w-full rounded-2xl border border-gray-200 bg-white pl-11 pr-12 text-base focus:outline-none focus:ring-2 focus:ring-primary-500">
          <button v-if="query || searchOpen" type="button" class="absolute right-0.5 top-0.5 grid h-11 w-11 place-items-center text-gray-500" :class="!query && 'sm:hidden'" :aria-label="t.clear" @click="closeSearch"><XMarkIcon class="h-5 w-5" /></button>
        </div>
      </div>

      <p v-if="stale" role="status" class="mb-3 flex items-center justify-between gap-3 rounded-xl bg-gray-100 pl-3 text-sm text-gray-700">{{ t.offline(timeText(loadedAt, lang)) }}<button type="button" class="h-11 px-3 font-semibold text-primary-600" @click="load()">{{ t.retry }}</button></p>

      <!-- first load / nothing could be loaded -->
      <div v-if="loading || (going == null && !searching)" class="space-y-4" role="status">
        <span class="sr-only">{{ t.loading }}</span>
        <div class="h-52 animate-pulse rounded-2xl bg-gray-200/70 motion-reduce:animate-none" />
        <div class="h-72 animate-pulse rounded-2xl bg-gray-200/50 motion-reduce:animate-none" />
      </div>
      <div v-else-if="failed" class="rounded-2xl border border-gray-200 bg-white p-8 text-center" role="alert">
        <p class="font-semibold text-gray-900">{{ t.failed }}</p>
        <p class="mt-1 text-sm text-gray-500">{{ failed }}</p>
        <button type="button" class="mt-4 h-11 rounded-xl bg-gray-900 px-5 text-sm font-semibold text-white" @click="load()">{{ t.retry }}</button>
      </div>

      <!-- somebody is at the PO box: the card above tells it all, and nothing of it is "por recoger" -->
      <template v-else-if="!going || searching">
        <div v-if="searching" class="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <p class="px-4 pt-3 text-sm font-semibold text-gray-900" role="status">{{ t.found(hits.length) }}</p>
          <MailboxRows v-if="hits.length" class="mt-2" :rows="hits" :chapter-of="chapterOf" :lang="lang" :wide="wide" @open="openRow" @copy="copy" />
          <div class="p-3">
            <button v-if="unsearched.length" type="button" :disabled="digging" class="h-11 w-full rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50" @click="searchOlder">{{ digging ? t.digging : t.dig(unsearched.length) }}</button>
            <p v-else class="px-1 text-sm text-gray-500">{{ t.searchedAll(details.size) }}</p>
          </div>
        </div>

        <!-- ONE PICKUP: does it add up? -->
        <div v-else-if="view === 'now' && chapter" class="flex flex-col gap-3">
          <NuxtLink v-if="route.query.c" :to="{ query: chapter.state === 'open' ? {} : { v: 'history' } }" class="-my-2 inline-flex h-11 items-center gap-1 self-start text-sm font-semibold text-primary-600"><ChevronLeftIcon class="h-4 w-4" />{{ chapter.state === 'open' ? t.now : t.history }}</NuxtLink>

          <section class="overflow-hidden rounded-2xl border bg-white shadow-sm" :class="LOOK[result.tone].border" :aria-label="t.resultOf">
            <div class="p-4 sm:p-5 lg:flex lg:items-center lg:justify-between lg:gap-8" :class="LOOK[result.tone].bg">
              <div class="flex min-w-0 items-start gap-3">
                <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full text-white" :class="LOOK[result.tone].dot"><component :is="LOOK[result.tone].icon" class="h-7 w-7" aria-hidden="true" /></span>
                <div class="min-w-0">
                  <p class="truncate text-[13px] font-medium text-gray-600">{{ heading }}</p>
                  <h2 class="text-2xl font-extrabold leading-tight sm:text-3xl" :class="LOOK[result.tone].text" aria-live="polite">{{ result.title }}</h2>
                  <p v-for="f in facts" :key="f" class="mt-1 text-sm font-medium text-gray-800">{{ f }}</p>
                </div>
              </div>

              <dl v-if="chapter.state !== 'open'" class="mt-4 grid grid-cols-3 gap-2 lg:mt-0 lg:w-[27rem] lg:shrink-0">
                <div v-for="n in numbers" :key="n.key" class="flex flex-col rounded-xl bg-white px-2 py-3 text-center ring-1 ring-black/5">
                  <dt class="text-xs font-semibold text-gray-600">{{ n.label }}</dt>
                  <dd class="mt-1 text-[32px] font-extrabold leading-none tabular-nums text-gray-900">{{ n.value ?? '—' }}</dd>
                  <dd v-if="n.add && !needsCharge(chapter) && receiptState(chapter) !== 'waiting'" class="mt-auto"><button type="button" class="-mb-2 h-11 w-full text-[13px] font-semibold text-primary-600" @click="addCharge">{{ t.add }}</button></dd>
                  <dd v-else class="mt-1.5 text-xs font-semibold tabular-nums" :class="n.diff && !['green', 'gray'].includes(result.tone) ? (n.bad ? 'text-red-700' : 'text-amber-800') : 'text-gray-500'">{{ n.note }}</dd>
                </div>
              </dl>
            </div>
            <p v-if="numbers.some((n) => n.diff)" class="px-4 pb-3 text-center text-xs text-gray-600 sm:px-5 lg:text-right" :class="LOOK[result.tone].bg">{{ t.against }}</p>
            <div v-if="needsCharge(chapter)" class="px-4 pb-4 sm:px-5" :class="LOOK[result.tone].bg">
              <button type="button" class="h-12 w-full rounded-xl bg-primary-500 px-6 text-sm font-bold text-white hover:bg-primary-600 sm:w-auto" @click="addCharge">{{ t.addCharge }}</button>
            </div>

            <div v-if="blankMode" class="flex items-center justify-between gap-3 border-t border-gray-100 py-2 pl-4 pr-2 text-sm text-gray-600">
              <p class="py-1">{{ chapter.state === 'closed' ? t.countsMode : t.countsOpen }}</p>
              <button v-if="!isEmployee" type="button" class="h-11 shrink-0 px-2 font-semibold text-primary-600" @click="importing = true">{{ t.import }}</button>
            </div>
            <!-- charged and not scanned, and no missing package explains it: a person can say why -->
            <div v-if="gapToExplain(chapter)" class="flex min-h-[48px] items-center justify-between gap-3 border-t border-gray-100 py-0.5 pl-4 pr-2 text-sm">
              <p class="py-1 font-medium text-gray-900">{{ t.gapOf(gapToExplain(chapter)) }}</p>
              <button type="button" class="h-11 shrink-0 px-2 font-semibold text-primary-600" @click="openGap">{{ t.explain }}</button>
            </div>
            <!-- the visit itself: what he was given, what the PO box answered, how it ended -->
            <div v-for="v in pastVisits" :key="`visit${v.id}`" class="border-t border-gray-100 px-4 py-4 sm:px-5"><MailboxVisitSteps class="max-w-xl" :visit="v" :lang="lang" /></div>
            <ul v-if="chapter.pickups.length" class="divide-y divide-gray-100 border-t border-gray-100">
              <li v-for="p in chapter.pickups.filter((x) => x.gap_settled)" :key="`gap${p.id}`" class="flex min-h-[48px] items-center justify-between gap-3 py-0.5 pl-4 pr-2 text-sm">
                <span class="flex min-w-0 items-start gap-1.5 py-1.5"><CheckCircleIcon class="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden="true" /><span class="min-w-0 break-words text-gray-700"><b class="font-semibold text-gray-900">{{ t.explained(p.gap_settled) }}</b> {{ p.gap_note }}</span></span>
                <button type="button" :disabled="saving" class="h-11 shrink-0 px-2 font-semibold text-primary-600" @click="undoGap(p)">{{ t.undo }}</button>
              </li>
              <!-- several receipts for one scanning: each with what was announced since the one before it -->
              <li v-for="p in chapter.pickups" :key="p.id" class="flex min-h-[48px] items-center justify-between gap-3 py-0.5 pl-4 pr-2 text-sm text-gray-600">
                <span class="min-w-0 py-1.5 tabular-nums">
                  <span :class="severalReceipts && 'font-semibold text-gray-900'">{{ p.source === 'receipt' ? t.receiptOf : t.pickedUp }} {{ whenText(p.picked_up_at, lang) }}</span>
                  <span v-if="severalReceipts" class="block">{{ receiptFacts(p, lang) }}</span>
                  <span v-if="severalReceipts && p.missing?.length" class="block break-words text-red-700">{{ t.missingOf }} <b v-for="(m, i) in p.missing" :key="m" class="font-mono">{{ i ? ', ' : '' }}…{{ splitTracking(m).tail }}</b></span>
                </span>
                <button type="button" class="h-11 shrink-0 px-2 font-semibold text-primary-600" @click="openPickup(p, chapter)">{{ t.edit }}</button>
              </li>
              <li v-if="severalReceipts && chapter.counts.scanned && chapter.pickups.some((p) => p.found == null)" class="bg-gray-50 px-4 py-3 text-sm text-gray-700"><b class="font-semibold text-gray-900">{{ t.together(chapter.counts.scanned) }}</b> {{ t.togetherWhy }}</li>
            </ul>
          </section>

          <!-- for whoever stands at the PO box counter: how many to ask for before paying. On a phone it comes first -->
          <component :is="pickUpList ? NuxtLink : 'div'" v-if="pickUp && !route.query.c" :to="pickUpList ? { query: { c: 'open' } } : undefined" class="flex min-h-[60px] items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 max-sm:order-first" :class="pickUpList && 'hover:bg-gray-50'">
            <span class="min-w-0"><b class="block font-extrabold leading-tight text-gray-900 tabular-nums" :class="pickUp.state === 'some' ? 'text-2xl sm:text-lg' : 'text-base'">{{ pickUp.title }}</b><span class="mt-0.5 block text-[13px] text-gray-600">{{ pickUp.note }}</span></span>
            <ChevronRightIcon v-if="pickUpList" class="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
          </component>

          <!-- the checklist of this pickup -->
          <div ref="listEl" class="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div v-if="lists.length > 1" role="tablist" class="flex border-b border-gray-200" @keydown.left.prevent="moveSeg(-1)" @keydown.right.prevent="moveSeg(1)">
              <button
                v-for="s in lists"
                :id="`mbx-${s.key}`"
                :key="s.key"
                type="button"
                role="tab"
                :aria-selected="seg === s.key"
                :tabindex="seg === s.key ? 0 : -1"
                aria-controls="mbx-list"
                class="flex min-h-[60px] min-w-0 flex-auto flex-col items-center justify-center border-b-[3px] px-1 lg:flex-none lg:flex-row lg:gap-2 lg:px-6"
                :class="seg === s.key ? 'border-primary-500 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'"
                @click="seg = s.key"
              >
                <span class="text-lg font-extrabold leading-tight tabular-nums" :class="segColour(s)">{{ s.rows.length }}</span>
                <span class="whitespace-nowrap text-[13px] font-semibold">{{ segmentLabel(s.key, lang, chapter) }}</span>
              </button>
            </div>
            <div id="mbx-list" role="tabpanel" :aria-labelledby="lists.length > 1 ? `mbx-${seg}` : undefined">
              <button v-if="seg === 'missing' && message" type="button" class="flex h-12 w-full items-center justify-center gap-2 border-b border-gray-100 bg-green-50 text-sm font-semibold text-green-800 hover:bg-green-100" @click="copy(message, t.copiedMessage)"><ChatBubbleLeftRightIcon class="h-5 w-5" />{{ t.copyMissing }}</button>
              <MailboxRows v-if="shownRows.length" :rows="shownRows" :chapter-of="() => chapter" :lang="lang" :wide="wide" @open="openRow" @copy="copy" />
              <!-- notices without a number are all alike: one line, not one row each -->
              <template v-if="blankRows.length">
                <button type="button" class="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm font-semibold text-gray-800 hover:bg-gray-50" :class="shownRows.length && 'border-t border-gray-100'" :aria-expanded="showBlank" @click="showBlank = !showBlank">
                  {{ blankLabel }}<ChevronDownIcon class="h-5 w-5 shrink-0 text-gray-400" :class="showBlank && 'rotate-180'" />
                </button>
                <MailboxRows v-if="showBlank" class="border-t border-gray-100" :rows="blankRows" :chapter-of="() => chapter" :lang="lang" :wide="wide" @open="openRow" @copy="copy" />
              </template>
              <p v-if="!shownRows.length && !blankRows.length" class="px-4 py-8 text-center text-sm text-gray-600">{{ t.emptyList[seg] || t.emptyList.other }}</p>
            </div>
          </div>
        </div>

        <!-- nothing at all yet -->
        <div v-else-if="view === 'now' && !chapter" class="rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <p class="font-semibold text-gray-900">{{ t.emptyTitle }}</p>
          <p class="mx-auto mt-1 max-w-sm text-sm text-gray-500">{{ t.emptyHint }}</p>
        </div>

        <!-- everything still open, from any pickup -->
        <template v-else-if="view === 'flags'">
          <!-- closed while packages are listed under it, so those stay on the first screen -->
          <details v-if="index.unresolved?.charged_gap" :open="!flags?.length" class="group mb-4 overflow-hidden rounded-2xl border border-red-200 bg-white shadow-sm">
            <summary class="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 [&::-webkit-details-marker]:hidden">{{ t.chargedGap(index.unresolved.charged_gap) }}<ChevronDownIcon class="h-5 w-5 shrink-0 group-open:rotate-180" aria-hidden="true" /></summary>
            <NuxtLink v-for="c in gapChapters" :key="c.key" :to="{ query: { c: c.key } }" class="flex min-h-[52px] items-center gap-3 border-t border-gray-100 px-4 text-sm hover:bg-gray-50">
              <span class="min-w-0 flex-1 py-2"><b class="block font-semibold text-gray-900">{{ days.get(c.key) }}</b><span class="tabular-nums text-gray-600">{{ t.chargedVs(c.counts.charged, c.counts.scanned) }}<template v-if="c.counts.in_tijuana"> · Tijuana {{ c.counts.in_tijuana }}</template></span></span>
              <b class="text-base tabular-nums text-red-700">+{{ chargeGap(c) }}</b><ChevronRightIcon class="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
            </NuxtLink>
          </details>
          <div v-if="!flags?.length && !index.unresolved?.charged_gap" class="rounded-2xl border border-green-200 bg-green-50 p-8 text-center">
            <CheckCircleIcon class="mx-auto h-10 w-10 text-green-600" />
            <p class="mt-2 font-semibold text-gray-900">{{ t.noFlags }}</p>
          </div>
          <div v-for="g in flagGroups" :key="g.key" class="mb-4 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <h2 class="flex items-baseline gap-2 px-4 py-3 text-base font-bold text-gray-900">{{ segmentLabel(g.key, lang) }}<span class="tabular-nums" :class="g.key === 'missing' ? 'text-red-700' : 'text-amber-800'">{{ g.rows.length }}</span></h2>
            <button v-if="g.key === 'missing' && missingMessage(g.rows, lang)" type="button" class="flex h-12 w-full items-center justify-center gap-2 border-y border-gray-100 bg-green-50 text-sm font-semibold text-green-800 hover:bg-green-100" @click="copy(missingMessage(g.rows, lang), t.copiedMessage)"><ChatBubbleLeftRightIcon class="h-5 w-5" />{{ t.copyMissing }}</button>
            <MailboxRows :rows="g.rows" :chapter-of="() => null" :pickup-of="(r) => rowDays.get(r.chapter_key)" :lang="lang" :wide="wide" @open="openRow" @copy="copy" />
          </div>
          <p v-if="flags?.length" class="text-center text-sm text-gray-500">{{ t.flagsNote }}</p>
        </template>

        <!-- older pickups -->
        <div v-else-if="view === 'history'" class="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <p v-if="!index.chapters.length" class="p-8 text-center text-sm text-gray-600">{{ t.noHistory }}</p>
          <table v-else class="w-full text-sm">
            <thead class="bg-gray-50 text-xs font-semibold text-gray-500">
              <tr>
                <th scope="col" class="py-2.5 pl-4 text-left">{{ t.date }}</th>
                <th v-for="k in ['announced', 'charged', 'scanned']" :key="k" scope="col" class="px-1 py-2.5 text-right text-[11px] sm:px-4 sm:text-xs">{{ k === 'charged' ? t.chargedLabel : t[k] }}</th>
                <th scope="col" class="hidden py-2.5 pl-6 text-left sm:table-cell">{{ t.result }}</th>
                <th class="w-6 sm:w-8" />
              </tr>
            </thead>
            <tbody>
              <template v-for="c in index.chapters" :key="c.key">
              <tr class="cursor-pointer border-t border-gray-100 hover:bg-gray-50" @click="navigateTo({ query: { c: c.key } })">
                <td class="py-2.5 pl-4">
                  <NuxtLink :to="{ query: { c: c.key } }" class="block font-semibold text-gray-900" @click.stop>{{ days.get(c.key) }}</NuxtLink>
                  <!-- runs on under the numbers instead of wrapping -->
                  <span class="relative mt-0.5 block h-5 sm:hidden"><MailboxStatus :tone="short(c).tone" class="absolute left-0 top-0 whitespace-nowrap">{{ short(c).text }}</MailboxStatus></span>
                </td>
                <td v-for="k in ['announced', 'charged', 'scanned']" :key="k" class="px-1 text-right align-top text-base font-semibold tabular-nums sm:px-4 sm:align-middle max-sm:pt-2.5" :class="k !== 'scanned' && difference(c.counts[k], c) ? (['green', 'gray'].includes(short(c).tone) ? 'text-gray-900' : k === 'charged' && chargeGap(c) ? 'text-red-700' : 'text-amber-800') : 'text-gray-900'">{{ (k === 'announced' && noNotices(c) ? null : c.counts[k]) ?? '—' }}</td>
                <td class="hidden pl-6 sm:table-cell"><MailboxStatus :tone="short(c).tone">{{ short(c).text }}</MailboxStatus></td>
                <td class="pr-2 sm:pr-3"><ChevronRightIcon class="h-4 w-4 text-gray-400" aria-hidden="true" /></td>
              </tr>
              <!-- several receipts scanned together: one line each -->
              <tr v-for="(p, i) in c.pickups.length > 1 ? c.pickups : []" :key="p.id" class="cursor-pointer text-[13px] tabular-nums text-gray-600 hover:bg-gray-50" @click="navigateTo({ query: { c: c.key } })">
                <td class="whitespace-nowrap pl-6 sm:pl-8" :class="i === c.pickups.length - 1 ? 'pb-3' : 'pb-1'">{{ dayText(p.picked_up_at, lang) }}, {{ timeText(p.picked_up_at, lang) }}</td>
                <td class="px-1 text-right align-top sm:px-4">{{ noNotices(c) ? '—' : p.announced ?? '—' }}</td>
                <td class="px-1 text-right align-top sm:px-4">{{ chargedOf(p) ?? '—' }}</td>
                <td class="px-1 text-right align-top sm:px-4">{{ p.found ?? (c.counts.scanned ? t.togetherShort : '—') }}</td>
                <td class="hidden sm:table-cell" /><td />
              </tr>
              </template>
            </tbody>
          </table>
          <button v-if="nextBefore" type="button" :disabled="loadingMore" class="h-12 w-full border-t border-gray-100 text-sm font-semibold text-primary-600 disabled:opacity-50" @click="loadMore">{{ loadingMore ? t.loading : t.more }}</button>
        </div>

        <!-- where the notices come from -->
        <p class="mt-4 flex flex-wrap items-center justify-center gap-x-2 text-center text-[13px]" :class="quietPoBox ? 'text-amber-800' : 'text-gray-500'">
          <span>{{ index.last_notice_at ? `${t.lastNotice} ${whenText(index.last_notice_at, lang)}` : t.neverNotice }}<template v-if="quietPoBox">. {{ t.quiet }}</template></span>
          <button v-if="!isEmployee && !(view === 'now' && !searching && blankMode)" type="button" class="h-11 px-1 font-semibold text-primary-600" @click="importing = true">{{ t.import }}</button>
          <!-- the receipts come by themselves; this is for the one that does not -->
          <button type="button" class="h-11 px-1 font-semibold text-primary-600" @click="registerPickup">{{ t.register }}</button>
        </p>
      </template>
    </div>

    <!-- new data arrived while the person is down the list: they choose when it moves -->
    <div v-if="held" class="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pointer-events-none">
      <button type="button" class="pointer-events-auto h-12 rounded-full bg-gray-900 px-5 text-sm font-semibold text-white shadow-2xl" @click="applyHeld">{{ t.changes }}</button>
    </div>

    <MailboxRowSheet :row="openedRow" :chapter="openedRow && chapterOf(openedRow)" :here="view === 'now' && !searching ? chapter?.key : null" :lang="lang" :saving="saving" :error="sheetError" @close="openedRow = null" @copy="copy" @resolve="resolve" @undo="undo" @open-chapter="goChapter" />
    <MailboxPickupSheet :open="pickupOpen" :pickup="editing" :target="pickupFor" :suggested="suggested" :chapters="chapter ? [...index.chapters, chapter] : index.chapters" :lang="lang" :saving="saving" :error="sheetError" @close="pickupOpen = false" @save="savePickup" @remove="removePickup" />
    <MailboxGapSheet :gap="explaining?.gap" :before="explaining?.pickup.gap_note || ''" :lang="lang" :saving="saving" :error="sheetError" @close="explaining = null" @save="saveGap" />
    <MailboxImportSheet v-if="!isEmployee" :open="importing" :ns="apiNs" :lang="lang" @close="importing = false" @imported="onImported" />
  </section>
</template>

<script setup>
// Cuadre del buzón (Alex 2026-12-28): every package the PO box says it received, checked off against what San Diego scans.
// Three views in the URL, so the phone's back button works: this pickup (default, ?c=<chapter>), ?v=history, ?v=flags.
import { ChatBubbleLeftRightIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { CheckCircleIcon, CheckIcon, ClockIcon, ExclamationTriangleIcon, QuestionMarkCircleIcon } from '@heroicons/vue/20/solid'
import { NuxtLink } from '#components'
import MailboxRows from '~/components/admin/MailboxRows.vue'
import MailboxStatus from '~/components/admin/MailboxStatus.vue'
import MailboxVisitLive from '~/components/admin/MailboxVisitLive.vue'
import MailboxVisitSteps from '~/components/admin/MailboxVisitSteps.vue'
import MailboxRowSheet from '~/components/admin/MailboxRowSheet.vue'
import MailboxPickupSheet from '~/components/admin/MailboxPickupSheet.vue'
import MailboxGapSheet from '~/components/admin/MailboxGapSheet.vue'
import MailboxImportSheet from '~/components/admin/MailboxImportSheet.vue'
import { awaitingPickup, chapterTime, chargeGap, chargedOf, dayText, difference, firstSegment, gapToExplain, hasDigits, missingMessage, needsCharge, noNotices, noticesStale, openCount, pickupDays, reasonLabel, receiptFacts, receiptLine, receiptState, resolutionTarget, searchReady, segmentLabel, segmentOf, segments, shortVerdict, splitTracking, stillToScan, timeText, toPickUp, verdict, whenText } from '~/utils/mailboxCheck'
import { visibleInterval } from '~/utils/sharedPoll'

const { $customFetch } = useNuxtApp()
const route = useRoute()
const toast = useToast()
const { language } = useLanguage()

const isEmployee = computed(() => route.path.includes('/employee/'))
const apiNs = computed(() => (isEmployee.value ? '/employee' : '/admin'))
const api = (path = '', opts) => $customFetch(`${apiNs.value}/mailbox-check${path}`, opts)
// the warehouse's screens are in English (the label scanner, the tabs); the admin's follow the language they picked
const lang = computed(() => (isEmployee.value ? 'en' : language.value))

const STRINGS = {
  es: {
    title: 'Cuadre del buzón', subtitle: 'Lo que avisó y cobró el buzón contra lo que escaneamos en San Diego', register: 'Registrar recolección a mano', receiptOf: 'Recibo:', missingOf: 'Faltan', together: (n) => `Escaneados juntos: ${n}.`, togetherWhy: 'Los avisos no traen número, no se sabe cuáles son de cada recibo.', togetherShort: 'juntos', gone: 'Esa recolección ya no existe. Esta es la última.',
    now: 'Última', history: 'Anteriores', flags: 'Pendientes', loading: 'Cargando…', failed: 'No se pudo cargar', retry: 'Reintentar', offline: (h) => `Sin conexión. Datos de las ${h}`,
    resultOf: 'Resultado de la recolección', announced: 'Avisados', chargedLabel: 'Cobrados', scanned: 'Escaneados', add: 'Agregar', same: 'igual', against: 'Diferencia contra lo escaneado', addCharge: 'Agregar lo cobrado', chargeOpen: 'Hay un cobro por revisar', gapOf: (n) => `${n} ${n === 1 ? 'cobrado' : 'cobrados'} sin escanear`, explain: 'Ya explicado', explained: (n) => `${n} ${n === 1 ? 'cobrado sin escanear, explicado' : 'cobrados sin escanear, explicados'}:`, gapSaved: 'Cobro explicado', separate: 'Quedaron como dos paquetes distintos',
    countsMode: 'Los avisos llegaron sin número de rastreo: solo se comparan los totales, no paquete por paquete.', countsOpen: 'Los avisos llegaron sin número de rastreo.', blank: (n) => `${n} ${n === 1 ? 'aviso' : 'avisos'} sin número`, range: (a, b) => (a === b ? `del ${a}` : `del ${a.split(' ').pop() === b.split(' ').pop() ? parseInt(a) : a} al ${b}`), pickedUp: 'Recogido', edit: 'Editar',
    emptyTitle: 'Todavía no hay nada que comparar', emptyHint: 'Cuando el buzón avise de un paquete o se escanee en San Diego, aparece aquí.',
    search: 'Buscar por los últimos dígitos', clear: 'Borrar búsqueda', found: (n) => (n ? `${n} ${n === 1 ? 'resultado' : 'resultados'}` : 'No está en lo que ya buscamos'), dig: (n) => `Buscar en ${n} ${n === 1 ? 'recolección' : 'recolecciones'} más`, digging: 'Buscando…', searchedAll: (n) => `Se buscó en ${n} ${n === 1 ? 'recolección' : 'recolecciones'}. Para ir más atrás, carga más en Anteriores.`,
    copyMissing: 'Copiar los que faltan para WhatsApp', copied: 'Copiado', copiedMessage: 'Mensaje copiado. Pégalo en el chat del buzón.',
    emptyList: { missing: 'No falta ningún paquete.', unannounced: 'Todos los escaneados tenían aviso.', review: 'No hay nada por revisar.', waiting: 'Todavía no avisan de ningún paquete.', done: 'Todavía no hay paquetes listos.', other: 'No hay ninguno.' },
    noFlags: 'No hay nada pendiente', chargedGap: (n) => `El buzón cobró ${n} ${n === 1 ? 'paquete' : 'paquetes'} más de los que escaneamos`, chargedVs: (a, b) => `Cobrados ${a} · Escaneados ${b}`, flagsNote: 'Últimos 60 días. Lo que se resuelve sale de esta lista.', noHistory: 'Todavía no hay recolecciones.', date: 'Fecha', result: 'Resultado', more: 'Cargar más',
    lastNotice: 'Último aviso del buzón:', neverNotice: 'Aún no llega ningún aviso del buzón.', quiet: 'Revisa que sigan llegando.', import: 'Importar chat', changes: 'Hay cambios · Actualizar',
    saved: 'Recolección guardada', removed: 'Recolección eliminada', undone: 'Quedó pendiente otra vez', undo: 'Deshacer', imported: (n) => `${n} ${n === 1 ? 'aviso guardado' : 'avisos guardados'}`, saveFailed: 'No se pudo guardar. Intenta de nuevo.',
  },
  en: {
    title: 'PO box check', subtitle: 'What the PO box announced and charged, against what we scanned in San Diego', register: 'Register pickup by hand', receiptOf: 'Receipt:', missingOf: 'Missing', together: (n) => `Scanned together: ${n}.`, togetherWhy: 'The notices have no numbers, so nobody can tell which belong to each receipt.', togetherShort: 'together', gone: 'That pickup no longer exists. This is the latest one.',
    now: 'Latest', history: 'Earlier', flags: 'Pending', loading: 'Loading…', failed: 'Could not load', retry: 'Try again', offline: (h) => `No connection. Data from ${h}`,
    resultOf: 'Pickup result', announced: 'Announced', chargedLabel: 'Charged', scanned: 'Scanned', add: 'Add', same: 'same', against: 'Difference against what was scanned', addCharge: 'Add the charged count', chargeOpen: 'There is a charge to check', gapOf: (n) => `${n} charged, not scanned`, explain: 'Explain it', explained: (n) => `${n} charged, not scanned, explained:`, gapSaved: 'Charge explained', separate: 'They are now two different packages',
    countsMode: 'The notices came without tracking numbers: only the totals are compared, not each package.', countsOpen: 'The notices came without tracking numbers.', blank: (n) => `${n} ${n === 1 ? 'notice' : 'notices'} without a number`, range: (a, b) => (a === b ? a : `${a} to ${b}`), pickedUp: 'Picked up', edit: 'Edit',
    emptyTitle: 'Nothing to compare yet', emptyHint: 'When the PO box announces a package or one is scanned in San Diego, it shows here.',
    search: 'Search by the last digits', clear: 'Clear search', found: (n) => (n ? `${n} ${n === 1 ? 'result' : 'results'}` : 'Not in what we searched so far'), dig: (n) => `Search ${n} more ${n === 1 ? 'pickup' : 'pickups'}`, digging: 'Searching…', searchedAll: (n) => `Searched ${n} ${n === 1 ? 'pickup' : 'pickups'}. To go further back, load more in Earlier.`,
    copyMissing: 'Copy the missing ones for WhatsApp', copied: 'Copied', copiedMessage: 'Message copied. Paste it in the PO box chat.',
    emptyList: { missing: 'No package is missing.', unannounced: 'Every scanned package was announced.', review: 'Nothing to check.', waiting: 'No packages announced yet.', done: 'No packages done yet.', other: 'None.' },
    noFlags: 'Nothing pending', chargedGap: (n) => `The PO box charged for ${n} more ${n === 1 ? 'package' : 'packages'} than we scanned`, chargedVs: (a, b) => `Charged ${a} · Scanned ${b}`, flagsNote: 'Last 60 days. What gets resolved leaves this list.', noHistory: 'No pickups yet.', date: 'Date', result: 'Result', more: 'Load more',
    lastNotice: 'Last PO box notice:', neverNotice: 'No PO box notice has arrived yet.', quiet: 'Check that they still arrive.', import: 'Import chat', changes: 'There are changes · Update',
    saved: 'Pickup saved', removed: 'Pickup deleted', undone: 'Pending again', undo: 'Undo', imported: (n) => `${n} ${n === 1 ? 'notice saved' : 'notices saved'}`, saveFailed: 'Could not save. Try again.',
  },
}
const t = computed(() => STRINGS[lang.value])
const LOOK = {
  red: { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-800', dot: 'bg-red-600', icon: ExclamationTriangleIcon },
  amber: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-900', dot: 'bg-amber-600', icon: QuestionMarkCircleIcon },
  green: { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-800', dot: 'bg-green-600', icon: CheckIcon },
  gray: { bg: 'bg-gray-50', border: 'border-gray-200', text: 'text-gray-900', dot: 'bg-gray-500', icon: ClockIcon },
}

// ---- data -------------------------------------------------------------------------------------
const index = ref({ open: null, chapters: [], last_notice_at: null, unresolved: {} })
const nextBefore = ref(null)
const details = ref(new Map()) // chapter key → { chapter, rows }, as last read
const flags = ref(null) // null: not read yet
const loading = ref(true)
const failed = ref('')
const stale = ref(false)
const loadedAt = ref(null)

const view = computed(() => (['history', 'flags'].includes(route.query.v) ? route.query.v : 'now'))
/** The chapter on screen: the one in the URL, else the newest pickup, else what is waiting for the first one. */
const keyFor = (idx) => String(route.query.c || idx.chapters[0]?.key || (idx.open?.counts.announced ? 'open' : ''))
const chapterKey = computed(() => keyFor(index.value))
const detail = computed(() => details.value.get(chapterKey.value) || null)
const chapter = computed(() => detail.value?.chapter || null)
// the guided pickup (setting pickupFlow): the open visit on top, and in each past pickup how it went
const showVisits = !isEmployee.value && usePickupOn()
const openVisits = ref(null) // null: not known yet
/** Somebody is at the PO box right now, on the screen of the pickup going on. */
const going = computed(() => (!showVisits || view.value !== 'now' || route.query.c ? false : openVisits.value && openVisits.value.length > 0))
const pastVisits = computed(() => (showVisits ? (chapter.value?.visits || []).filter((v) => v.finished_at).map((v) => {
  const p = chapter.value.pickups.find((x) => x.id === v.pickup_id)
  return { ...v, paid: p ? { at: p.picked_up_at, count: chargedOf(p), amount_cents: p.charged_amount_cents } : null }
}) : []))

const views = computed(() => [
  { key: 'now', label: t.value.now, query: {} },
  { key: 'history', label: t.value.history, query: { v: 'history' } },
  { key: 'flags', label: t.value.flags, query: { v: 'flags' }, count: openCount(index.value), dot: index.value.unresolved?.charged_gap > 0 },
])

const read = async () => {
  // Pendientes names the pickup of every row, back 60 days: that needs a longer list
  const idx = await api('', { query: { limit: view.value === 'flags' ? 50 : 20 } })
  const key = keyFor(idx)
  const [det, fl] = await Promise.all([
    view.value === 'now' && key ? api(`/${encodeURIComponent(key)}`) : null,
    view.value === 'flags' ? api('/flags') : null,
  ])
  return { idx, key, det, fl }
}
const apply = ({ idx, key, det, fl }) => {
  // pages already loaded further back stay
  const fresh = new Set(idx.chapters.map((c) => c.key))
  const oldest = idx.chapters.at(-1)
  const at = oldest ? Date.parse(chapterTime(oldest)) : 0
  const older = index.value.chapters.filter((c) => !fresh.has(c.key) && Date.parse(chapterTime(c)) < at)
  if (!older.length) nextBefore.value = idx.next_before || null
  index.value = { ...idx, chapters: [...idx.chapters, ...older] }
  // a link keeps working when its pickup's key has changed (p.. to s.. with the first scan): under the old key and the new one
  if (det) details.value = new Map(details.value).set(key, det).set(det.chapter.key, det)
  if (fl) flags.value = fl.rows
  loadedAt.value = new Date().toISOString()
  stale.value = false
  failed.value = ''
}

let run = 0
const held = shallowRef(null)
const listEl = ref(null)
/** quiet: the minute's refresh — an error keeps what is on screen, and a list being read is not moved. */
const load = async (quiet = false) => {
  const mine = ++run
  held.value = null
  if (!quiet) { failed.value = ''; if (!loadedAt.value) loading.value = true }
  try {
    const next = await read()
    if (mine !== run) return
    const reading = quiet && (openedRow.value || pickupOpen.value || explaining.value || (listEl.value && listEl.value.getBoundingClientRect().top < 0))
    if (reading && moves(next)) held.value = next
    else apply(next)
  } catch (e) {
    if (mine !== run) return
    if (e?.status === 404 && route.query.c) { toast.show({ message: t.value.gone, type: 'info' }); return navigateTo({ query: {} }, { replace: true }) }
    if (loadedAt.value && (quiet || view.value === 'history' || (view.value === 'now' ? detail.value : flags.value))) stale.value = true
    else failed.value = (lang.value === 'es' ? 'Revisa la conexión e intenta de nuevo.' : 'Check the connection and try again.')
  } finally {
    if (mine === run) loading.value = false
  }
}
/** Would this answer change which rows are on screen, or what they say? */
const moves = ({ key, det, fl }) => {
  const sig = (rows) => JSON.stringify((rows || []).map((r) => [r.id, r.status]))
  return key !== chapterKey.value || (det && sig(det.rows) !== sig(detail.value?.rows)) || (fl && sig(fl.rows) !== sig(flags.value))
}
const applyHeld = () => { if (held.value) apply(held.value); held.value = null }

// another chapter or view: its own data (what was read before shows at once)
watch(() => [route.query.c, route.query.v], () => {
  closeSearch()
  if (view.value === 'now' ? !detail.value : view.value === 'flags' && !flags.value) loading.value = true
  load()
})
let stop = () => {}
onMounted(() => {
  load()
  const off = visibleInterval(() => load(true), 60_000)
  const mq = window.matchMedia('(min-width: 1024px)')
  const onMq = () => { wide.value = mq.matches }
  onMq()
  mq.addEventListener('change', onMq)
  stop = () => { off(); mq.removeEventListener('change', onMq) }
})
onBeforeUnmount(() => { run++; stop() })
const wide = ref(false)

const loadingMore = ref(false)
const loadMore = async () => {
  loadingMore.value = true
  try {
    const res = await api('', { query: { limit: 20, before: nextBefore.value } })
    const have = new Set(index.value.chapters.map((c) => c.key))
    index.value = { ...index.value, chapters: [...index.value.chapters, ...res.chapters.filter((c) => !have.has(c.key))] }
    nextBefore.value = res.next_before || null
  } catch (e) {
    toast.show({ message: t.value.failed, type: 'error' })
  } finally {
    loadingMore.value = false
  }
}

// ---- the pickup at a glance -------------------------------------------------------------------
const result = computed(() => verdict(chapter.value, lang.value))
const facts = computed(() => [...result.value.facts, needsCharge(chapter.value) || receiptState(chapter.value) || stillToScan(chapter.value) ? '' : receiptLine(chapter.value, lang.value)].filter(Boolean))
const severalReceipts = computed(() => chapter.value?.pickups.length > 1)
const short = (c) => shortVerdict(c, lang.value)
const days = computed(() => pickupDays(index.value.chapters, lang.value, true))
const rowDays = computed(() => pickupDays(index.value.chapters, lang.value)) // on a row: no weekday, it must fit in one line
const gapChapters = computed(() => index.value.chapters.filter((c) => chargeGap(c) > 0 && Date.now() - Date.parse(chapterTime(c)) < 60 * 86_400_000))
const heading = computed(() => {
  const c = chapter.value
  if (c.state === 'open') return c.from ? `${lang.value === 'es' ? 'Desde el' : 'Since'} ${dayText(c.from, lang.value, true)}` : ''
  return [days.value.get(c.key) || dayText(chapterTime(c), lang.value, true), c.scanned_by].filter(Boolean).join(' · ')
})
const numbers = computed(() => {
  const c = chapter.value, n = c.counts
  const note = (d) => (d == null ? '' : d === 0 ? t.value.same : d > 0 ? `+${d}` : `−${-d}`)
  const cell = (key, label, value) => { const diff = difference(value, c); return { key, label, value, diff, bad: key === 'charged' && chargeGap(c) > 0, note: note(diff) } }
  return [
    cell('announced', t.value.announced, noNotices(c) ? null : n.announced),
    { ...cell('charged', t.value.chargedLabel, n.charged), add: n.charged == null },
    { key: 'scanned', label: t.value.scanned, value: n.scanned, note: '' },
  ]
})
const pickUp = computed(() => {
  return toPickUp(index.value, lang.value)
})
const pickUpList = computed(() => index.value.open?.counts.announced > 0 && chapter.value?.key !== 'open') // there is a list to open
const quietPoBox = computed(() => noticesStale(index.value.last_notice_at))

// ---- the checklist: opens on the list with something to do, then stays where the person is ----
const seg = ref('missing')
const lists = computed(() => (detail.value ? segments(detail.value.rows, chapter.value) : []))
const segRows = computed(() => lists.value.find((s) => s.key === seg.value)?.rows || [])
const blankMode = computed(() => chapter.value?.mode === 'counts' && !noNotices(chapter.value))
const blankRows = computed(() => (blankMode.value ? segRows.value.filter((r) => !r.scan && !r.tracking && r.status !== 'resolved') : []))
const shownRows = computed(() => segRows.value.filter((r) => !blankRows.value.includes(r)))
const showBlank = ref(false)
const blankLabel = computed(() => `${t.value.blank(blankRows.value.length)}, ${t.value.range(dayText(blankRows.value[0].notice.received_at, lang.value), dayText(blankRows.value.at(-1).notice.received_at, lang.value))}`)
watch(() => chapter.value?.key, (k) => { showBlank.value = false; if (k) seg.value = firstSegment(lists.value) }, { immediate: true })
watch(lists, (l) => { if (l.length && !l.some((s) => s.key === seg.value)) seg.value = firstSegment(l) })
const segColour = (s) => (!s.rows.length || seg.value !== s.key && s.key === 'done' ? '' : { missing: 'text-red-700', review: 'text-amber-800', unannounced: 'text-amber-800', tijuana: 'text-primary-600', done: 'text-green-700' }[s.key])
const moveSeg = (d) => {
  const i = lists.value.findIndex((s) => s.key === seg.value)
  seg.value = lists.value[(i + d + lists.value.length) % lists.value.length].key
  nextTick(() => document.getElementById(`mbx-${seg.value}`)?.focus())
}
const message = computed(() => (chapter.value?.state === 'closed' || chapter.value?.level === 'red' ? missingMessage(detail.value.rows, lang.value, chapterTime(chapter.value)) : ''))
const flagGroups = computed(() => ['missing', 'review', 'unannounced'].map((key) => ({ key, rows: (flags.value || []).filter((r) => segmentOf(r, null) === key) })).filter((g) => g.rows.length))
const chapterOf = (row) => details.value.get(row.chapter_key)?.chapter || index.value.chapters.find((c) => c.key === row.chapter_key) || null

// ---- search: what is loaded first; the other pickups are read only when asked -----------------
const query = ref('')
const searching = computed(() => canSearch.value && searchReady(query.value))
const canSearch = computed(() => !loading.value && !failed.value && !!(index.value.chapters.length || chapter.value))
const searchOpen = ref(false)
const searchTucked = computed(() => canSearch.value && view.value === 'now' && !searchOpen.value && !query.value)
const searchEl = ref(null)
const searchInput = ref(null)
const openSearch = async () => { searchOpen.value = true; await nextTick(); searchInput.value?.focus() }
const closeSearch = () => { query.value = ''; searchOpen.value = false }
// the results come right under the field, and the field stays above the phone's keyboard
watch(searching, async (on) => { if (on) { await nextTick(); searchEl.value?.scrollIntoView({ block: 'nearest' }) } })
const hits = computed(() => {
  const all = new Map()
  for (const d of details.value.values()) for (const r of d.rows) if (hasDigits(r, query.value)) all.set(r.id, r)
  for (const r of flags.value || []) if (!all.has(r.id) && hasDigits(r, query.value)) all.set(r.id, r)
  // a late package is in two pickups: its notice in one, its scan in the other. Show the scan
  return [...all.values()].filter((r) => r.status !== 'late' || !all.has(`c${r.scan?.id}`))
})
const unsearched = computed(() => [index.value.open?.counts.announced && 'open', ...index.value.chapters.map((c) => c.key)].filter((k) => k && !details.value.has(k)))
const digging = ref(false)
const searchOlder = async () => {
  digging.value = true
  try {
    // one at a time: each is a full comparison on the server
    for (const key of [...unsearched.value]) details.value = new Map(details.value).set(key, await api(`/${encodeURIComponent(key)}`))
  } catch (e) {
    toast.show({ message: t.value.failed, type: 'error' })
  } finally {
    digging.value = false
  }
}

// ---- actions ----------------------------------------------------------------------------------
const openedRow = ref(null)
const saving = ref(false)
const sheetError = ref('')
const openRow = (r) => { sheetError.value = ''; openedRow.value = r }
const goChapter = (key) => { openedRow.value = null; navigateTo({ query: { c: key } }) }

const copy = async (text, message = null) => {
  try {
    await navigator.clipboard.writeText(text)
    toast.show({ message: message || t.value.copied, type: 'success', duration: 2500 })
  } catch {
    prompt('', text)
  }
}

/** Save, then read everything again: one change can settle rows in two chapters. */
const change = async (work, done) => {
  saving.value = true
  sheetError.value = ''
  try {
    const res = await work()
    details.value = new Map([...details.value].filter(([k]) => k === chapterKey.value))
    done(res)
    await load()
  } catch (e) {
    sheetError.value = t.value.saveFailed
    console.error(e)
    if (!openedRow.value && !pickupOpen.value && !explaining.value) toast.show({ message: sheetError.value, type: 'error' })
  } finally {
    saving.value = false
  }
}
const resolve = ({ row, reason, note }) => change(
  () => api('/resolutions', { method: 'POST', body: { ...resolutionTarget(row), reason, note: note || null } }),
  (res) => {
    openedRow.value = null
    const id = res?.id ?? res?.resolution?.id ?? res?.data?.id
    toast.show({ message: row.status === 'probable' && reason !== 'found' ? t.value.separate : reasonLabel(reason, row, lang.value), type: 'success', duration: 6000, action: id ? { label: t.value.undo, callback: () => undo(id) } : null })
  },
)
const undo = (id) => change(() => api(`/resolutions/${id}`, { method: 'DELETE' }), () => { openedRow.value = null; toast.show({ message: t.value.undone, type: 'info' }) })

const pickupOpen = ref(false)
const editing = ref(null)
const pickupFor = ref(null) // the chapter whose scans it is about
const suggested = ref(false)
const openPickup = (p = null, target = null, guess = false) => { sheetError.value = ''; editing.value = p; pickupFor.value = target?.first_scan_at ? target : null; suggested.value = guess; pickupOpen.value = true }
/** "+ Recolección": packages scanned today without a pickup are what it is about, hours later too. */
const registerPickup = () => openPickup(null, awaitingPickup(index.value.chapters), true)
/** "Agregar" under Cobrados: on the pickup that has no number yet, or a new one at the time these packages were scanned. */
const addCharge = () => {
  const p = chapter.value.pickups.find((x) => chargedOf(x) == null)
  openPickup(p || null, chapter.value)
}
const savePickup = (body) => {
  const p = editing.value
  const fresh = !p && (suggested.value || !pickupFor.value)
  change(() => (p ? api(`/pickups/${p.id}`, { method: 'PUT', body }) : api('/pickups', { method: 'POST', body })), () => {
    pickupOpen.value = false
    toast.show({ message: t.value.saved, type: 'success' })
    if (fresh && (route.query.c || route.query.v)) navigateTo({ query: {} })
  })
}
const removePickup = () => change(() => api(`/pickups/${editing.value.id}`, { method: 'DELETE' }), () => {
  pickupOpen.value = false
  toast.show({ message: t.value.removed, type: 'success' })
  // a chapter that was only this pickup is gone with it
  if (route.query.c === `p${editing.value.id}`) navigateTo({ query: {} })
})

// a charge nobody can match to a package: how many, and why, saved on the pickup whose receipt says it
const explaining = ref(null) // { pickup, gap }
const openGap = () => {
  sheetError.value = ''
  const all = chapter.value.pickups
  explaining.value = { gap: gapToExplain(chapter.value), pickup: all.find((p) => p.gap_settled) || all.findLast((p) => chargedOf(p) != null) }
}
const settleGap = (p, gap_settled, gap_note, message) => change(() => api(`/pickups/${p.id}`, { method: 'PUT', body: { gap_settled, gap_note } }), () => {
  explaining.value = null
  toast.show({ message, type: 'success' })
})
const saveGap = (note) => { const { pickup, gap } = explaining.value; settleGap(pickup, (pickup.gap_settled || 0) + gap, note, t.value.gapSaved) }
const undoGap = (p) => settleGap(p, null, null, t.value.undone)

const importing = ref(false)
const onImported = (res) => {
  importing.value = false
  toast.show({ message: t.value.imported((res?.created || 0) + (res?.updated || 0)), type: 'success' })
  details.value = new Map()
  load()
}
</script>
