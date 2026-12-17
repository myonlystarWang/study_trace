<template>
  <div class="dash-page">
    <van-pull-refresh v-model="pullRefreshing" success-text="已更新" @refresh="onPullRefresh">
      <div class="dash-inner">
        <header class="topbar">
          <div class="topbar-main">
            <div class="brand">
              <div class="student-name">{{ studentName }}</div>
              <div class="brand-sub">已记录 {{ exams.length }} 场考试</div>
            </div>
            <div class="topbar-actions">
              <button type="button" class="nav-btn" @click="manualRefresh">刷新</button>
              <button v-if="mode === 'edit'" type="button" class="nav-btn primary" @click="showShare = true">
                分享/设置
              </button>
              <template v-else>
                <span class="readonly-tag">只读分享</span>
                <button type="button" class="nav-btn" @click="emit('request-login')">家人登录</button>
              </template>
            </div>
          </div>
        </header>

        <div v-if="showDefaultPinTip" class="pin-tip">
          <div class="pin-tip-text">当前仍在使用默认编辑口令，建议在设置中改为家人专属口令。</div>
          <div class="pin-tip-actions">
            <button type="button" class="tip-btn primary" @click="openShareFromTip">去修改</button>
            <button type="button" class="tip-btn" @click="tipDismissed = true">关闭</button>
          </div>
        </div>

        <section class="st-card overview-card">
          <template v-if="latestExam">
            <div class="overview-top">
              <div class="overview-meta-left">
                <span class="type-tag">{{ latestExam.exam_type }}</span>
                <span class="latest-date">{{ latestExam.exam_date }}</span>
              </div>
              <span class="overview-progress">已录 {{ latestExam.scores?.length || 0 }}/{{ subjects.length }} 科</span>
            </div>

            <div class="latest-title">{{ latestExam.title }}</div>

            <div class="overview-hero">
              <div class="hero-score-block">
                <span class="hero-score-num">{{ latestExam.total_score != null ? latestExam.total_score : '--' }}</span>
                <span v-if="latestExam.total_full_score != null" class="hero-score-full">/{{ latestExam.total_full_score }}</span>
                <span v-if="latestExam.rate != null" class="hero-rate-pill">{{ latestExam.rate }}%</span>
              </div>
              <div class="hero-rank-group">
                <span class="hero-rank-pill blue">
                  班次 <b>{{ latestRankInfo.classRank != null ? `第${latestRankInfo.classRank}名` : '--' }}</b>
                </span>
                <span class="hero-rank-pill amber">
                  校次 <b>{{ latestRankInfo.gradeRank != null ? `第${latestRankInfo.gradeRank}名` : '--' }}</b>
                </span>
              </div>
            </div>

            <div v-if="latestRankInfo.fromSingleSubject" class="hero-hint">
              当前仅录 {{ latestRankInfo.subjectName }} 1 科，上方排名为该科单科名次
            </div>
          </template>
          <div v-else class="empty-tip">
            {{ mode === 'edit' ? '还没有考试记录，点击右下角「+ 记成绩」开始记录' : '还没有考试记录' }}
          </div>
        </section>

        <section v-if="weakSubjects.length" class="st-card weak-card">
          <div class="card-title-row">
            <div class="card-title">重点关注</div>
            <div class="weak-count">{{ weakSubjects.length }} 科</div>
          </div>
          <div class="weak-list">
            <button
              v-for="item in weakSubjects"
              :key="item.subject_id"
              type="button"
              class="weak-item"
              :style="{
                borderLeftColor: getSubjectTheme(item.subject_name).color,
                background: getSubjectTheme(item.subject_name).bg
              }"
              @click="focusSubjectTrend(item.subject_id)"
            >
              <span class="weak-name" :style="{ color: getSubjectTheme(item.subject_name).text }">
                {{ item.subject_name }}
              </span>
              <span class="weak-reason">{{ item.reason }}</span>
            </button>
          </div>
        </section>

        <section ref="trendSectionEl" class="st-card">
          <div class="card-title-row">
            <div class="card-title">成绩与排名走势</div>
            <div class="card-sub">{{ trendHeaderSub }}</div>
          </div>
          <TrendChart
            :subjects="subjects"
            :trends="trends"
            :selected-subject-id="selectedSubjectId"
            @update:selected-subject-id="selectedSubjectId = $event"
          />
        </section>

        <section class="st-card">
          <div class="card-title-row">
            <div class="card-title">各科最新水平</div>
            <div class="card-sub">点科目看走势</div>
          </div>
          <RadarChart
            :radar="radar"
            :active-subject-id="selectedSubjectId"
            @select="focusSubjectTrend"
          />
        </section>

        <section class="st-card exams-card">
          <div class="card-title-row">
            <div class="card-title">历次考试</div>
            <div class="card-sub">共 {{ exams.length }} 场</div>
          </div>
          <div v-if="!exams.length" class="empty-tip">暂无考试记录</div>

          <div
            v-for="exam in exams"
            :key="exam.id"
            class="exam-item"
            @click="openDetail(exam)"
          >
            <div class="exam-head">
              <div class="exam-head-left">
                <div class="exam-title-line">
                  <span class="exam-title">{{ exam.title }}</span>
                  <span class="type-tag">{{ exam.exam_type }}</span>
                </div>
                <div class="exam-date">{{ exam.exam_date }}</div>
              </div>
              <button
                v-if="mode === 'edit'"
                type="button"
                class="quick-add-btn"
                @click.stop="openQuickAdd(exam)"
              >
                补录
              </button>
            </div>

            <div class="exam-summary-bar">
              <div class="summary-score">
                <span class="summary-score-val">{{ exam.total_score != null ? exam.total_score : '--' }}</span>
                <span v-if="exam.total_full_score != null" class="summary-score-full">/{{ exam.total_full_score }}</span>
                <span v-if="exam.rate != null" class="summary-rate">{{ exam.rate }}%</span>
              </div>
              <div class="summary-badges">
                <span v-if="exam.class_rank != null" class="sum-pill blue">班{{ exam.class_rank }}</span>
                <span v-if="exam.grade_rank != null" class="sum-pill amber">校{{ exam.grade_rank }}</span>
                <span class="sum-pill neutral">{{ exam.scores?.length || 0 }}/{{ subjects.length }}科</span>
              </div>
            </div>

            <div v-if="exam.scores && exam.scores.length" class="subject-grid">
              <div
                v-for="s in exam.scores"
                :key="s.id || s.subject_id"
                class="sub-score-card"
                :style="subScoreCardStyle(s.subject_name)"
              >
                <div class="sub-card-top">
                  <span class="sub-card-name" :style="{ color: getSubjectTheme(s.subject_name).text }">
                    {{ s.subject_name }}
                  </span>
                  <span v-if="s.is_absent" class="sub-card-absent">缺考</span>
                  <span v-else class="sub-card-score">
                    <b>{{ s.score }}</b>
                    <small>/{{ s.full_score }}</small>
                  </span>
                </div>
                <div class="sub-card-bottom">
                  <template v-if="!s.is_absent && (s.class_rank != null || s.grade_rank != null)">
                    <span v-if="s.class_rank != null" class="sub-rank blue">班{{ s.class_rank }}</span>
                    <span v-if="s.grade_rank != null" class="sub-rank amber">校{{ s.grade_rank }}</span>
                  </template>
                  <span v-else-if="!s.is_absent && s.rate != null" class="sub-rank neutral">
                    得分率 {{ s.rate }}%
                  </span>
                  <span v-else class="sub-rank neutral">--</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </van-pull-refresh>

    <button v-if="mode === 'edit'" type="button" class="fab" @click="openNewExam">+ 记成绩</button>

    <ExamDetailSheet
      v-model:show="showDetail"
      :exam="activeDetailExam"
      :subjects="subjects"
      :can-edit="mode === 'edit'"
      :auto-quick-add="detailQuickAdd"
      @edit="handleDetailEdit"
      @deleted="handleDetailDeleted"
      @refresh="triggerRefresh"
    />

    <ExamFormSheet
      v-model:show="showForm"
      :subjects="subjects"
      :exam="editingExam"
      @saved="triggerRefresh"
    />

    <ShareManageSheet
      v-model:show="showShare"
      :subjects="subjects"
      @refresh="triggerRefresh"
      @logout="handleLogout"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { showToast } from 'vant';
