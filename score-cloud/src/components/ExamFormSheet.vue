<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    :style="{ height: '88vh' }"
    @update:show="onPopupUpdate"
  >
    <div class="sheet-wrap">
      <div class="sheet-header">
        <div class="sheet-title">{{ isEdit ? '编辑考试' : '记成绩' }}</div>
        <button type="button" class="sheet-close" @click="close">关闭</button>
      </div>

      <div class="sheet-body">
        <div class="tool-box">
          <div class="tool-title">快捷录入</div>
          <div class="tool-sub">支持班级小管家截图识图或粘贴成绩文本自动填入</div>
          <div class="tool-actions">
            <button
              type="button"
              class="tool-toggle"
              :class="{ active: showOcr }"
              @click="showOcr = !showOcr"
            >
              截图识图
            </button>
            <button
              type="button"
              class="tool-toggle"
              :class="{ active: showText }"
              @click="showText = !showText"
            >
              粘贴文本解析
            </button>
          </div>

          <div v-if="showOcr" class="tool-panel">
            <input ref="ocrInput" type="file" accept="image/*" class="hidden-file" @change="onOcrFileChange" />
            <van-button
              size="small"
              type="primary"
              plain
              round
              :loading="ocrLoading"
              loading-text="识别中"
              @click="triggerOcr"
            >
              选择成绩截图
            </van-button>
            <div class="tool-hint">图片会自动压缩后上传识别，识别结果回填到下方表单</div>
            <div v-if="ocrMessage" class="ocr-message">{{ ocrMessage }}</div>
            <div v-if="pendingSingle" class="single-pick">
              <div class="single-tip">识别到单科分数 {{ pendingSingle.score }}，请选择所属科目：</div>
              <div class="st-scroll-x single-chips">
                <button
                  v-for="row in rows"
                  :key="row.subject_id"
                  type="button"
                  class="st-chip"
                  @click="applySingle(row)"
                >
                  {{ row.subject_name }}
                </button>
              </div>
            </div>
          </div>

          <div v-if="showText" class="tool-panel">
            <textarea
              v-model="textInput"
              class="text-area"
              rows="4"
              placeholder="粘贴微信成绩通知文本，如：七年级期中考试 语文108 数学115 英语112 ..."
            ></textarea>
            <div class="text-actions">
              <van-button size="small" type="primary" round @click="applyParsedText">解析并填入</van-button>
            </div>
          </div>
        </div>

        <div class="form-card st-card">
          <div class="form-title">基本信息</div>
          <div class="field-row">
            <label class="field-label">考试名称 <span class="required">*</span></label>
            <input
              v-model="form.title"
              class="field-input"
              type="text"
              placeholder="如：七年级第一次月考"
              maxlength="60"
            />
          </div>
          <div class="field-row">
            <label class="field-label">考试类型</label>
            <div class="chip-row">
              <button
                v-for="t in examTypes"
                :key="t"
                type="button"
                class="st-chip"
                :class="{ active: form.exam_type === t }"
                @click="form.exam_type = t"
              >
                {{ t }}
              </button>
            </div>
          </div>
          <div class="field-row">
            <label class="field-label">考试日期</label>
            <input v-model="form.exam_date" class="field-input" type="date" />
          </div>
          <div class="field-grid-2">
            <div class="field-row">
              <label class="field-label">总分班次</label>
              <input
                v-model="form.class_rank"
                class="field-input"
                type="text"
                inputmode="numeric"
                placeholder="班级名次"
              />
            </div>
            <div class="field-row">
              <label class="field-label">总分校次</label>
              <input
                v-model="form.grade_rank"
                class="field-input"
                type="text"
                inputmode="numeric"
                placeholder="年级名次"
              />
            </div>
          </div>
          <div class="field-row">
            <label class="field-label">备注</label>
            <input
              v-model="form.remarks"
              class="field-input"
              type="text"
              placeholder="可选，如本次发挥情况"
              maxlength="120"
            />
          </div>
        </div>

        <div class="form-card st-card">
          <div class="subject-head-row">
            <div class="form-title">科目成绩</div>
            <div class="subject-count">已填 {{ filledCount }} 科，只填 1 科也可保存</div>
          </div>
          <div v-if="!rows.length" class="empty-tip">暂无科目，请先在分享设置中添加科目</div>
          <div v-for="row in rows" :key="row.subject_id" class="subject-row">
            <div class="subject-row-head">
              <span class="subject-name">{{ row.subject_name }}</span>
              <label class="absent-label">
                <input v-model="row.is_absent" type="checkbox" />
                <span>缺考</span>
              </label>
            </div>
            <div class="subject-inputs">
              <div class="mini-field">
                <span class="mini-label">分数</span>
                <input
                  v-model="row.score"
                  class="field-input"
                  type="text"
                  inputmode="decimal"
                  :disabled="row.is_absent"
                  placeholder="得分"
                />
              </div>
              <div class="mini-field">
                <span class="mini-label">满分</span>
                <input
                  v-model="row.full_score"
                  class="field-input"
                  type="text"
                  inputmode="decimal"
                  placeholder="满分"
                />
              </div>
              <div class="mini-field">
                <span class="mini-label">班次</span>
                <input
                  v-model="row.class_rank"
                  class="field-input"
                  type="text"
                  inputmode="numeric"
                  placeholder="班次"
                />
              </div>
              <div class="mini-field">
                <span class="mini-label">校次</span>
                <input
                  v-model="row.grade_rank"
                  class="field-input"
                  type="text"
                  inputmode="numeric"
                  placeholder="校次"
                />
              </div>
            </div>
          </div>
        </div>
        <div class="bottom-space"></div>
      </div>

      <div class="sheet-footer">
        <van-button plain round block @click="close">取消</van-button>
        <van-button type="primary" round block :loading="saving" loading-text="保存中" @click="submit">
          保存
        </van-button>
      </div>
    </div>
  </van-popup>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue';
