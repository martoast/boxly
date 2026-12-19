<template>
  <div class="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
    <div class="mb-6">
      <h1 class="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900">{{ t.title }}</h1>
      <p class="text-sm text-gray-500 mt-1">{{ t.subtitle }}</p>
    </div>

    <div v-if="!data" class="bg-white rounded-2xl border border-border p-12 text-center text-gray-400">
      {{ failed ? t.failed : t.loading }}
    </div>

    <div v-else class="space-y-8">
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