import TrendChart from '../components/TrendChart.vue';
import RadarChart from '../components/RadarChart.vue';
import ExamFormSheet from '../components/ExamFormSheet.vue';
import ExamDetailSheet from '../components/ExamDetailSheet.vue';
import ShareManageSheet from '../components/ShareManageSheet.vue';
import { getSubjectTheme } from '../utils/subjectTheme.js';

const props = defineProps({
  data: {
    type: Object,
    required: true
  }
});

const emit = defineEmits(['refresh', 'request-login', 'logout']);

const selectedSubjectId = ref(null);
const trendSectionEl = ref(null);
const pullRefreshing = ref(false);
const tipDismissed = ref(false);
const showShare = ref(false);
const showForm = ref(false);
const editingExam = ref(null);
const showDetail = ref(false);
const detailExamId = ref(null);
const detailQuickAdd = ref(false);

const mode = computed(() => props.data?.mode || 'readonly');
const studentName = computed(() => props.data?.student_name || '成长成绩单');
const subjects = computed(() => props.data?.subjects || []);
const trends = computed(() => props.data?.trends || { total: [], by_subject: {} });
const radar = computed(() => props.data?.radar || { indicators: [], values: [], details: [] });
const weakSubjects = computed(() => props.data?.weak_subjects || []);

