<template>
  <div class="bg-white rounded-2xl shadow-sm border border-border p-4 sm:p-6 animate-fadeIn">
    <!-- on a phone the title takes the full width and the figures go below it, left-aligned and wrapping (iPhone, 2026-12-19) -->
    <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-1">
      <div class="min-w-0">
        <h3 class="text-base font-bold text-gray-900">{{ title }}</h3>
        <p v-if="subtitle" class="text-xs text-gray-400 mt-0.5">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.action" class="max-sm:[&_.text-right]:text-left max-sm:[&>div]:flex-wrap max-sm:[&>div]:gap-x-6 max-sm:[&>div]:gap-y-3"><slot name="action" /></div>
    </div>

    <ClientOnly>
      <apexchart :type="type" :height="height" :options="chartOptions" :series="series" />
      <template #fallback>
        <div class="flex items-center justify-center text-gray-300 text-sm" :style="{ height: height + 'px' }">
          Cargando gráfico...
        </div>
      </template>
    </ClientOnly>
  </div>
</template>

<script setup>
const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  type: { type: String, default: 'area' }, // area | line | bar
  series: { type: Array, required: true },
  categories: { type: Array, required: true },
  format: { type: String, default: 'number' }, // number | currency
  colors: { type: Array, default: () => ['#2E6BB7', '#ef4444', '#10b981', '#f59e0b'] },
  height: { type: Number, default: 320 },
  // two scales: series[0] money as bars on the left, series[1] a count as a line on the right (type="line"); any further series
  // share the right scale as dashed lines
  dual: { type: Boolean, default: false },
  leftFormat: { type: String, default: 'currency' }, // dual: currency | number
  rightFormat: { type: String, default: 'number' }, // dual: number | percent
  leftSeries: { type: Number, default: 1 }, // dual: how many series (bars) use the left scale
  // a labelled vertical line at one category (e.g. { x: 'Sep 2026', text: '…' })
  markX: { type: Object, default: null },
})
const rightName = computed(() => props.series[props.leftSeries]?.name)

const compactCurrency = (v) =>
  '$' + new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 }).format(v ?? 0)
const fullCurrency = (v) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(v ?? 0)
const compactNumber = (v) =>
  new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 }).format(v ?? 0)

const isCurrency = computed(() => props.format === 'currency')
const percent = (v) => `${Math.round(v ?? 0)}%`
const leftAxis = (v) => (props.leftFormat === 'currency' ? compactCurrency(v) : compactNumber(v))
const rightAxis = (v) => (props.rightFormat === 'percent' ? percent(v) : compactNumber(v))
const dualTip = (v, i) => (i < props.leftSeries ? (props.leftFormat === 'currency' ? fullCurrency(v) : compactNumber(v)) : rightAxis(v))

const chartOptions = computed(() => ({
  chart: {
    fontFamily: 'inherit',
    toolbar: { show: false },
    zoom: { enabled: false },
    animations: { enabled: true, easing: 'easeinout', speed: 600 },
    parentHeightOffset: 0,
  },
  colors: props.colors,
  dataLabels: { enabled: false },
  stroke: {
    curve: 'smooth',
    width: props.dual ? props.series.map((_, i) => (i < props.leftSeries ? 0 : i === props.leftSeries ? 3 : 2)) : props.type === 'bar' ? 0 : 3,
    dashArray: props.dual ? props.series.map((_, i) => (i > props.leftSeries ? 6 : 0)) : 0,
    lineCap: 'round',
  },
  annotations: props.markX
    ? { xaxis: [{ x: props.markX.x, borderColor: '#94a3b8', strokeDashArray: 4, label: { text: props.markX.text, orientation: 'horizontal', borderWidth: 0, style: { background: '#f1f5f9', color: '#475569', fontSize: '11px', fontWeight: 600 } } }] }
    : {},
  fill: props.type === 'area'
    ? {
        type: 'gradient',
        gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 95] },
      }
    : { opacity: props.type === 'bar' ? 0.9 : 1 },
  plotOptions: {
    bar: { borderRadius: 6, columnWidth: '55%', borderRadiusApplication: 'end' },
  },
  grid: {
    borderColor: '#eef2f7',
    strokeDashArray: 4,
    xaxis: { lines: { show: false } },
    padding: { left: 8, right: 8, top: 0 },
  },
  markers: { size: 0, hover: { size: 5 } },
  xaxis: {
    categories: props.categories,
    tickAmount: Math.min(props.categories.length, 12),
    axisBorder: { show: false },
    axisTicks: { show: false },
    tooltip: { enabled: false },
    labels: { style: { colors: '#94a3b8', fontSize: '11px' }, rotate: -45, rotateAlways: false, hideOverlappingLabels: true },
  },
  yaxis: props.dual
    ? props.series.map((s, i) => (i < props.leftSeries
        ? { seriesName: props.series[0].name, show: i === 0, labels: { style: { colors: '#94a3b8', fontSize: '11px' }, formatter: leftAxis } }
        : { seriesName: rightName.value, opposite: true, show: i === props.leftSeries, ...(props.rightFormat === 'percent' ? { min: 0, max: (m) => Math.min(100, Math.max(10, Math.ceil(m / 10) * 10)) } : {}), labels: { style: { colors: '#94a3b8', fontSize: '11px' }, formatter: rightAxis } }))
    : {
        labels: {
          style: { colors: '#94a3b8', fontSize: '11px' },
          formatter: (v) => (isCurrency.value ? compactCurrency(v) : compactNumber(v)),
        },
      },
  // phones: fewer month labels, slanted, and the legend under the chart
  responsive: [{ breakpoint: 640, options: {
    xaxis: { tickAmount: Math.min(props.categories.length, 6), labels: { rotate: -45, rotateAlways: true, hideOverlappingLabels: true, style: { fontSize: '10px' } } },
    legend: { position: 'bottom', horizontalAlign: 'left', fontSize: '11px' },
  } }],
  legend: {
    position: 'top',
    horizontalAlign: 'right',
    fontWeight: 600,
    labels: { colors: '#5a6474' },
    markers: { radius: 12 },
    itemMargin: { horizontal: 8 },
  },
  tooltip: {
    theme: 'light',
    shared: true,
    intersect: false,
    hideEmptySeries: true, // a series with no value that month (a dashed "running" line, months without ads) is left out, not "—"
    y: { formatter: (v, o) => (v == null ? '—' : props.dual ? dualTip(v, o?.seriesIndex) : isCurrency.value ? fullCurrency(v) : compactNumber(v)) },
  },
}))
</script>
