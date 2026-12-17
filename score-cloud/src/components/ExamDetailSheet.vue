<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    :style="{ height: '88vh' }"
    @update:show="onPopupUpdate"
  >
    <div v-if="exam" class="detail-wrap">
      <div class="detail-header">
        <div class="detail-head-text">
          <div class="detail-title">{{ exam.title }}</div>
          <div class="detail-sub">
            <span class="type-tag">{{ exam.exam_type }}</span>
            <span>{{ exam.exam_date }}</span>
          </div>
        </div>
        <button type="button" class="sheet-close" @click="close">关闭</button>
      </div>

      <div class="detail-body">
        <div class="summary-card st-card">
          <div class="summary-item">
            <span class="summary-label">总分</span>
            <span class="summary-value">{{ scoreText }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">得分率</span>
            <span class="summary-value">{{ exam.rate != null ? `${exam.rate}%` : '暂无' }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">总分班次</span>
            <span class="summary-value">{{ exam.class_rank != null ? `第 ${exam.class_rank} 名` : '未记录' }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">总分校次</span>
            <span class="summary-value">{{ exam.grade_rank != null ? `第 ${exam.grade_rank} 名` : '未记录' }}</span>
          </div>
        </div>

        <div v-if="exam.remarks" class="remarks-card">备注：{{ exam.remarks }}</div>

        <div v-if="canEdit && quickOpen" class="quick-card">
          <div class="quick-head">
            <div class="quick-title">单科补录 / 更新</div>
            <button type="button" class="quick-close" @click="quickOpen = false">收起</button>
          </div>
          <div class="quick-subjects st-scroll-x">
            <button
              v-for="sub in subjects"
              :key="sub.id"
              type="button"
              class="st-chip"
              :class="{ active: quick.subject_id === sub.id }"
              @click="selectQuickSubject(sub.id)"
            >
              {{ sub.name }}
            </button>
          </div>
          <div class="quick-grid">
            <div class="mini-field">
              <span class="mini-label">分数</span>
              <input
                v-model="quick.score"
                class="field-input"
                type="text"
                inputmode="decimal"
                :disabled="quick.is_absent"
                placeholder="得分"
              />
            </div>
            <div class="mini-field">
              <span class="mini-label">满分</span>
              <input v-model="quick.full_score" class="field-input" type="text" inputmode="decimal" placeholder="满分" />
            </div>
            <div class="mini-field">
              <span class="mini-label">班次</span>
              <input v-model="quick.class_rank" class="field-input" type="text" inputmode="numeric" placeholder="班次" />
            </div>
            <div class="mini-field">
              <span class="mini-label">校次</span>
              <input v-model="quick.grade_rank" class="field-input" type="text" inputmode="numeric" placeholder="校次" />
            </div>
          </div>
          <div class="quick-tools">
            <label class="absent-label">
              <input v-model="quick.is_absent" type="checkbox" />
              <span>缺考</span>
            </label>
            <input ref="ocrInput" type="file" accept="image/*" class="hidden-file" @change="onOcrFileChange" />
            <button type="button" class="mini-btn" :disabled="ocrLoading" @click="triggerOcr">
              {{ ocrLoading ? '识别中...' : '上传单科截图识图' }}
            </button>
          </div>
          <div v-if="quickMessage" class="quick-message">{{ quickMessage }}</div>
          <div class="quick-actions">
            <van-button size="small" plain round @click="quickOpen = false">取消</van-button>
            <van-button size="small" type="primary" round :loading="quickSaving" loading-text="保存中" @click="submitQuick">
              保存单科
            </van-button>
          </div>
        </div>

        <div class="table-card st-card">
          <div class="table-title">各科成绩明细</div>
          <div v-if="scores.length" class="score-table">
            <div class="score-row score-head">
              <span>科目</span>
              <span>得分/满分</span>
              <span>得分率</span>
              <span>班次</span>
              <span>校次</span>
            </div>
            <div v-for="s in scores" :key="s.id || s.subject_id" class="score-row">
              <span class="cell-subject">{{ s.subject_name }}</span>
              <span>{{ s.is_absent ? '缺考' : `${s.score}/${s.full_score}` }}</span>
              <span>{{ !s.is_absent && s.rate != null ? `${s.rate}%` : '--' }}</span>
              <span>{{ s.class_rank != null ? s.class_rank : '--' }}</span>
              <span>{{ s.grade_rank != null ? s.grade_rank : '--' }}</span>
            </div>
          </div>
          <div v-else class="empty-tip">本场考试尚未录入单科成绩</div>
        </div>
        <div class="bottom-space"></div>
      </div>

      <div v-if="canEdit" class="detail-footer">
        <van-button size="small" type="primary" round @click="openQuick">单科补录</van-button>
        <van-button size="small" plain type="primary" round @click="emit('edit', exam)">编辑整场</van-button>
        <van-button size="small" plain type="danger" round :loading="deleting" loading-text="删除中" @click="handleDelete">
          删除考试
        </van-button>
      </div>
    </div>
  </van-popup>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue';
import { showToast, showConfirmDialog } from 'vant';
import { api } from '../api/client.js';

const props = defineProps({
  show: {
    type: Boolean,
    default: false
  },
  exam: {
    type: Object,
    default: null
  },
  subjects: {
    type: Array,
    default: () => []
  },
  canEdit: {
    type: Boolean,
    default: false
  },
  autoQuickAdd: {
    type: Boolean,
    default: false
  }
});

const emit = defineEmits(['update:show', 'refresh', 'edit', 'deleted']);

const quickOpen = ref(false);
const quickSaving = ref(false);
const deleting = ref(false);
const ocrLoading = ref(false);
const quickMessage = ref('');
const ocrInput = ref(null);

const quick = reactive({
  subject_id: null,
  score: '',
  full_score: '',
  class_rank: '',
  grade_rank: '',
  is_absent: false
});

const scores = computed(() => props.exam?.scores || []);
const scoreText = computed(() => {
  if (!props.exam || props.exam.total_score == null) return '暂无总分';
  return `${props.exam.total_score}/${props.exam.total_full_score ?? '-'}`;
});

function onPopupUpdate(val) {
  emit('update:show', val);
}

function close() {
  emit('update:show', false);
}

function resetQuick() {
  const first = (props.subjects || [])[0];
  quick.subject_id = first ? first.id : null;
  quick.score = '';
  quick.full_score = first ? String(first.full_score ?? 100) : '100';
  quick.class_rank = '';
  quick.grade_rank = '';
  quick.is_absent = false;
  quickMessage.value = '';
}

function selectQuickSubject(id) {
  quick.subject_id = id;
  const existing = (props.exam?.scores || []).find((s) => s.subject_id === id);
  const sub = (props.subjects || []).find((s) => s.id === id);
  quick.score = existing && !existing.is_absent && existing.score != null ? String(existing.score) : '';
  quick.full_score = String(existing?.full_score ?? sub?.full_score ?? 100);
  quick.class_rank = existing?.class_rank != null ? String(existing.class_rank) : '';
  quick.grade_rank = existing?.grade_rank != null ? String(existing.grade_rank) : '';
  quick.is_absent = Boolean(existing?.is_absent);
  quickMessage.value = '';
}

function openQuick() {
  quickOpen.value = true;
  const current = quick.subject_id ?? (props.subjects || [])[0]?.id ?? null;
  if (current != null) selectQuickSubject(current);
  else resetQuick();
}

watch(
  () => [props.show, props.exam?.id, props.autoQuickAdd],
  () => {
    if (props.show) {
      if (props.autoQuickAdd) {
        quickOpen.value = true;
        const first = (props.subjects || [])[0];
        if (first) selectQuickSubject(first.id);
        else resetQuick();
      } else {
        quickOpen.value = false;
        resetQuick();
      }
      quickSaving.value = false;
      ocrLoading.value = false;
    }
  },
  { immediate: true }
);

function toNullableInt(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function toNullableNumber(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function triggerOcr() {
  if (ocrInput.value) ocrInput.value.click();
}

function fileToCompressedDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('未选择图片'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const raw = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('图片格式不支持'));
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(raw);
          return;
        }
        const maxSide = 1280;
        if (w > maxSide || h > maxSide) {
          const scale = maxSide / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(raw);
        }
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

async function onOcrFileChange(event) {
  const input = event.target;
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (file.type && !file.type.startsWith('image/')) {
    showToast('请选择图片文件');
    return;
  }
  const subject = (props.subjects || []).find((s) => s.id === quick.subject_id);
  ocrLoading.value = true;
  quickMessage.value = '';
  try {
    const dataUrl = await fileToCompressedDataUrl(file);
    const res = await api.recognizeScreenshot(dataUrl);
    if (res && res.ok === false) {
      const msg = res.error || '识别失败';
      quickMessage.value = msg;
      showToast(msg);
      return;
    }
    const data = res?.data || res || {};
    const items = Array.isArray(data.items) ? data.items : [];
    let target = null;
    if (subject) {
      target =
        items.find((it) => String(it.subject_name || '').trim() === subject.name) ||
        items.find(
          (it) =>
            String(it.subject_name || '').trim() &&
            (String(it.subject_name).includes(subject.name) || subject.name.includes(String(it.subject_name)))
        ) ||
        null;
    }
    if (!target && items.length === 1) target = items[0];
    if (target) {
      if (target.is_absent) {
        quick.is_absent = true;
        quick.score = '';
        quickMessage.value = '识别为缺考，已勾选缺考';
      } else if (target.score != null && target.score !== '') {
        quick.score = String(target.score);
        quick.is_absent = false;
      }
      if (target.full_score != null && target.full_score !== '') quick.full_score = String(target.full_score);
      if (target.class_rank != null && target.class_rank !== '') quick.class_rank = String(target.class_rank);
      if (target.grade_rank != null && target.grade_rank !== '') quick.grade_rank = String(target.grade_rank);
      quickMessage.value = `已识别${subject ? subject.name : '单科'}成绩`;
      showToast(quickMessage.value);
      return;
    }
    if (data.single_score != null && data.single_score !== '') {
      quick.score = String(data.single_score);
      quick.is_absent = false;
      if (data.class_rank != null && data.class_rank !== '') quick.class_rank = String(data.class_rank);
      if (data.grade_rank != null && data.grade_rank !== '') quick.grade_rank = String(data.grade_rank);
      quickMessage.value = '已填入识别到的单科分数与排名';
      showToast(quickMessage.value);
      return;
    }
    quickMessage.value = '未识别到可用的单科成绩';
    showToast(quickMessage.value);
  } catch (err) {
    const msg = err?.message || '识别失败，请手动录入';
    quickMessage.value = msg;
    showToast(msg);
  } finally {
    ocrLoading.value = false;
  }
}

async function submitQuick() {
  if (quickSaving.value || !props.exam) return;
  if (quick.subject_id == null) {
    showToast('请选择科目');
    return;
  }
  const isAbsent = Boolean(quick.is_absent);
  const scoreStr = String(quick.score ?? '').trim();
  if (!isAbsent && scoreStr === '') {
    showToast('请填写分数或勾选缺考');
    return;
  }
  let scoreVal = null;
  if (!isAbsent) {
    scoreVal = Number(scoreStr);
    if (!Number.isFinite(scoreVal) || scoreVal < 0) {
      showToast('分数格式不正确');
      return;
    }
  }
  const fullVal = toNullableNumber(quick.full_score) ?? 100;
  if (fullVal <= 0) {
    showToast('满分需大于 0');
    return;
  }
  const payload = {
    subject_id: quick.subject_id,
    score: isAbsent ? null : scoreVal,
    full_score: fullVal,
    class_rank: toNullableInt(quick.class_rank),
    grade_rank: toNullableInt(quick.grade_rank),
    is_absent: isAbsent
  };
  quickSaving.value = true;
  try {
    await api.upsertExamScore(props.exam.id, payload);
    showToast('单科成绩已保存');
    quickOpen.value = false;
    emit('refresh');
  } catch (err) {
    showToast(err?.message || '保存失败');
  } finally {
    quickSaving.value = false;
  }
}

async function handleDelete() {
  if (!props.exam || deleting.value) return;
  try {
    await showConfirmDialog({
      title: '删除考试',
      message: `确定删除「${props.exam.title}」及其全部单科成绩吗？删除后无法恢复。`,
      confirmButtonText: '确认删除',
      confirmButtonColor: '#ef4444'
    });
  } catch {
    return;
  }
  deleting.value = true;
  try {
    await api.deleteExam(props.exam.id);
    showToast('考试已删除');
    emit('deleted', props.exam.id);
    close();
    emit('refresh');
  } catch (err) {
    showToast(err?.message || '删除失败');
  } finally {
    deleting.value = false;
  }
}
</script>

<style scoped>
.detail-wrap {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--st-bg-page);
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px 10px;
  background: #ffffff;
  border-bottom: 1px solid var(--st-border);
  flex-shrink: 0;
}

.detail-head-text {
  min-width: 0;
}

.detail-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--st-text-primary);
  line-height: 1.35;
}

.detail-sub {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--st-text-muted);
}

