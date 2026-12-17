<template>
  <div class="trend-chart">
    <div class="subject-strip st-scroll-x">
      <button
        type="button"
        class="sub-chip"
        :class="{ active: selectedSubjectId == null }"
        :style="chipStyle(null)"
        @click="pickSubject(null)"
      >
        <span class="chip-dot" :style="{ background: selectedSubjectId == null ? '#ffffff' : '#0a7aff' }"></span>
        <span>全科总分</span>
      </button>
      <button
        v-for="sub in subjects"
        :key="sub.id"
        type="button"
        class="sub-chip"
        :class="{ active: selectedSubjectId === sub.id }"
        :style="chipStyle(sub)"
        @click="pickSubject(sub.id)"
      >
        <span
          class="chip-dot"
          :style="{ background: selectedSubjectId === sub.id ? '#ffffff' : getSubjectTheme(sub.name).color }"
        ></span>
        <span>{{ sub.name }}</span>
      </button>
    </div>

    <div class="metric-switch" role="tablist">
      <button
        v-for="item in metricOptions"
        :key="item.value"
        type="button"
        class="metric-btn"
        :class="{ active: metric === item.value }"
        @click="metric = item.value"
      >
        {{ item.label }}
      </button>
    </div>

    <div v-if="metric === 'rank' && hasData" class="rank-legend">
      <span class="legend-item">
        <i class="legend-line" style="background: #2563eb;"></i>
        <span>班级排名</span>
      </span>
      <span class="legend-item">
        <i class="legend-line" style="background: #f59e0b;"></i>
        <span>年级/校排名</span>
      </span>
      <span class="legend-hint">越靠上名次越好</span>
    </div>

    <div v-show="hasData" ref="chartEl" class="chart-canvas"></div>
    <div v-if="!hasData" class="chart-empty">{{ emptyText }}</div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import echarts from '../utils/echarts.js';
import { getSubjectTheme, hexToRgba, TOTAL_THEME } from '../utils/subjectTheme.js';

const props = defineProps({
  subjects: {
    type: Array,
    default: () => []
  },
  trends: {
    type: Object,
    default: () => ({ total: [], by_subject: {} })
  },
  selectedSubjectId: {
    type: [Number, String],
    default: null
  }
});

const emit = defineEmits(['update:selectedSubjectId']);

const metricOptions = [
  { value: 'rank', label: '排名走势' },
  { value: 'score', label: '分数走势' },
  { value: 'rate', label: '得分率' }
];

const metric = ref('rank');
const chartEl = ref(null);
let chart = null;
let resizeObserver = null;

const activeSubject = computed(() => {
  if (props.selectedSubjectId == null) return null;
  return props.subjects.find((s) => s.id === props.selectedSubjectId) || null;
});

const activeTheme = computed(() => {
  return activeSubject.value ? getSubjectTheme(activeSubject.value.name) : TOTAL_THEME;
});

function chipStyle(sub) {
  const isActive = sub ? props.selectedSubjectId === sub.id : props.selectedSubjectId == null;
  const theme = sub ? getSubjectTheme(sub.name) : TOTAL_THEME;
  if (isActive) {
    return {
      background: theme.color,
      color: '#ffffff',
      borderColor: theme.color
    };
  }
  return {
    background: theme.bg,
    color: theme.text,
    borderColor: theme.border
  };
}

const activePoints = computed(() => {
  const t = props.trends || {};
  if (props.selectedSubjectId == null) {
    return Array.isArray(t.total) ? t.total : [];
  }
  const map = t.by_subject || {};
  const list = map[props.selectedSubjectId];
  return Array.isArray(list) ? list : [];
});

function toNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const hasRankData = computed(() =>
  activePoints.value.some((p) => toNum(p.class_rank) !== null || toNum(p.grade_rank) !== null)
);

const hasData = computed(() => {
  if (!activePoints.value.length) return false;
  if (metric.value === 'rank') return hasRankData.value;
  if (metric.value === 'score') return activePoints.value.some((p) => toNum(p.score) !== null);
  return activePoints.value.some((p) => toNum(p.rate) !== null);
});

const emptyText = computed(() => {
  if (!activePoints.value.length) {
    return props.selectedSubjectId == null ? '暂无全科总分趋势数据' : '该科目暂无成绩记录';
  }
  if (metric.value === 'rank') return '暂无班次/校次排名数据，可切换查看分数走势';
  return '暂无可展示的趋势数据';
});