import { showToast } from 'vant';
import { api } from '../api/client.js';
import { parseScoreText } from '../utils/scoreParser.js';

const props = defineProps({
  show: {
    type: Boolean,
    default: false
  },
  subjects: {
    type: Array,
    default: () => []
  },
  exam: {
    type: Object,
    default: null
  }
});

const emit = defineEmits(['update:show', 'saved']);

const examTypes = ['月考', '期中', '期末', '周测', '单元测试'];

const form = reactive({
  title: '',
  exam_type: '月考',
  exam_date: '',
  class_rank: '',
  grade_rank: '',
  remarks: ''
});

const rows = ref([]);
const saving = ref(false);
const ocrInput = ref(null);
const ocrLoading = ref(false);
const ocrMessage = ref('');
const showOcr = ref(false);
const showText = ref(false);
const textInput = ref('');
const pendingSingle = ref(null);

const isEdit = computed(() => Boolean(props.exam && props.exam.id));
const filledCount = computed(() =>
  rows.value.filter((row) => row.is_absent || String(row.score ?? '').trim() !== '').length
);

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function initForm() {
  const exam = props.exam;
  form.title = exam?.title || '';
  form.exam_type = exam?.exam_type || '月考';
  form.exam_date = exam?.exam_date || todayStr();
  form.class_rank = exam?.class_rank != null ? String(exam.class_rank) : '';
  form.grade_rank = exam?.grade_rank != null ? String(exam.grade_rank) : '';
  form.remarks = exam?.remarks || '';

  const existingMap = new Map((exam?.scores || []).map((s) => [s.subject_id, s]));
  rows.value = (props.subjects || []).map((sub) => {
    const ex = existingMap.get(sub.id);
    return {
      subject_id: sub.id,
      subject_name: sub.name,
      score: ex && !ex.is_absent && ex.score != null ? String(ex.score) : '',
      full_score: ex?.full_score != null ? String(ex.full_score) : String(sub.full_score ?? 100),
      class_rank: ex?.class_rank != null ? String(ex.class_rank) : '',
      grade_rank: ex?.grade_rank != null ? String(ex.grade_rank) : '',
      is_absent: Boolean(ex?.is_absent)
    };
  });

  showOcr.value = false;
  showText.value = false;
  textInput.value = '';
  pendingSingle.value = null;
  ocrMessage.value = '';
  ocrLoading.value = false;
}