.type-tag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--st-radius-full);
  background: var(--st-primary-light);
  color: var(--st-primary-dark);
  font-size: 11px;
  font-weight: 600;
}

.sheet-close {
  flex-shrink: 0;
  border: none;
  background: var(--st-bg-subtle);
  color: var(--st-text-secondary);
  height: 30px;
  padding: 0 12px;
  border-radius: var(--st-radius-full);
  font-size: 13px;
  cursor: pointer;
}

.detail-body {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.summary-card {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border-radius: var(--st-radius-md);
  background: var(--st-bg-subtle);
}

.summary-label {
  font-size: 11px;
  color: var(--st-text-muted);
}

.summary-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--st-text-primary);
}

.remarks-card {
  padding: 9px 12px;
  border-radius: var(--st-radius-md);
  background: var(--st-warning-light);
  color: #92400e;
  font-size: 12px;
  line-height: 1.5;
}

.quick-card {
  padding: 12px;
  border-radius: var(--st-radius-lg);
  background: #ffffff;
  border: 1px solid var(--st-primary);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.quick-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.quick-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--st-text-primary);
}

.quick-close {
  border: none;
  background: transparent;
  color: var(--st-text-muted);
  font-size: 12px;
  cursor: pointer;
  padding: 2px 4px;
}

