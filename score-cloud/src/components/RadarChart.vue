<template>
  <div class="radar-panel">
    <div v-show="hasChart" ref="chartEl" class="radar-canvas"></div>
    <div v-if="!hasChart" class="radar-empty">暂无科目数据</div>

    <div v-if="details.length" class="radar-grid">
      <button
        v-for="item in details"
        :key="item.subject_id"
        type="button"
        class="radar-cell"
        :class="{ active: item.subject_id === activeSubjectId }"
        :style="cellStyle(item)"
        @click="onPick(item.subject_id)"
      >
        <div class="cell-head">
          <span
            class="cell-badge"
            :style="{
              background: getSubjectTheme(item.subject_name).bg,
              color: getSubjectTheme(item.subject_name).text
            }"
          >
            {{ item.subject_name }}
          </span>
          <span
            class="cell-rate"
            :style="{ color: getSubjectTheme(item.subject_name).color }"
          >
            {{ item.rate != null ? `${item.rate}%` : '--' }}
          </span>
        </div>

        <div class="cell-score-row">
          <span class="cell-score-main">{{ item.score != null ? item.score : '--' }}</span>
          <span v-if="item.full_score != null" class="cell-score-full">/{{ item.full_score }}</span>
        </div>

        <div class="cell-ranks">
          <span class="rank-pill blue">班{{ item.class_rank != null ? item.class_rank : '--' }}</span>
          <span class="rank-pill amber">校{{ item.grade_rank != null ? item.grade_rank : '--' }}</span>
        </div>
      </button>
    </div>
    <div v-else class="radar-empty small">暂无各科最新成绩</div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import echarts from '../utils/echarts.js';
import { getSubjectTheme } from '../utils/subjectTheme.js';

const props = defineProps({
  radar: {
    type: Object,
    default: () => ({ indicators: [], values: [], details: [] })
  },
  activeSubjectId: {
    type: [Number, String],
    default: null
  }
});

const emit = defineEmits(['select']);

const chartEl = ref(null);
let chart = null;
let resizeObserver = null;

const indicators = computed(() =>
  (props.radar?.indicators || []).map((item) => ({
    name: item.name,
    max: item.max ?? 100
  }))
);

const values = computed(() =>
  (props.radar?.values || []).map((v) => {
    const num = Number(v);
    return Number.isFinite(num) ? num : 0;
  })
);

const details = computed(() => props.radar?.details || []);
const hasChart = computed(() => indicators.value.length > 0);

function cellStyle(item) {
  const theme = getSubjectTheme(item.subject_name);
  const isActive = item.subject_id === props.activeSubjectId;
  return {
    borderLeftColor: theme.color,
    borderColor: isActive ? theme.color : undefined,
    background: isActive ? theme.bg : '#ffffff'
  };
}

function onPick(subjectId) {
  emit('select', subjectId);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderChart() {
  if (!chart) return;
  if (!hasChart.value) {
    chart.clear();
    return;
  }
  const option = {
    animationDuration: 260,
    tooltip: {
      trigger: 'item',
      confine: true,
      backgroundColor: 'rgba(15, 23, 42, 0.92)',
      borderWidth: 0,
      textStyle: { color: '#ffffff', fontSize: 12 },
      formatter: () => {
        const lines = indicators.value.map((ind, i) => {
          return `${escapeHtml(ind.name)}：<b>${values.value[i] ?? 0}%</b>`;
        });
        return `<div style="font-weight:600;margin-bottom:3px;">各科最新得分率</div><div>${lines.join('<br/>')}</div>`;
      }
    },
    radar: {
      indicator: indicators.value.map((ind, i) => ({
        ...ind,
        name: `${ind.name} ${values.value[i] ?? 0}%`
      })),
      radius: '62%',
      splitNumber: 4,
      axisName: { color: '#334155', fontSize: 11, fontWeight: 500 },
      splitLine: { lineStyle: { color: '#e2e8f0' } },
      splitArea: { areaStyle: { color: ['#f8fafc', '#ffffff'] } },
      axisLine: { lineStyle: { color: '#e2e8f0' } }
    },
    series: [
      {
        type: 'radar',
        data: [
          {
            value: values.value,
            name: '最新得分率',
            areaStyle: { color: 'rgba(37, 99, 235, 0.16)' },
            lineStyle: { color: '#2563eb', width: 2.2 },
            itemStyle: { color: '#2563eb' }
          }
        ]
      }
    ]
  };
  chart.setOption(option, true);
  chart.resize();
}

function handleResize() {
  if (chart) chart.resize();
}

watch(
  [indicators, values],
  async () => {
    await nextTick();
    renderChart();
  },
  { deep: true }
);

onMounted(() => {
  if (chartEl.value) {
    chart = echarts.init(chartEl.value);
    window.addEventListener('resize', handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(chartEl.value);
    }
    renderChart();
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (chart) {
    chart.dispose();
    chart = null;
  }
});
</script>

<style scoped>
.radar-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.radar-canvas {
  width: 100%;
  height: 230px;
}

.radar-empty {
  height: 160px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--st-radius-md);
  background: var(--st-bg-subtle);
  color: var(--st-text-muted);
  font-size: 13px;
}

.radar-empty.small {
  height: 72px;
}

.radar-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.radar-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 11px;
  border-radius: var(--st-radius-md);
  border: 1px solid var(--st-border);
  border-left-width: 3.5px;
  background: #ffffff;
  text-align: left;
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.15s ease, background 0.15s ease;
  font-family: inherit;
  font-variant-numeric: tabular-nums;
}

.radar-cell.active {
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
}

.cell-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.cell-badge {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
}

.cell-rate {
  font-size: 13px;
  font-weight: 700;
}

.cell-score-row {
  display: flex;
  align-items: baseline;
  gap: 2px;
}

.cell-score-main {
  font-size: 18px;
  font-weight: 700;
  color: var(--st-text-primary);
  line-height: 1.2;
}

.cell-score-full {
  font-size: 12px;
  color: var(--st-text-muted);
}

.cell-ranks {
  display: flex;
  align-items: center;
  gap: 6px;
}

.rank-pill {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 600;
}

.rank-pill.blue {
  background: #eff6ff;
  color: #1d4ed8;
}

.rank-pill.amber {
  background: #fffbeb;
  color: #b45309;
}
</style>