const exams = computed(() => {
  const list = [...(props.data?.exams || [])];
  list.sort((a, b) => {
    const da = a.exam_date || '';
    const db = b.exam_date || '';
    if (da !== db) return db.localeCompare(da);
    return (b.id || 0) - (a.id || 0);
  });
  return list;
});

const latestExam = computed(() => exams.value[0] || null);

const latestRankInfo = computed(() => {
  const ex = latestExam.value;
  if (!ex) return { classRank: null, gradeRank: null, fromSingleSubject: false, subjectName: '' };
  if (ex.class_rank != null || ex.grade_rank != null) {
    return { classRank: ex.class_rank, gradeRank: ex.grade_rank, fromSingleSubject: false, subjectName: '' };
  }
  if (ex.scores && ex.scores.length === 1) {
    const only = ex.scores[0];
    return {
      classRank: only.class_rank,
      gradeRank: only.grade_rank,
      fromSingleSubject: only.class_rank != null || only.grade_rank != null,
      subjectName: only.subject_name
    };
  }
  return { classRank: null, gradeRank: null, fromSingleSubject: false, subjectName: '' };
});

const trendHeaderSub = computed(() => {
  if (selectedSubjectId.value == null) return '全科总分';
  const hit = subjects.value.find((s) => s.id === selectedSubjectId.value);
  return hit ? `${hit.name} 单科` : '单科走势';
});

const activeDetailExam = computed(() => {
  if (detailExamId.value == null) return null;
  return exams.value.find((e) => e.id === detailExamId.value) || null;
});

const showDefaultPinTip = computed(
  () => mode.value === 'edit' && Boolean(props.data?.has_default_pin) && !tipDismissed.value
);

watch(
  () => props.data,
  () => {
    if (selectedSubjectId.value != null) {
      const exists = subjects.value.some((s) => s.id === selectedSubjectId.value);
      if (!exists) selectedSubjectId.value = null;
    }
  }
);

function subScoreCardStyle(subjectName) {
  const theme = getSubjectTheme(subjectName);
  return {
    background: theme.bg,
    borderColor: theme.border,
    borderLeftColor: theme.color
  };
}