watch(
  () => props.show,
  (val) => {
    if (val) initForm();
  }
);

watch(
  () => props.exam?.id,
  () => {
    if (props.show) initForm();
  }
);

function onPopupUpdate(val) {
  emit('update:show', val);
}

function close() {
  emit('update:show', false);
}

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

function matchRowByName(name) {
  const target = String(name || '').trim();
  if (!target) return null;
  return (
    rows.value.find((r) => r.subject_name === target) ||
    rows.value.find((r) => target.includes(r.subject_name) || r.subject_name.includes(target)) ||
    null
  );
}

function applyOcrResult(d) {
  const data = d || {};
  let filled = 0;

  if (data.exam_title && String(data.exam_title).trim()) {
    form.title = String(data.exam_title).trim();
  }
  if (data.exam_date && /^\d{4}-\d{2}-\d{2}/.test(String(data.exam_date))) {
    form.exam_date = String(data.exam_date).slice(0, 10);
  }

  const items = Array.isArray(data.items) ? data.items : [];
  if (items.length) {
    if (data.class_rank != null && data.class_rank !== '') form.class_rank = String(data.class_rank);
    if (data.grade_rank != null && data.grade_rank !== '') form.grade_rank = String(data.grade_rank);
    items.forEach((item) => {
      const row = matchRowByName(item?.subject_name);
      if (!row) return;
      if (item.is_absent) {
        row.is_absent = true;
        row.score = '';
        filled += 1;
        return;
      }
      if (item.score != null && item.score !== '') {
        row.score = String(item.score);
        row.is_absent = false;
        filled += 1;
      }
      if (item.full_score != null && item.full_score !== '') row.full_score = String(item.full_score);
      if (item.class_rank != null && item.class_rank !== '') row.class_rank = String(item.class_rank);
      if (item.grade_rank != null && item.grade_rank !== '') row.grade_rank = String(item.grade_rank);
    });
    pendingSingle.value = null;
    if (filled > 0) {
      ocrMessage.value = `已自动填入 ${filled} 个科目`;
      showToast(ocrMessage.value);
    } else {
      ocrMessage.value = '识别到科目信息但未匹配现有科目，请手动核对';
      showToast('未匹配到科目');
    }
    return;
  }

  if (data.single_score !== null && data.single_score !== undefined && data.single_score !== '') {
    const scoreNum = Number(data.single_score);
    if (Number.isFinite(scoreNum)) {
      pendingSingle.value = {
        score: scoreNum,
        class_rank:
          data.class_rank != null && data.class_rank !== '' && Number.isFinite(Number(data.class_rank))
            ? Number(data.class_rank)
            : null,
        grade_rank:
          data.grade_rank != null && data.grade_rank !== '' && Number.isFinite(Number(data.grade_rank))
            ? Number(data.grade_rank)
            : null
      };
      ocrMessage.value = '识别到单科分数，请在上方选择所属科目';
      return;
    }
  }

  if (form.title || form.exam_date) {
    ocrMessage.value = '已识别考试信息，未识别到具体分数';
  } else {
    ocrMessage.value = '未识别到有效的成绩内容';
  }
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
  ocrLoading.value = true;
  ocrMessage.value = '';
  try {
    const dataUrl = await fileToCompressedDataUrl(file);
    const res = await api.recognizeScreenshot(dataUrl);
    if (res && res.ok === false) {
      const msg = res.error || '识别失败';
      ocrMessage.value = msg;
      showToast(msg);
      return;
    }
    applyOcrResult(res?.data || res || {});
  } catch (err) {
    const msg = err?.message || '识别失败，请手动录入';
    ocrMessage.value = msg;
    showToast(msg);
  } finally {
    ocrLoading.value = false;
  }
}