.quick-subjects {
  padding-bottom: 2px;
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.mini-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.mini-label {
  font-size: 11px;
  color: var(--st-text-muted);
}

.field-input {
  width: 100%;
  height: 34px;
  padding: 0 8px;
  border-radius: var(--st-radius-sm);
  border: 1px solid var(--st-border);
  background: #ffffff;
  color: var(--st-text-primary);
  font-size: 13px;
  outline: none;
  font-family: inherit;
}

.field-input:focus {
  border-color: var(--st-primary);
}

.field-input:disabled {
  background: var(--st-bg-subtle);
  color: var(--st-text-muted);
}

.quick-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.absent-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--st-text-secondary);
  cursor: pointer;
  user-select: none;
}

.absent-label input {
  width: 16px;
  height: 16px;
  accent-color: var(--st-primary);
}

.hidden-file {
  display: none;
}

.mini-btn {
  height: 30px;
  padding: 0 10px;
  border-radius: var(--st-radius-full);
  border: 1px solid var(--st-border);
  background: var(--st-bg-subtle);
  color: var(--st-text-regular);
  font-size: 12px;
  cursor: pointer;
}

.mini-btn:disabled {
  opacity: 0.6;
}

.quick-message {
  font-size: 12px;
  color: var(--st-primary-dark);
  background: var(--st-primary-light);
  border-radius: var(--st-radius-sm);
  padding: 6px 9px;
}

.quick-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.table-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
}

.table-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--st-text-primary);
}

.score-table {
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-x: auto;
}

.score-row {
  display: grid;
  grid-template-columns: 1.2fr 1.1fr 0.8fr 0.6fr 0.6fr;
  align-items: center;
  gap: 4px;
  min-width: 360px;
  padding: 8px 6px;
  border-radius: var(--st-radius-sm);
  font-size: 12px;
  color: var(--st-text-regular);
}

.score-head {
  background: var(--st-bg-subtle);
  color: var(--st-text-muted);
  font-size: 11px;
  font-weight: 600;
}

.score-row:not(.score-head):nth-child(even) {
  background: #fafbfd;
}

.cell-subject {
  font-weight: 600;
  color: var(--st-text-primary);
}

.empty-tip {
  padding: 18px 8px;
  text-align: center;
  font-size: 13px;
  color: var(--st-text-muted);
  background: var(--st-bg-subtle);
  border-radius: var(--st-radius-md);
}

.bottom-space {
  height: 4px;
}

.detail-footer {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px calc(10px + env(safe-area-inset-bottom, 0px));
  background: #ffffff;
  border-top: 1px solid var(--st-border);
}
</style>
