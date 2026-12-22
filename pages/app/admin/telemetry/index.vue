<template>
  <div class="p-3 sm:p-6 lg:p-8 max-w-7xl mx-auto">
    <div class="mb-6">
      <h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900">{{ t.title }}</h1>
      <p class="text-sm text-gray-500 mt-1">{{ t.subtitle }}</p>
    </div>

    <div v-if="!data" class="bg-white rounded-2xl border border-border p-12 text-center text-gray-400">
      {{ failed ? t.failed : t.loading }}
    </div>

    <div v-else class="space-y-8">
      <!-- 0. VISITORS (our own page views, since 2026-12-19) -->
      <section v-if="vis" class="space-y-6">
        <div class="flex items-end justify-between gap-3 flex-wrap">
          <div>
            <h2 class="text-lg font-bold text-gray-900">{{ t.visTitle }}</h2>
            <p class="text-xs text-gray-400 mt-0.5">{{ t.visHint }} {{ visSince }}</p>
          </div>
          <div class="flex flex-wrap gap-3">
            <div v-for="k in visTiles" :key="k.label" class="bg-white rounded-2xl border border-border px-4 py-3 text-right">
              <p class="text-[11px] font-medium text-gray-400">{{ k.label }}</p>
              <p class="text-xl font-extrabold tabular-nums text-gray-900">{{ k.value }}</p>
            </div>
          </div>
        </div>
        <TrajectoryChart :title="t.visDaily" type="area" format="number" :categories="visDays" :series="visSeries" :colors="['#6366f1', '#cbd5e1']" :height="280" />
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div class="bg-white rounded-2xl shadow-sm border border-border p-5 lg:col-span-2">
            <h3 class="text-base font-bold text-gray-900 mb-3">{{ t.visSources }}</h3>
            <table class="w-full text-sm">
              <thead><tr class="text-xs text-gray-400 text-left"><th class="font-medium pb-2">{{ t.source }}</th><th class="font-medium pb-2 text-right">{{ t.visitorsCol }}</th><th class="font-medium pb-2 text-right">%</th><th class="font-medium pb-2 text-right">{{ t.signupsCol }}</th></tr></thead>
              <tbody>
                <tr v-for="r in vis.sources" :key="r.source" class="border-t border-gray-100">
                  <td class="py-2 font-medium text-gray-800">{{ sourceName(r.source) }}</td>
                  <td class="py-2 text-right tabular-nums">{{ r.visitors }}</td>
                  <td class="py-2 text-right tabular-nums text-gray-500">{{ share(r.visitors, vis.visitors) }}%</td>
                  <td class="py-2 text-right tabular-nums">{{ r.signups }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="bg-white rounded-2xl shadow-sm border border-border p-5 space-y-5">
            <div v-for="g in visGroups" :key="g.title">
              <h3 class="text-sm font-bold text-gray-900 mb-2">{{ g.title }}</h3>
              <div v-for="(n, k) in g.rows" :key="k" class="flex items-center gap-2 mb-1.5">
                <span class="w-24 text-xs text-gray-600 truncate">{{ g.name ? g.name(k) : k }}</span>
                <div class="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden"><div class="h-full rounded-full bg-indigo-500" :style="{ width: share(n, vis.visitors) + '%' }" /></div>
                <span class="w-14 text-right text-xs tabular-nums text-gray-700">{{ share(n, vis.visitors) }}%</span>
              </div>
            </div>
          </div>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5">
          <h3 class="text-base font-bold text-gray-900 mb-3">{{ t.visLandings }}</h3>
          <div v-for="l in vis.landings" :key="l.path" class="flex justify-between text-sm py-1.5 border-t border-gray-100 first:border-0">
            <span class="font-mono text-gray-700 truncate">{{ l.path }}</span><span class="tabular-nums text-gray-900">{{ l.sessions }}</span>
          </div>
          <p v-if="!vis.landings.length" class="text-sm text-gray-400">{{ t.visNone }}</p>
        </div>
      </section>

      <!-- META ADS (click-to-message, from Suite) -->
      <section v-if="data.meta_ads" class="bg-white rounded-2xl shadow-sm border border-border p-5">
        <h3 class="text-base font-bold text-gray-900">{{ t.metaTitle }}</h3>
        <p class="text-xs text-gray-400 mt-0.5 mb-3">{{ t.metaHint }} {{ metaSince }}</p>
        <div class="overflow-x-auto">
          <table class="w-full text-sm min-w-[720px]">
            <thead><tr class="text-xs text-gray-400 text-left">
              <th class="font-medium pb-2">{{ t.metaAd }}</th><th class="font-medium pb-2 text-right">{{ t.metaSpend }}</th><th class="font-medium pb-2 text-right">{{ t.metaClicks }}</th>
              <th class="font-medium pb-2 text-right">{{ t.metaConv }}</th><th class="font-medium pb-2 text-right">{{ t.metaPerConv }}</th><th class="font-medium pb-2 text-right">{{ t.metaAccounts }}</th>
              <th class="font-medium pb-2 text-right">{{ t.signupsCol }}</th><th class="font-medium pb-2 text-right">{{ t.paidBoxCol }}</th><th class="font-medium pb-2 text-right">{{ t.metaPerPaid }}</th>
            </tr></thead>
            <tbody>
              <tr v-for="a in data.meta_ads.ads" :key="a.ad_id" class="border-t border-gray-100">
                <td class="py-2"><p class="font-medium text-gray-800">{{ a.ad_name || a.ad_id }}</p><p class="text-xs text-gray-400">{{ a.campaign_name }}</p></td>
                <td class="py-2 text-right tabular-nums">{{ money(a.spend) }}</td>
                <td class="py-2 text-right tabular-nums">{{ a.clicks }}</td>
                <td class="py-2 text-right tabular-nums">{{ a.conversations }}</td>
                <td class="py-2 text-right tabular-nums text-gray-500">{{ a.conversations ? money(a.spend / a.conversations) : '—' }}</td>
                <td class="py-2 text-right tabular-nums">{{ a.accounts }} <span class="text-gray-400">/ {{ a.leads }}</span></td>
                <td class="py-2 text-right tabular-nums">{{ a.signups }}</td>
                <td class="py-2 text-right tabular-nums font-semibold">{{ a.paid_box }}</td>
                <td class="py-2 text-right tabular-nums text-gray-500">{{ a.paid_box ? money(a.spend / a.paid_box) : '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!data.meta_ads.ads.length" class="text-sm text-gray-400">{{ t.visNone }}</p>
      </section>

      <!-- ACQUISITION + SIGN-UP FUNNEL -->
      <section class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5">
          <h3 class="text-base font-bold text-gray-900">{{ t.acqTitle }}</h3>
          <p class="text-xs text-gray-400 mt-0.5 mb-3">{{ t.acqHint }}</p>
          <table class="w-full text-sm">
            <thead><tr class="text-xs text-gray-400 text-left"><th class="font-medium pb-2">{{ t.source }}</th><th class="font-medium pb-2 text-right">{{ t.signupsCol }}</th><th class="font-medium pb-2 text-right">{{ t.paidBoxCol }}</th><th class="font-medium pb-2 text-right">%</th></tr></thead>
            <tbody>
              <tr v-for="r in data.acquisition.sources" :key="r.source" class="border-t border-gray-100">
                <td class="py-2 font-medium text-gray-800">{{ sourceName(r.source) }}</td>
                <td class="py-2 text-right tabular-nums">{{ r.signups }}</td>
                <td class="py-2 text-right tabular-nums">{{ r.paid_box }}</td>
                <td class="py-2 text-right tabular-nums text-gray-500">{{ share(r.paid_box, r.signups) }}%</td>
              </tr>
            </tbody>
          </table>
          <p v-if="!data.acquisition.sources.length" class="text-sm text-gray-400">{{ t.visNone }}</p>
          <p class="text-xs text-gray-400 mt-3">{{ data.acquisition.untracked_signups }} {{ t.acqUntracked }}</p>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5">
          <h3 class="text-base font-bold text-gray-900">{{ t.funnelTitle }}</h3>
          <p class="text-xs text-gray-400 mt-0.5 mb-3">{{ t.funnelHint }}</p>
          <div v-for="st in funnel" :key="st.label" class="flex items-center gap-3 mb-2">
            <span class="w-40 text-xs text-gray-600">{{ st.label }}</span>
            <div class="flex-1 h-3 rounded-full bg-gray-100 overflow-hidden"><div class="h-full rounded-full bg-indigo-500" :style="{ width: share(st.n, funnel[0].n) + '%' }" /></div>
            <span class="w-12 text-right text-sm tabular-nums text-gray-900">{{ st.n }}</span>
          </div>
          <p v-if="Object.keys(data.signup_funnel.failed_fields).length" class="text-xs text-gray-500 mt-3">{{ t.failedOn }}: <span v-for="(n, f) in data.signup_funnel.failed_fields" :key="f" class="mr-2">{{ f }} ({{ n }})</span></p>
          <p class="text-xs text-gray-400 mt-1">{{ t.googleClicks }}: {{ data.signup_funnel.google }}</p>
        </div>
      </section>

      <!-- ENGAGEMENT · CHECKOUT · FEATURES · INACTIVITY -->
      <section class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5">
          <h3 class="text-base font-bold text-gray-900">{{ t.engTitle }}</h3>
          <p class="text-xs text-gray-400 mt-0.5 mb-3">{{ t.engHint }}</p>
          <p class="text-2xl font-extrabold text-gray-900 tabular-nums">{{ data.engagement.active_7d }} <span class="text-sm font-medium text-gray-500">{{ t.in7 }}</span></p>
          <p class="text-sm text-gray-600">{{ data.engagement.active_30d }} {{ t.in30 }} · {{ data.engagement.median_sessions_30d ?? '—' }} {{ t.sessionsEach }}</p>
          <div class="mt-3 space-y-1">
            <div v-for="(n, sec) in data.engagement.sections" :key="sec" class="flex justify-between text-xs"><span class="font-mono text-gray-600 truncate">/{{ sec }}</span><span class="tabular-nums text-gray-900">{{ n }}</span></div>
          </div>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5">
          <h3 class="text-base font-bold text-gray-900">{{ t.payTitle }}</h3>
          <p class="text-xs text-gray-400 mt-0.5 mb-3">{{ t.payHint }}</p>
          <div v-for="k in payRows" :key="k.label" class="flex justify-between text-sm py-1"><span class="text-gray-600">{{ k.label }}</span><span class="font-semibold tabular-nums">{{ k.value }}</span></div>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5">
          <h3 class="text-base font-bold text-gray-900">{{ t.featTitle }}</h3>
          <p class="text-xs text-gray-400 mt-0.5 mb-3">{{ t.featHint }}</p>
          <div v-for="k in featRows" :key="k.label" class="flex justify-between text-sm py-1"><span class="text-gray-600">{{ k.label }}</span><span class="tabular-nums"><b>{{ k.people }}</b> <span class="text-gray-400">· {{ k.uses }}</span></span></div>
          <template v-if="data.features.tutorial && data.features.tutorial.uses">
            <p class="text-xs font-semibold text-gray-500 mt-3 mb-1">{{ t.tutTitle }}</p>
            <div class="flex justify-between text-sm py-0.5"><span class="text-gray-600">{{ t.tutOpened }}</span><span class="tabular-nums"><b>{{ data.features.tutorial.people }}</b> <span class="text-gray-400">· {{ data.features.tutorial.uses }}</span></span></div>
            <div class="flex justify-between text-sm py-0.5"><span class="text-gray-600">{{ t.tutMedian }}</span><span class="tabular-nums">{{ data.features.tutorial.median_seconds ?? '—' }} s</span></div>
            <div class="flex justify-between text-sm py-0.5"><span class="text-gray-600">{{ t.tut30 }}</span><span class="tabular-nums">{{ data.features.tutorial.watched_30s }} / {{ data.features.tutorial.closed }}</span></div>
          </template>
          <template v-if="homeRows.length">
            <p class="text-xs font-semibold text-gray-500 mt-3 mb-1">{{ t.homeTitle }}</p>
            <div v-for="k in homeRows" :key="k.label" class="flex justify-between text-sm py-0.5"><span class="text-gray-600">{{ k.label }}</span><span class="tabular-nums"><b>{{ k.people }}</b> <span class="text-gray-400">· {{ k.uses }}</span></span></div>
          </template>
          <template v-if="data.features.from_home && data.features.from_home.home_views">
            <p class="text-xs font-semibold text-gray-500 mt-3 mb-1">{{ t.fromHome }} ({{ data.features.from_home.home_views }})</p>
            <div v-for="(n, p) in data.features.from_home.next" :key="p" class="flex justify-between text-xs py-0.5"><span class="font-mono text-gray-600 truncate">→ {{ p }}</span><span class="tabular-nums">{{ n }}</span></div>
            <div class="flex justify-between text-xs py-0.5"><span class="text-rose-600">{{ t.endedHome }}</span><span class="tabular-nums text-rose-600">{{ data.features.from_home.ended_on_home }}</span></div>
          </template>
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5">
          <h3 class="text-base font-bold text-gray-900">{{ t.inaTitle }}</h3>
          <p class="text-xs text-gray-400 mt-0.5 mb-3">{{ t.inaHint }}</p>
          <div v-for="k in inaRows" :key="k.label" class="flex justify-between text-sm py-1"><span :class="k.cls">{{ k.label }}</span><span class="font-semibold tabular-nums">{{ k.value }}</span></div>
        </div>
      </section>

      <!-- THE BOX ESTIMATOR: what people ask it and what it answers -->
      <section v-if="data.estimator" class="bg-white rounded-2xl shadow-sm border border-border p-5">
        <h3 class="text-base font-bold text-gray-900">{{ t.estTitle }}</h3>
        <p class="text-xs text-gray-400 mt-0.5 mb-4">{{ t.estHint }}</p>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
          <div v-for="k in estTiles" :key="k.label" class="rounded-xl bg-gray-50 px-3 py-2">
            <p class="text-[11px] text-gray-400">{{ k.label }}</p>
            <p class="text-lg font-bold tabular-nums" :class="k.cls">{{ k.value }}</p>
          </div>
        </div>
        <p v-if="Object.keys(data.estimator.boxes).length" class="text-xs text-gray-500 mb-3">{{ t.estBoxes }}: <span v-for="(n, b) in data.estimator.boxes" :key="b" class="mr-3"><b>{{ b }}</b> {{ n }}</span></p>
        <div class="divide-y divide-gray-100">
          <div v-for="(r, i) in data.estimator.recent" :key="i" class="py-2.5 text-sm">
            <div class="flex items-start justify-between gap-3">
              <p class="text-gray-900 break-words min-w-0">“{{ r.text || '—' }}”</p>
              <span class="shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold" :class="r.error ? 'bg-rose-50 text-rose-700' : 'bg-indigo-50 text-indigo-700'">{{ r.error ? t.estFailed : (r.boxes > 1 ? r.boxes + '× ' : '') + (r.box || '?') }}</span>
            </div>
            <p v-if="r.items && r.items.length" class="text-xs text-gray-500 mt-0.5">→ {{ r.items.join(' · ') }}<span v-if="r.pct != null"> · {{ r.pct }}% · {{ r.kg }} kg</span></p>
            <p class="text-[11px] text-gray-400 mt-0.5">{{ new Date(r.at).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }} · {{ r.path }} · {{ t[r.device] || r.device }}<span v-if="r.source === 'rules'"> · {{ t.estNoAi }}</span></p>
          </div>
          <p v-if="!data.estimator.recent.length" class="text-sm text-gray-400 py-2">{{ t.visNone }}</p>
        </div>
      </section>

      <!-- ERRORS + LOAD TIMES -->
      <section class="bg-white rounded-2xl shadow-sm border border-border p-5">
        <div class="flex items-start justify-between gap-4 flex-wrap mb-3">
          <div>
            <h3 class="text-base font-bold text-gray-900">{{ t.errTitle }}</h3>
            <p class="text-xs text-gray-400 mt-0.5">{{ t.errHint }}</p>
          </div>
          <div class="flex gap-4 text-right">
            <div v-for="(p, dev) in data.errors.perf" :key="dev">
              <p class="text-[11px] text-gray-400">{{ t[dev] || dev }} · {{ t.loadMed }}</p>
              <p class="text-base font-bold tabular-nums">{{ p.median_load_ms != null ? (p.median_load_ms / 1000).toFixed(1) + ' s' : '—' }}</p>
            </div>
          </div>
        </div>
        <p class="text-sm text-gray-700 mb-2"><b>{{ data.errors.errors }}</b> {{ t.errCount }} · <b>{{ data.errors.people_with_errors }}</b> {{ t.errPeople }}</p>
        <div v-for="e in data.errors.top" :key="e.message" class="flex justify-between gap-4 text-xs py-1.5 border-t border-gray-100">
          <span class="font-mono text-gray-700 truncate">{{ e.message }} <span class="text-gray-400">— {{ e.path }}</span></span><span class="tabular-nums shrink-0">{{ e.count }} · {{ e.people }} {{ t.people }}</span>
        </div>
      </section>

      <!-- 1. AI SEARCH → PAID BOX -->
      <section>
        <TrajectoryChart
          :title="t.aiTitle"
          :subtitle="t.aiHint"
          type="line"
          dual
          left-format="number"
          right-format="percent"
          :categories="monthLabels"
          :series="aiSeries"
          :colors="['#c7d2fe', '#6366f1', '#94a3b8']"
          :height="340"
        >
          <template #action>
            <div class="flex gap-6 text-right shrink-0">
              <div>
                <p class="text-[11px] font-medium text-gray-400">{{ t.last3 }} · {{ t.searchers }}</p>
                <p class="text-base font-bold text-indigo-600">{{ ai.pctSearch }}% {{ t.paidBox }}</p>
                <p class="text-[11px] text-gray-500">{{ ai.searchers }} {{ t.people }}</p>
              </div>
              <div>
                <p class="text-[11px] font-medium text-gray-400">{{ t.last3 }} · {{ t.noSearch }}</p>
                <p class="text-base font-bold text-gray-700">{{ ai.pctNoSearch }}% {{ t.paidBox }}</p>
                <p class="text-[11px] text-gray-500">{{ ai.noSearch }} {{ t.people }}</p>
              </div>
            </div>
          </template>
        </TrajectoryChart>
      </section>

      <!-- 2. ORDER FLOW -->
      <section class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2">
          <TrajectoryChart
            :title="t.flowTitle"
            :subtitle="t.flowHint"
            type="line"
            format="number"
            :categories="monthLabels"
            :series="flowSeries"
            :colors="['#f59e0b', '#10b981']"
          />
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5 sm:p-6">
          <h3 class="text-base font-bold text-gray-900">{{ t.unpaidTitle }}</h3>
          <p class="text-xs text-gray-400 mt-0.5 mb-4">{{ t.unpaidHint }}</p>
          <div class="space-y-3">
            <div v-for="b in unpaid" :key="b.key" class="flex items-center justify-between rounded-xl px-4 py-3" :class="b.bg">
              <div>
                <p class="text-sm font-semibold" :class="b.fg">{{ b.label }}</p>
                <p class="text-xs text-gray-500">{{ b.count }} {{ t.invoices }}</p>
              </div>
              <p class="text-lg font-bold tabular-nums" :class="b.fg">{{ money(b.amount) }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. REPEAT CUSTOMERS -->
      <section class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2">
          <TrajectoryChart
            :title="t.repeatTitle"
            :subtitle="t.repeatHint"
            type="line"
            dual
            left-format="number"
            right-format="percent"
            :categories="monthLabels"
            :series="repeatSeries"
            :colors="['#bbf7d0', '#10b981', '#10b981']"
          />
        </div>
        <div class="bg-white rounded-2xl shadow-sm border border-border p-5 sm:p-6">
          <h3 class="text-base font-bold text-gray-900">{{ t.boxesTitle }}</h3>
          <p class="text-xs text-gray-400 mt-0.5 mb-4">{{ t.boxesHint }}</p>
          <div class="space-y-3">
            <div v-for="row in boxesDist" :key="row.key" class="flex items-center gap-3">
              <span class="w-16 text-sm font-semibold text-gray-700">{{ row.label }}</span>
              <div class="flex-1 h-2.5 rounded-full bg-gray-100 overflow-hidden"><div class="h-full rounded-full bg-emerald-500" :style="{ width: row.pct + '%' }" /></div>
              <span class="w-20 text-right text-sm tabular-nums text-gray-700">{{ row.count }} · {{ row.pct }}%</span>
            </div>
          </div>
          <p class="text-sm text-gray-600 mt-5">{{ t.between }}: <span class="font-bold text-gray-900">{{ data.repeat.median_days_between_boxes ?? '—' }} {{ t.days }}</span></p>
        </div>
      </section>

      <!-- 4. WAREHOUSE -->
      <section>
        <TrajectoryChart
          :title="t.whTitle"
          :subtitle="t.whHint"
          type="line"
          dual
          left-format="number"
          right-format="percent"
          :categories="weekLabels"
          :series="whSeries"
          :left-series="2"
          :colors="['#99f6e4', '#7dd3fc', '#0f766e']"
        >
          <template #action>
            <div class="text-right shrink-0">
              <p class="text-[11px] font-medium text-gray-400">{{ t.last4w }}</p>
              <p class="text-base font-bold text-teal-700">{{ wh.auto }}% {{ t.autoShort }}</p>
              <p class="text-[11px] text-gray-500">TJ {{ wh.tj }} · SD {{ wh.sd }}</p>
            </div>
          </template>
        </TrajectoryChart>
      </section>

      <p class="text-xs text-gray-400">{{ t.updated }} {{ updated }}</p>
    </div>
  </div>
</template>

<script setup>
// TELEMETRY (Alex 2026-12-19): how people use Boxly, from data it already keeps — GET /admin/telemetry (App\Services\Telemetry).
import TrajectoryChart from "~/components/admin/TrajectoryChart.vue";

definePageMeta({ layout: "admin", middleware: ["auth", "admin"] });
useHead({ title: "Telemetría — Admin" });

const { $customFetch } = useNuxtApp();
const { t: createTranslations } = useLanguage();
const t = createTranslations({
  title: { es: "Telemetría", en: "Telemetry" },
  subtitle: { es: "Cómo usan Boxly los clientes — con los datos que ya guardamos. Se actualiza cada 10 minutos.", en: "How customers use Boxly — from the data we already keep. Refreshed every 10 minutes." },
  loading: { es: "Cargando…", en: "Loading…" },
  failed: { es: "No se pudieron cargar los datos.", en: "Could not load the data." },
  aiTitle: { es: "Búsqueda con IA → caja pagada", en: "AI search → paid box" },
  aiHint: { es: "Barras: personas que buscaron por primera vez ese mes. Línea: % de ellas que pagó una caja después de buscar. Gris punteada: % de los registros de ese mes que nunca buscaron y pagaron una caja.", en: "Bars: people whose first search was that month. Line: % of them who paid a box after searching. Grey dashed: % of that month's sign-ups who never searched and paid a box." },
  searchersSeries: { es: "Buscaron por primera vez", en: "First searched" },
  searchPaidSeries: { es: "Pagaron caja (buscaron)", en: "Paid a box (searched)" },
  noSearchPaidSeries: { es: "Pagaron caja (no buscaron)", en: "Paid a box (never searched)" },
  last3: { es: "Últimos 3 meses", en: "Last 3 months" },
  searchers: { es: "buscaron", en: "searched" },
  noSearch: { es: "no buscaron", en: "never searched" },
  paidBox: { es: "pagó caja", en: "paid a box" },
  people: { es: "personas", en: "people" },
  flowTitle: { es: "Días en cada paso de la orden", en: "Days in each order step" },
  flowHint: { es: "Mediana por mes en que se terminó el paso (desde julio 2026, cuando se empezó a registrar). La factura sale el mismo día en que se completa la orden.", en: "Median, by the month the step ended (since July 2026, when it started being recorded). The invoice goes out the same day the order is complete." },
  flowPackages: { es: "Esperando paquetes", en: "Waiting for packages" },
  flowPay: { es: "Factura → pago", en: "Invoice → paid" },
  unpaidTitle: { es: "Facturas sin pagar", en: "Unpaid invoices" },
  unpaidHint: { es: "Ahora mismo, por días desde que se envió la factura.", en: "Right now, by days since the invoice was sent." },
  invoices: { es: "facturas", en: "invoices" },
  d03: { es: "0–3 días", en: "0–3 days" },
  d37: { es: "3–7 días", en: "3–7 days" },
  d7: { es: "Más de 7 días", en: "Over 7 days" },
  repeatTitle: { es: "Clientes que regresan", en: "Returning customers" },
  repeatHint: { es: "Barras: clientes que pagaron su primera caja ese mes. Línea: % que pagó una segunda caja dentro de 90 días (punteada: los 90 días siguen corriendo).", en: "Bars: customers whose first box was paid that month. Line: % who paid a second box within 90 days (dashed: the 90 days are still running)." },
  firstBoxSeries: { es: "Primera caja", en: "First box" },
  secondSeries: { es: "2ª caja en 90 días", en: "2nd box within 90 days" },
  runningSeries: { es: "En curso", en: "Still running" },
  boxesTitle: { es: "Cajas por cliente", en: "Boxes per customer" },
  boxesHint: { es: "Todos los clientes que han pagado al menos una caja.", en: "Every customer who has paid at least one box." },
  between: { es: "Mediana entre una caja y la siguiente", en: "Median time between boxes" },
  days: { es: "días", en: "days" },
  whTitle: { es: "Paquetes escaneados por semana", en: "Packages scanned per week" },
  whHint: { es: "Escaneos de etiquetas en Tijuana y San Diego, y % que se asignó solo a un cliente (sin revisión).", en: "Label scans in Tijuana and San Diego, and % matched to a customer by itself (no review)." },
  tj: { es: "Tijuana", en: "Tijuana" },
  sd: { es: "San Diego", en: "San Diego" },
  autoSeries: { es: "Asignados solos", en: "Matched by itself" },
  last4w: { es: "Últimas 4 semanas", en: "Last 4 weeks" },
  autoShort: { es: "asignados solos", en: "matched by itself" },
  updated: { es: "Datos de", en: "Data from" },
  visTitle: { es: "Visitantes del sitio (últimos 30 días)", en: "Site visitors (last 30 days)" },
  visHint: { es: "Nuestras propias visitas a boxly.mx — sin cookies ni datos personales; el equipo no cuenta. Registrando desde", en: "Our own boxly.mx page views — no cookies or personal data; staff not counted. Recording since" },
  visVisitors: { es: "Visitantes", en: "Visitors" },
  visViews: { es: "Páginas vistas", en: "Page views" },
  visSessions: { es: "Visitas", en: "Sessions" },
  visDaily: { es: "Visitantes y páginas vistas por día", en: "Visitors and page views per day" },
  visSources: { es: "De dónde vienen", en: "Where they come from" },
  source: { es: "Fuente", en: "Source" },
  visitorsCol: { es: "Visitantes", en: "Visitors" },
  signupsCol: { es: "Se registraron", en: "Signed up" },
  visDevice: { es: "Dispositivo", en: "Device" },
  visOs: { es: "Sistema", en: "OS" },
  visBrowser: { es: "Navegador", en: "Browser" },
  visCountry: { es: "País", en: "Country" },
  visLandings: { es: "Página de llegada", en: "Landing page" },
  visNone: { es: "Aún sin datos.", en: "No data yet." },
  mobile: { es: "Celular", en: "Mobile" },
  desktop: { es: "Computadora", en: "Desktop" },
  tablet: { es: "Tablet", en: "Tablet" },
  direct: { es: "Directo (sin fuente)", en: "Direct (no source)" },
  estTitle: { es: "Estimador de caja (30 días)", en: "Box estimator (30 days)" },
  estHint: { es: "Lo que la gente escribe, lo que el estimador entendió y la caja que recomendó — para revisar que acierte.", en: "What people write, what the estimator understood and the box it recommended — to check it gets it right." },
  estUses: { es: "Usos", en: "Uses" },
  estPeople: { es: "Personas", en: "People" },
  estFailedN: { es: "Sin respuesta", en: "No answer" },
  estSigned: { es: "Se registraron después", en: "Signed up after" },
  estPaid: { es: "Pagaron caja después", en: "Paid a box after" },
  estBoxes: { es: "Cajas recomendadas", en: "Boxes recommended" },
  estFailed: { es: "Sin respuesta", en: "No answer" },
  estNoAi: { es: "sin IA (lector simple)", en: "no AI (simple reader)" },
  metaTitle: { es: "Anuncios de Meta (90 días)", en: "Meta ads (90 days)" },
  metaHint: { es: "Anuncios de mensaje (WhatsApp / Messenger), vía Suite. Gasto y conversaciones de Meta; quién escribió desde cada anuncio se cruza con las cuentas de Boxly por teléfono o correo. Quién escribió se registra desde", en: "Click-to-message ads (WhatsApp / Messenger), via Suite. Spend and conversations from Meta; who wrote from each ad is matched to Boxly accounts by phone or email. Who wrote is recorded since" },
  metaAd: { es: "Anuncio", en: "Ad" },
  metaSpend: { es: "Gasto", en: "Spend" },
  metaClicks: { es: "Clics", en: "Clicks" },
  metaConv: { es: "Conversaciones", en: "Conversations" },
  metaPerConv: { es: "Por conversación", en: "Per conversation" },
  metaAccounts: { es: "Cuentas / escribieron", en: "Accounts / wrote" },
  metaPerPaid: { es: "Por caja pagada", en: "Per paid box" },
  acqTitle: { es: "Adquisición: de dónde llegan los clientes que pagan", en: "Acquisition: where paying customers come from" },
  acqHint: { es: "Cuentas nuevas (90 días) por la primera visita de su navegador, y cuántas ya pagaron una caja.", en: "New accounts (90 days) by their browser's first visit, and how many have paid a box." },
  paidBoxCol: { es: "Pagaron caja", en: "Paid a box" },
  acqUntracked: { es: "cuentas sin fuente (antes del registro de visitas o desde otro navegador)", en: "accounts without a source (before visit tracking, or from another browser)" },
  funnelTitle: { es: "Registro (30 días)", en: "Sign-up (30 days)" },
  funnelHint: { es: "Personas en cada paso.", en: "People at each step." },
  fVisitors: { es: "Visitantes", en: "Visitors" },
  fRegister: { es: "Vieron el registro", en: "Saw sign-up" },
  fStarted: { es: "Empezaron", en: "Started" },
  fSubmitted: { es: "Enviaron", en: "Submitted" },
  fAccounts: { es: "Cuentas creadas", en: "Accounts created" },
  fPaid: { es: "Pagaron caja", en: "Paid a box" },
  failedOn: { es: "Fallaron en", en: "Failed on" },
  googleClicks: { es: "Botón de Google", en: "Google button" },
  engTitle: { es: "Uso de la cuenta", en: "Account use" },
  engHint: { es: "Clientes con sesión en /app.", en: "Signed-in customers on /app." },
  in7: { es: "en 7 días", en: "in 7 days" },
  in30: { es: "en 30 días", en: "in 30 days" },
  sessionsEach: { es: "visitas c/u (mediana)", en: "visits each (median)" },
  payTitle: { es: "Pagos (30 días)", en: "Payments (30 days)" },
  payHint: { es: "Quién abrió un link de pago contra lo que se pagó.", en: "Who opened a payment link against what was paid." },
  payClickers: { es: "Abrieron un link de pago", en: "Opened a payment link" },
  boxesPaid: { es: "Cajas pagadas", en: "Boxes paid" },
  purchasesPaid: { es: "Compras pagadas", en: "Purchases paid" },
  invoicesOpen: { es: "Facturas abiertas hoy", en: "Invoices open now" },
  featTitle: { es: "Funciones (30 días)", en: "Features (30 days)" },
  featHint: { es: "Personas · usos.", en: "People · uses." },
  fEstimator: { es: "Estimador de caja", en: "Box estimator" },
  fWhatsapp: { es: "WhatsApp", en: "WhatsApp" },
  fAi: { es: "Búsqueda con IA", en: "AI search" },
  fQuotes: { es: "Cotizaciones", en: "Quote requests" },
  homeTitle: { es: "Inicio (clics en cada opción)", en: "Home (clicks per option)" },
  tutTitle: { es: "Video tutorial", en: "Tutorial video" },
  tutOpened: { es: "Lo abrieron", en: "Opened it" },
  tutMedian: { es: "Tiempo abierto (mediana)", en: "Time open (median)" },
  tut30: { es: "Lo vieron 30 s o más", en: "Watched 30 s or more" },
  fromHome: { es: "Desde el inicio fueron a", en: "From the home they went to" },
  endedHome: { es: "Se quedaron en el inicio (salieron)", en: "Stayed on the home (left)" },
  inaTitle: { es: "Clientes que han pagado", en: "Customers who have paid" },
  inaHint: { es: "Por su última caja y su última visita.", en: "By their last box and last visit." },
  iBuying: { es: "Comprando (caja en 60 días)", en: "Buying (box in 60 days)" },
  iVisiting: { es: "Visitan, no compran", en: "Visit, don't buy" },
  iGone: { es: "Inactivos", en: "Gone" },
  iBack: { es: "Regresaron (30 días)", en: "Came back (30 days)" },
  errTitle: { es: "Errores y velocidad (14 días)", en: "Errors and speed (14 days)" },
  errHint: { es: "Errores en las páginas de los clientes y tiempo de carga de la primera página.", en: "Errors on customers' pages and first-page load time." },
  errCount: { es: "errores", en: "errors" },
  errPeople: { es: "personas afectadas", en: "people affected" },
  loadMed: { es: "carga (mediana)", en: "load (median)" },
});

const data = ref(null);
const failed = ref(false);
onMounted(async () => {
  try { data.value = (await $customFetch("/admin/telemetry")).data; } catch (e) { failed.value = true; console.error("telemetry", e); }
});

const sum = (a) => a.reduce((s, v) => s + (v || 0), 0);
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);
const money = (v) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(v ?? 0);
const monthLabel = (ym) => new Date(`${ym}-15T12:00:00`).toLocaleDateString("es-MX", { month: "short", year: "numeric" });
const updated = computed(() => (data.value?.generated_at ? new Date(data.value.generated_at).toLocaleString("es-MX") : ""));

// 0. visitors
const vis = computed(() => data.value?.visitors ?? null);
const share = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const visSince = computed(() => (vis.value?.since ? new Date(vis.value.since).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }) : "—"));
const visTiles = computed(() => [
  { label: t.value.visVisitors, value: vis.value?.visitors ?? 0 },
  { label: t.value.visSessions, value: vis.value?.sessions ?? 0 },
  { label: t.value.visViews, value: vis.value?.views ?? 0 },
]);
const visDays = computed(() => (vis.value?.daily ?? []).map((d) => new Date(`${d.day}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short" })));
const visSeries = computed(() => [
  { name: t.value.visVisitors, data: (vis.value?.daily ?? []).map((d) => d.visitors) },
  { name: t.value.visViews, data: (vis.value?.daily ?? []).map((d) => d.views) },
]);
const SOURCE_NAMES = { google: "Google", facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", whatsapp: "WhatsApp", messenger: "Messenger", whatsapp_bot: "WhatsApp (bot de Suite)", messenger_bot: "Messenger (bot de Suite)", instagram_bot: "Instagram (bot de Suite)", email: "Email", youtube: "YouTube", chatgpt: "ChatGPT", bing: "Bing" };
const sourceName = (s) => (s === "direct" ? t.value.direct : SOURCE_NAMES[s] || s);
const visGroups = computed(() => [
  { title: t.value.visDevice, rows: vis.value?.devices ?? {}, name: (k) => t.value[k] || k },
  { title: t.value.visOs, rows: vis.value?.os ?? {} },
  { title: t.value.visBrowser, rows: vis.value?.browsers ?? {} },
  { title: t.value.visCountry, rows: vis.value?.countries ?? {} },
]);

const metaSince = computed(() => (data.value?.meta_ads?.referrals_since ? new Date(data.value.meta_ads.referrals_since).toLocaleDateString("es-MX", { day: "numeric", month: "long" }) : "—"));

const estTiles = computed(() => {
  const e = data.value?.estimator ?? {};
  return [
    { label: t.value.estUses, value: e.uses ?? 0 }, { label: t.value.estPeople, value: e.people ?? 0 },
    { label: t.value.estFailedN, value: e.failed ?? 0, cls: e.failed ? "text-rose-600" : "" },
    { label: t.value.estSigned, value: e.signed_up_after ?? 0 }, { label: t.value.estPaid, value: e.paid_box_after ?? 0, cls: "text-emerald-600" },
  ];
});

// acquisition, funnel, engagement, payments, features, inactivity
const funnel = computed(() => {
  const f = data.value?.signup_funnel ?? {};
  return [
    { label: t.value.fVisitors, n: f.visitors ?? 0 }, { label: t.value.fRegister, n: f.saw_register ?? 0 }, { label: t.value.fStarted, n: f.started ?? 0 },
    { label: t.value.fSubmitted, n: f.submitted ?? 0 }, { label: t.value.fAccounts, n: f.accounts ?? 0 }, { label: t.value.fPaid, n: f.paid_box ?? 0 },
  ];
});
const payRows = computed(() => {
  const c = data.value?.checkout ?? {};
  return [
    { label: t.value.payClickers, value: c.pay_clickers ?? 0 }, { label: t.value.boxesPaid, value: c.boxes_paid ?? 0 },
    { label: t.value.purchasesPaid, value: c.purchases_paid ?? 0 }, { label: t.value.invoicesOpen, value: c.invoices_open ?? 0 },
  ];
});
const featRows = computed(() => {
  const f = data.value?.features ?? {};
  return [["fEstimator", "estimator"], ["fWhatsapp", "whatsapp"], ["fAi", "ai_search"], ["fQuotes", "quote_requests"]]
    .map(([l, k]) => ({ label: t.value[l], people: f[k]?.people ?? 0, uses: f[k]?.uses ?? 0 }));
});
// the signed-in home's doors (home_click)
const HOME_DOORS = { create: "Crear envío", ai_search: "Buscar con IA", personal_shopping: "Personal shopping", orders: "Mis envíos", order: "Un envío de la lista", orders_all: "Ver todos los envíos", address_copy: "Copiar dirección", casillero: "Entrega en San Diego", pricing: "Precios" };
const homeRows = computed(() => Object.entries(data.value?.features?.home ?? {}).map(([k, v]) => ({ label: HOME_DOORS[k] || k, people: v.people, uses: v.uses })));
const inaRows = computed(() => {
  const i = data.value?.inactivity ?? {};
  return [
    { label: t.value.iBuying, value: i.buying ?? 0, cls: "text-emerald-700" }, { label: t.value.iVisiting, value: i.visiting ?? 0, cls: "text-amber-700" },
    { label: t.value.iGone, value: i.gone ?? 0, cls: "text-gray-500" }, { label: t.value.iBack, value: i.reactivated_30d ?? 0, cls: "text-indigo-700" },
  ];
});

// 1. AI search → paid box
const aiRows = computed(() => data.value?.ai_search ?? []);
const monthLabels = computed(() => aiRows.value.map((r) => monthLabel(r.month)));
const aiSeries = computed(() => [
  { name: t.value.searchersSeries, type: "column", data: aiRows.value.map((r) => r.searchers) },
  { name: t.value.searchPaidSeries, type: "line", data: aiRows.value.map((r) => pct(r.paid_box_after, r.searchers)) },
  { name: t.value.noSearchPaidSeries, type: "line", data: aiRows.value.map((r) => pct(r.signups_no_search_paid, r.signups_no_search)) },
]);
// the last 3 FINISHED months (this month has not had time to pay)
const ai = computed(() => {
  const rows = aiRows.value.slice(-4, -1);
  const s = sum(rows.map((r) => r.searchers)), n = sum(rows.map((r) => r.signups_no_search));
  return { searchers: s, noSearch: n, pctSearch: Math.round(pct(sum(rows.map((r) => r.paid_box_after)), s) ?? 0), pctNoSearch: Math.round(pct(sum(rows.map((r) => r.signups_no_search_paid)), n) ?? 0) };
});

// 2. order flow
const flowSeries = computed(() => {
  const rows = data.value?.order_flow?.months ?? [];
  return [
    { name: t.value.flowPackages, data: rows.map((r) => r.packages_days) },
    { name: t.value.flowPay, data: rows.map((r) => r.to_pay_days) },
  ];
});
const unpaid = computed(() => {
  const u = data.value?.order_flow?.unpaid ?? {};
  return [
    { key: "0_3", label: t.value.d03, bg: "bg-emerald-50", fg: "text-emerald-700" },
    { key: "3_7", label: t.value.d37, bg: "bg-amber-50", fg: "text-amber-700" },
    { key: "7_plus", label: t.value.d7, bg: "bg-rose-50", fg: "text-rose-700" },
  ].map((b) => ({ ...b, count: u[b.key]?.count ?? 0, amount: u[b.key]?.amount ?? 0 }));
});

// 3. returning customers
const repeatSeries = computed(() => {
  const rows = data.value?.repeat?.months ?? [];
  return [
    { name: t.value.firstBoxSeries, type: "column", data: rows.map((r) => r.first_boxes) },
    { name: t.value.secondSeries, type: "line", data: rows.map((r) => (r.complete ? pct(r.second_in_90d, r.first_boxes) : null)) },
    { name: t.value.runningSeries, type: "line", data: rows.map((r) => (r.complete ? null : pct(r.second_in_90d, r.first_boxes))) },
  ];
});
const boxesDist = computed(() => {
  const d = data.value?.repeat?.customers_by_boxes ?? {};
  const total = sum(Object.values(d));
  return [["1", "1"], ["2", "2"], ["3_plus", "3+"]].map(([key, label]) => ({ key, label, count: d[key] ?? 0, pct: Math.round(pct(d[key] ?? 0, total) ?? 0) }));
});

// 4. warehouse
const whRows = computed(() => data.value?.warehouse ?? []);
const weekLabels = computed(() => whRows.value.map((r) => new Date(`${r.week}T12:00:00`).toLocaleDateString("es-MX", { day: "numeric", month: "short" })));
const whSeries = computed(() => [
  { name: t.value.tj, type: "column", data: whRows.value.map((r) => r.tijuana) },
  { name: t.value.sd, type: "column", data: whRows.value.map((r) => r.san_diego) },
  { name: t.value.autoSeries, type: "line", data: whRows.value.map((r) => pct(r.auto, r.total)) },
]);
const wh = computed(() => {
  const rows = whRows.value.slice(-4);
  return { tj: sum(rows.map((r) => r.tijuana)), sd: sum(rows.map((r) => r.san_diego)), auto: Math.round(pct(sum(rows.map((r) => r.auto)), sum(rows.map((r) => r.total))) ?? 0) };
});
</script>