function applySingle(row) {
  const pending = pendingSingle.value;
  if (!pending || !row) return;
  row.is_absent = false;
  row.score = String(pending.score);
  if (pending.class_rank != null) row.class_rank = String(pending.class_rank);
  if (pending.grade_rank != null) row.grade_rank = String(pending.grade_rank);
  const subject = (props.subjects || []).find((s) => s.id === row.subject_id);
  if (!String(row.full_score ?? '').trim()) {
    row.full_score = String(subject?.full_score ?? 100);
  }
  pendingSingle.value = null;
  ocrMessage.value = `已填入 ${row.subject_name}：${row.score} 分`;
  showToast(ocrMessage.value);
}

function applyParsedText() {
  const text = textInput.value.trim();
  if (!text) {
    showToast('请先粘贴成绩文本');
    return;
  }
  const parsed = parseScoreText(text, props.subjects || []);
  if (!parsed) {
    showToast('文本内容为空');
    return;
  }
  if (parsed.title) form.title = parsed.title;
  if (parsed.exam_type) form.exam_type = parsed.exam_type;
  if (parsed.exam_date) form.exam_date = parsed.exam_date;
  if (parsed.class_rank != null) form.class_rank = String(parsed.class_rank);
  if (parsed.grade_rank != null) form.grade_rank = String(parsed.grade_rank);

  let filled = 0;
  for (const ps of parsed.parsedScores || []) {
    const row =
      rows.value.find((r) => ps.subject_id != null && r.subject_id === ps.subject_id) ||
      matchRowByName(ps.subject_name);
    if (!row) continue;
    filled += 1;
    row.is_absent = Boolean(ps.is_absent);
    if (ps.is_absent) {
      row.score = '';
    } else if (ps.score != null) {
      row.score = String(ps.score);
    }
    if (ps.full_score != null) row.full_score = String(ps.full_score);
    if (ps.class_rank != null) row.class_rank = String(ps.class_rank);
    if (ps.grade_rank != null) row.grade_rank = String(ps.grade_rank);
  }

  if (filled > 0) {
    showText.value = false;
    showToast(`已解析并填入 ${filled} 科`);
  } else {
    showToast('未识别到具体科目分数，请手动补充');
  }
}

async function submit() {
  if (saving.value) return;
  const title = form.title.trim();
  if (!title) {
    showToast('请填写考试名称');
    return;
  }

  const scores = [];
  for (const row of rows.value) {
    const isAbsent = Boolean(row.is_absent);
    const scoreStr = String(row.score ?? '').trim();
    if (!isAbsent && scoreStr === '') continue;

    let scoreVal = null;
    if (!isAbsent) {
      scoreVal = Number(scoreStr);
      if (!Number.isFinite(scoreVal) || scoreVal < 0) {
        showToast(`${row.subject_name} 分数格式不正确`);
        return;
      }
    }

    const fullVal = toNullableNumber(row.full_score) ?? 100;
    if (fullVal <= 0) {
      showToast(`${row.subject_name} 满分需大于 0`);
      return;
    }

    scores.push({
      subject_id: row.subject_id,
      score: isAbsent ? null : scoreVal,
      full_score: fullVal,
      class_rank: toNullableInt(row.class_rank),
      grade_rank: toNullableInt(row.grade_rank),
      is_absent: isAbsent
    });
  }

  const payload = {
    title,
    exam_type: form.exam_type || '月考',
    exam_date: form.exam_date || todayStr(),
    class_rank: toNullableInt(form.class_rank),
    grade_rank: toNullableInt(form.grade_rank),
    remarks: form.remarks.trim(),
    scores
  };

  saving.value = true;
  try {
    if (isEdit.value) {
      await api.updateExam(props.exam.id, payload);
      showToast('考试已更新');
    } else {
      await api.createExam(payload);
      showToast('考试已保存');
    }
    emit('saved');
    close();
  } catch (err) {
    showToast(err?.message || '保存失败');
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.sheet-wrap {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--st-bg-page);
}

.sheet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px 10px;
  background: #ffffff;
  border-bottom: 1px solid var(--st-border);
  flex-shrink: 0;
}