function focusSubjectTrend(subjectId) {
  selectedSubjectId.value = subjectId;
  if (trendSectionEl.value && typeof trendSectionEl.value.scrollIntoView === 'function') {
    trendSectionEl.value.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function onPullRefresh() {
  emit('refresh', () => {
    pullRefreshing.value = false;
  });
}

function manualRefresh() {
  emit('refresh', () => {
    showToast('数据已更新');
  });
}

function triggerRefresh() {
  emit('refresh');
}

function openDetail(exam) {
  detailExamId.value = exam.id;
  detailQuickAdd.value = false;
  showDetail.value = true;
}

function openQuickAdd(exam) {
  detailExamId.value = exam.id;
  detailQuickAdd.value = true;
  showDetail.value = true;
}

function handleDetailEdit(exam) {
  showDetail.value = false;
  editingExam.value = exam;
  showForm.value = true;
}

function handleDetailDeleted() {
  showDetail.value = false;
  detailExamId.value = null;
}

function openNewExam() {
  editingExam.value = null;
  showForm.value = true;
}

function openShareFromTip() {
  tipDismissed.value = true;
  showShare.value = true;
}

function handleLogout() {
  showShare.value = false;
  emit('logout');
}
</script>

<style scoped>
.dash-page {
  min-height: 100vh;
  background: var(--st-bg-page);
  font-variant-numeric: tabular-nums;
}

.dash-inner {
  max-width: 720px;
  margin: 0 auto;
  padding: 0 12px 96px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 10;
  margin: 0 -12px;
  padding: 12px 12px 10px;
  background: rgba(245, 245, 247, 0.92);
  backdrop-filter: blur(8px);
}

.topbar-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.brand {
  min-width: 0;
}

.student-name {
  font-size: 18px;
  font-weight: 700;
  color: var(--st-text-primary);
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.brand-sub {
  font-size: 11px;
  color: var(--st-text-muted);
  margin-top: 2px;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.nav-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: var(--st-radius-full);
  border: 1px solid var(--st-border);
  background: #ffffff;
  color: var(--st-text-regular);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  font-family: inherit;
}

.nav-btn.primary {
  background: var(--st-primary);
  border-color: var(--st-primary);
  color: #ffffff;
}

.readonly-tag {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 9px;
  border-radius: var(--st-radius-full);
  background: var(--st-primary-light);
  color: var(--st-primary);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.pin-tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--st-radius-md);
  background: var(--st-warning-light);
  border: 1px solid #fde68a;
  color: #92400e;
  font-size: 12px;
}

.pin-tip-text {
  flex: 1;
  line-height: 1.45;
}

.pin-tip-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.tip-btn {
  height: 26px;
  padding: 0 9px;
  border-radius: var(--st-radius-sm);
  border: 1px solid #f59e0b;
  background: #ffffff;
  color: #92400e;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}

.tip-btn.primary {
  background: #f59e0b;
  color: #ffffff;
}

.card-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.card-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--st-text-primary);
}

.card-sub {
  font-size: 12px;
  color: var(--st-text-muted);
}

/* Overview Hero Card */
.overview-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.overview-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.overview-meta-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.latest-date {
  font-size: 12px;
  color: var(--st-text-muted);
}

.overview-progress {
  font-size: 12px;
  font-weight: 600;
  color: var(--st-text-secondary);
}

.latest-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--st-text-primary);
  line-height: 1.35;
}

.overview-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px;
  border-radius: var(--st-radius-md);
  background: linear-gradient(135deg, #f8fbff 0%, #f1f5f9 100%);
  border: 1px solid #e2e8f0;
}

.hero-score-block {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.hero-score-num {
  font-size: 28px;
  font-weight: 800;
  color: var(--st-text-primary);
  line-height: 1.1;
}

.hero-score-full {
  font-size: 14px;
  font-weight: 500;
  color: var(--st-text-muted);
}

.hero-rate-pill {
  margin-left: 6px;
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: var(--st-radius-full);
  background: #dbeafe;
  color: #1d4ed8;
  font-size: 12px;
  font-weight: 700;
}

.hero-rank-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hero-rank-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 12px;
}