function pickSubject(id) {
  emit('update:selectedSubjectId', id);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatXAxis(point) {
  const rawDate = String(point?.exam_date || '');
  const shortDate = rawDate.length >= 10 ? rawDate.slice(5, 10) : rawDate;
  const type = point?.exam_type ? `(${point.exam_type})` : '';
  if (shortDate && type) return `${shortDate}\n${type}`;
  if (shortDate) return shortDate;
  const title = String(point?.title || '');
  return title.length > 6 ? `${title.slice(0, 6)}...` : title;
}

function renderChart() {
  if (!chart) return;
  if (!hasData.value) {
    chart.clear();
    return;
  }

  const points = activePoints.value;
  const m = metric.value;
  const xLabels = points.map((p) => formatXAxis(p));

  if (m === 'rank') {
    const classRanks = points.map((p) => toNum(p.class_rank));
    const gradeRanks = points.map((p) => toNum(p.grade_rank));
    const allRanks = [...classRanks, ...gradeRanks].filter((v) => v !== null);
    const maxRank = allRanks.length ? Math.max(...allRanks) : 50;
    const yMax = Math.ceil((maxRank + 10) / 10) * 10;

    const option = {
      animationDuration: 260,
      grid: { left: 8, right: 18, top: 24, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: 'rgba(15, 23, 42, 0.92)',
        borderWidth: 0,
        textStyle: { color: '#ffffff', fontSize: 12 },
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const idx = list[0]?.dataIndex ?? 0;
          const p = points[idx] || {};
          const lines = [
            `<div style="font-weight:600;margin-bottom:3px;">${escapeHtml(p.title || '未命名考试')}</div>`,
            p.exam_date ? `<div style="color:#cbd5e1;font-size:11px;margin-bottom:4px;">${escapeHtml(p.exam_date)}</div>` : ''
          ];
          if (toNum(p.class_rank) !== null) {
            lines.push(`<div>班级排名：<b>第 ${p.class_rank} 名</b></div>`);
          }
          if (toNum(p.grade_rank) !== null) {
            lines.push(`<div>年级/校排名：<b>第 ${p.grade_rank} 名</b></div>`);
          }
          if (toNum(p.score) !== null) {
            lines.push(`<div style="color:#cbd5e1;margin-top:2px;">分数：${p.score}/${p.full_score ?? '-'}（${p.rate ?? '-'}%）</div>`);
          }
          return lines.filter(Boolean).join('');
        }
      },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        data: xLabels,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#64748b',
          fontSize: 11,
          lineHeight: 15,
          interval: 0
        }
      },
      yAxis: {
        type: 'value',
        inverse: true,
        min: 1,
        max: yMax,
        minInterval: 5,
        axisLabel: {
          color: '#64748b',
          fontSize: 11,
          formatter: (val) => (val <= 0 ? '' : `第${val}名`)
        },
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }
      },
      series: [
        {
          name: '班级排名',
          type: 'line',
          smooth: 0.25,
          connectNulls: true,
          symbol: 'circle',
          symbolSize: 8,
          data: classRanks,
          lineStyle: { width: 2.8, color: '#2563eb' },
          itemStyle: { color: '#ffffff', borderColor: '#2563eb', borderWidth: 2.5 },
          label: {
            show: true,
            position: 'top',
            distance: 6,
            color: '#1e3a8a',
            fontSize: 11,
            fontWeight: 600,
            formatter: ({ value }) => (value != null ? `班${value}` : '')
          }
        },
        {
          name: '年级/校排名',
          type: 'line',
          smooth: 0.25,
          connectNulls: true,
          symbol: 'circle',
          symbolSize: 8,
          data: gradeRanks,
          lineStyle: { width: 2.8, color: '#f59e0b' },
          itemStyle: { color: '#ffffff', borderColor: '#f59e0b', borderWidth: 2.5 },
          label: {
            show: true,
            position: 'bottom',
            distance: 6,
            color: '#92400e',
            fontSize: 11,
            fontWeight: 600,
            formatter: ({ value }) => (value != null ? `校${value}` : '')
          }
        }
      ]
    };

    chart.setOption(option, true);
    chart.resize();
    return;
  }

  // Score or Rate single-series view with subject theme color + direct data labels
  const isRate = m === 'rate';
  const theme = activeTheme.value;
  const data = points.map((p) => (isRate ? toNum(p.rate) : toNum(p.score)));

  const option = {
    animationDuration: 260,
    grid: { left: 8, right: 18, top: 28, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: 'rgba(15, 23, 42, 0.92)',
      borderWidth: 0,
      textStyle: { color: '#ffffff', fontSize: 12 },
      formatter: (params) => {
        const list = Array.isArray(params) ? params : [params];
        const idx = list[0]?.dataIndex ?? 0;
        const p = points[idx] || {};
        const lines = [
          `<div style="font-weight:600;margin-bottom:3px;">${escapeHtml(p.title || '未命名考试')}</div>`,
          p.exam_date ? `<div style="color:#cbd5e1;font-size:11px;margin-bottom:4px;">${escapeHtml(p.exam_date)}</div>` : ''
        ];
        if (toNum(p.score) !== null) {
          lines.push(`<div>分数：<b>${p.score}/${p.full_score ?? '-'}</b>（${p.rate ?? '-'}%）</div>`);
        }
        if (toNum(p.class_rank) !== null || toNum(p.grade_rank) !== null) {
          lines.push(
            `<div style="color:#cbd5e1;margin-top:2px;">班次 ${p.class_rank ? `第${p.class_rank}名` : '--'} · 校次 ${p.grade_rank ? `第${p.grade_rank}名` : '--'}</div>`
          );
        }
        return lines.filter(Boolean).join('');
      }
    },
    xAxis: {
      type: 'category',
      boundaryGap: true,
      data: xLabels,
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: {
        color: '#64748b',
        fontSize: 11,
        lineHeight: 15,
        interval: 0
      }
    },
    yAxis: {
      type: 'value',
      min: isRate ? (val) => Math.max(0, Math.floor((val.min - 10) / 10) * 10) : (val) => Math.max(0, Math.floor(val.min * 0.85)),
      max: isRate ? 100 : undefined,
      axisLabel: {
        color: '#64748b',
        fontSize: 11,
        formatter: isRate ? '{value}%' : '{value}'
      },
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }
    },
    series: [
      {
        name: isRate ? '得分率' : '分数',
        type: 'line',
        smooth: 0.25,
        connectNulls: true,
        symbol: 'circle',
        symbolSize: 8,
        data,
        lineStyle: { width: 2.8, color: theme.color },
        itemStyle: { color: '#ffffff', borderColor: theme.color, borderWidth: 2.5 },
        areaStyle: { color: hexToRgba(theme.color, 0.12) },
        label: {
          show: true,
          position: 'top',
          distance: 6,
          color: theme.text,
          fontSize: 11,
          fontWeight: 600,
          formatter: ({ value }) => {
            if (value == null) return '';
            return isRate ? `${value}%` : `${value}`;
          }
        }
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
  [activePoints, metric, activeTheme],
  async () => {
    await nextTick();
    renderChart();
  }
);

onMounted(() => {
  if (!hasRankData.value) {
    metric.value = 'rate';
  }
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
.trend-chart {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.subject-strip {
  padding: 2px 0;
}

.sub-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: var(--st-radius-full);
  border: 1px solid transparent;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s ease;
}

.chip-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.metric-switch {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 3px;
  border-radius: var(--st-radius-md);
  background: var(--st-bg-subtle);
}

.metric-btn {
  height: 30px;
  border: none;
  border-radius: var(--st-radius-sm);
  background: transparent;
  color: var(--st-text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s ease;
}

.metric-btn.active {
  background: #ffffff;
  color: var(--st-text-primary);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.rank-legend {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 4px;
  font-size: 11px;
  color: var(--st-text-secondary);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend-line {
  display: inline-block;
  width: 14px;
  height: 3px;
  border-radius: 2px;
}

.legend-hint {
  margin-left: auto;
  color: var(--st-text-muted);
}

.chart-canvas {
  width: 100%;
  height: 245px;
}

.chart-empty {
  height: 180px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--st-radius-md);
  background: var(--st-bg-subtle);
  color: var(--st-text-muted);
  font-size: 13px;
  text-align: center;
  padding: 0 16px;
}
</style>