.sheet-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--st-text-primary);
}

.sheet-close {
  border: none;
  background: var(--st-bg-subtle);
  color: var(--st-text-secondary);
  height: 30px;
  padding: 0 12px;
  border-radius: var(--st-radius-full);
  font-size: 13px;
  cursor: pointer;
}

.sheet-body {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tool-box {
  background: #ffffff;
  border-radius: var(--st-radius-lg);
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.05);
}

.tool-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--st-text-primary);
}

.tool-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--st-text-muted);
}

.tool-actions {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  margin-top: 10px;
}

.tool-toggle {
  height: 34px;
  border-radius: var(--st-radius-md);
  border: 1px solid var(--st-border);
  background: var(--st-bg-subtle);
  color: var(--st-text-regular);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.tool-toggle.active {
  border-color: var(--st-primary);
  background: var(--st-primary-light);
  color: var(--st-primary);
  font-weight: 600;
}

.tool-panel {
  margin-top: 10px;
  padding: 10px;
  border-radius: var(--st-radius-md);
  background: var(--st-bg-subtle);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.hidden-file {
  display: none;
}

.tool-hint {
  font-size: 12px;
  color: var(--st-text-muted);
  line-height: 1.5;
}

.ocr-message {
  width: 100%;
  font-size: 12px;
  color: var(--st-primary-dark);
  background: #ffffff;
  border-radius: var(--st-radius-sm);
  padding: 7px 9px;
}

.single-pick {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.single-tip {
  font-size: 12px;
  color: var(--st-text-regular);
}

.single-chips {
  padding-bottom: 2px;
}

.text-area {
  width: 100%;
  padding: 10px;
  border-radius: var(--st-radius-md);
  border: 1px solid var(--st-border);
  background: #ffffff;
  color: var(--st-text-primary);
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
  outline: none;
  font-family: inherit;
}

.text-area:focus {
  border-color: var(--st-primary);
}

.text-actions {
  width: 100%;
  display: flex;
  justify-content: flex-end;
}

.form-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--st-text-primary);
}

.field-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.field-label {
  font-size: 12px;
  color: var(--st-text-secondary);
}

.required {
  color: var(--st-danger);
}

.field-input {
  width: 100%;
  height: 38px;
  padding: 0 11px;
  border-radius: var(--st-radius-sm);
  border: 1px solid var(--st-border);
  background: #ffffff;
  color: var(--st-text-primary);
  font-size: 14px;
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

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.subject-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.subject-count {
  font-size: 11px;
  color: var(--st-text-muted);
}

.empty-tip {
  padding: 16px 8px;
  text-align: center;
  font-size: 13px;
  color: var(--st-text-muted);
  background: var(--st-bg-subtle);
  border-radius: var(--st-radius-md);
}

.subject-row {
  padding: 10px;
  border-radius: var(--st-radius-md);
  background: var(--st-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.subject-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.subject-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--st-text-primary);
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

.subject-inputs {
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

.mini-field .field-input {
  height: 34px;
  padding: 0 8px;
  font-size: 13px;
}

.bottom-space {
  height: 4px;
}

.sheet-footer {
  flex-shrink: 0;
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 10px;
  padding: 10px 12px calc(10px + env(safe-area-inset-bottom, 0px));
  background: #ffffff;
  border-top: 1px solid var(--st-border);
}
</style>