.hero-rank-pill b {
  font-weight: 700;
}

.hero-rank-pill.blue {
  background: #eff6ff;
  color: #1d4ed8;
}

.hero-rank-pill.amber {
  background: #fffbeb;
  color: #b45309;
}

.hero-hint {
  font-size: 11px;
  color: var(--st-text-muted);
}

/* Weak subjects */
.weak-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--st-danger);
}

.weak-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.weak-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 11px;
  border-radius: var(--st-radius-md);
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-left-width: 3.5px;
  text-align: left;
  cursor: pointer;
  font-family: inherit;
}

.weak-name {
  font-size: 13px;
  font-weight: 700;
}

.weak-reason {
  font-size: 12px;
  color: var(--st-text-regular);
  line-height: 1.4;
}

/* Exams list */
.exams-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.exams-card .card-title-row {
  margin-bottom: 0;
}

.exam-item {
  padding: 13px;
  border-radius: var(--st-radius-md);
  border: 1px solid #e2e8f0;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
}

.exam-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.exam-head-left {
  min-width: 0;
  flex: 1;
}

.exam-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.exam-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--st-text-primary);
  line-height: 1.35;
}

.type-tag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  background: var(--st-primary-light);
  color: var(--st-primary);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.exam-date {
  margin-top: 2px;
  font-size: 12px;
  color: var(--st-text-muted);
}

.quick-add-btn {
  height: 28px;
  padding: 0 11px;
  border-radius: var(--st-radius-full);
  border: 1px solid #bfdbfe;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  font-family: inherit;
}

/* Non-truncating summary bar */
.exam-summary-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 11px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #f1f5f9;
}

.summary-score {
  display: flex;
  align-items: baseline;
  gap: 2px;
}

.summary-score-val {
  font-size: 20px;
  font-weight: 800;
  color: var(--st-text-primary);
  line-height: 1.1;
}

.summary-score-full {
  font-size: 12px;
  color: var(--st-text-muted);
}

.summary-rate {
  margin-left: 6px;
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--st-radius-full);
  background: #dbeafe;
  color: #1d4ed8;
  font-size: 11px;
  font-weight: 700;
}

.summary-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sum-pill {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
}

.sum-pill.blue {
  background: #eff6ff;
  color: #1d4ed8;
}

.sum-pill.amber {
  background: #fffbeb;
  color: #b45309;
}

.sum-pill.neutral {
  background: #e2e8f0;
  color: #334155;
}

/* Subject color-coded 2-col micro cards */
.subject-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.sub-score-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid transparent;
  border-left-width: 3px;
}

.sub-card-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px;
}

.sub-card-name {
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.sub-card-score {
  display: inline-flex;
  align-items: baseline;
  gap: 1px;
  color: var(--st-text-primary);
}

.sub-card-score b {
  font-size: 15px;
  font-weight: 800;
}

.sub-card-score small {
  font-size: 11px;
  color: var(--st-text-muted);
}

.sub-card-absent {
  font-size: 12px;
  color: var(--st-danger);
  font-weight: 600;
}

.sub-card-bottom {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sub-rank {
  font-size: 11px;
  font-weight: 600;
}

.sub-rank.blue {
  color: #1d4ed8;
}

.sub-rank.amber {
  color: #b45309;
}

.sub-rank.neutral {
  color: var(--st-text-muted);
}

.empty-tip {
  padding: 24px 12px;
  text-align: center;
  color: var(--st-text-muted);
  font-size: 13px;
}

.fab {
  position: fixed;
  right: 16px;
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  z-index: 20;
  height: 44px;
  padding: 0 18px;
  border: none;
  border-radius: var(--st-radius-full);
  background: var(--st-primary);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  box-shadow: var(--st-shadow-float);
  cursor: pointer;
  font-family: inherit;
}
</style>
