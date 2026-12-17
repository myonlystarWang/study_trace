<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    :style="{ height: '88vh' }"
    @update:show="onPopupUpdate"
  >
    <div class="manage-wrap">
      <div class="manage-header">
        <div class="manage-title">分享与设置</div>
        <button type="button" class="sheet-close" @click="close">关闭</button>
      </div>

      <div class="manage-body">
        <div v-if="loading" class="state-box">
          <van-loading size="22px" vertical>正在加载设置</van-loading>
        </div>
        <div v-else-if="loadError" class="state-box">
          <div class="state-text">{{ loadError }}</div>
          <van-button size="small" type="primary" round @click="loadSettings">重试</van-button>
        </div>

        <template v-else>
          <div class="sec-card st-card">
            <div class="sec-head">
              <div>
                <div class="sec-title">只读分享</div>
                <div class="sec-sub">开启后家人可通过链接查看成绩，无需输入口令</div>
              </div>
              <van-switch
                :model-value="settings.share_enabled"
                :loading="shareSaving"
                :disabled="shareSaving"
                size="22px"
                @update:model-value="onShareToggle"
              />
            </div>
            <div class="share-link-row">
              <div class="share-link">{{ shareLink || '暂无分享链接' }}</div>
              <van-button size="mini" type="primary" round :disabled="!shareLink" @click="copyLink">复制</van-button>
            </div>
            <div class="row-actions">
              <van-button
                size="small"
                plain
                type="warning"
                round
                :loading="rotating"
                loading-text="重置中"
                @click="resetShareLink"
              >
                一键重置链接
              </van-button>
              <span class="hint-text">重置后旧链接立即失效</span>
            </div>
          </div>

          <div class="sec-card st-card">
            <div class="sec-title">基本设置与口令</div>
            <div class="field-row">
              <label class="field-label">显示名称</label>
              <div class="field-with-btn">
                <input v-model="nameInput" class="field-input" type="text" maxlength="30" placeholder="如：小明" />
                <van-button size="small" type="primary" round :loading="nameSaving" loading-text="保存中" @click="saveName">
                  保存
                </van-button>
              </div>
            </div>
            <div v-if="settings.has_default_pin" class="soft-tip">当前仍在使用默认口令，建议尽快修改。</div>
            <div class="field-row">
              <label class="field-label">修改家人编辑口令</label>
              <input
                v-model="pinForm.current_pin"
                class="field-input"
                type="password"
                autocomplete="current-password"
                placeholder="当前口令"
                maxlength="32"
              />
              <input
                v-model="pinForm.new_pin"
                class="field-input"
                type="password"
                autocomplete="new-password"
                placeholder="新口令（4 到 20 位）"
                maxlength="32"
              />
              <div class="row-actions">
                <van-button size="small" type="primary" round :loading="pinSaving" loading-text="更新中" @click="savePin">
                  更新口令
                </van-button>
                <span class="hint-text">修改后本机保持登录，其他设备需重新输入</span>
              </div>
            </div>
          </div>

          <div class="sec-card st-card">
            <div class="sec-title">科目与满分</div>
            <div v-if="!subjectList.length" class="empty-tip">暂无科目，可在下方新增</div>
            <div v-for="sub in subjectList" :key="sub.id" class="subject-item">
              <span class="subject-name">{{ sub.name }}</span>
              <input
                v-model="sub.full_score"
                class="field-input subject-full"
                type="text"
                inputmode="decimal"
                placeholder="满分"
              />
              <button
                type="button"
                class="mini-btn primary"
                :disabled="subSavingId === sub.id"
                @click="saveSubject(sub)"
              >
                {{ subSavingId === sub.id ? '保存中' : '保存' }}
              </button>
              <button
                type="button"
                class="mini-btn danger"
                :disabled="subDeletingId === sub.id"
                @click="deleteSubject(sub)"
              >
                删除
              </button>
            </div>
            <div class="add-subject">
              <input v-model="newSubject.name" class="field-input" type="text" maxlength="20" placeholder="新科目名称" />
              <input
                v-model="newSubject.full_score"
                class="field-input subject-full"
                type="text"
                inputmode="decimal"
                placeholder="满分"
              />
              <van-button size="small" type="primary" round :loading="addingSubject" loading-text="添加中" @click="addSubject">
                新增科目
              </van-button>
            </div>
            <div class="hint-text">已有历史成绩记录的科目暂不支持删除</div>
          </div>

          <div class="sec-card st-card">
            <div class="sec-title">数据备份</div>
            <div class="backup-actions">
              <van-button size="small" plain type="primary" round :loading="exporting === 'json'" @click="exportData('json')">
                导出 JSON
              </van-button>
              <van-button size="small" plain type="primary" round :loading="exporting === 'csv'" @click="exportData('csv')">
                导出 CSV
              </van-button>
            </div>
            <div class="hint-text">导出文件包含全部考试与各科成绩明细，可用于本地备份</div>
          </div>

          <div class="logout-box">
            <van-button block plain type="danger" round :loading="logoutLoading" loading-text="正在退出" @click="handleLogout">
              退出编辑态
            </van-button>
            <div class="hint-text center">退出后需重新输入口令才能编辑</div>
          </div>
        </template>
        <div class="bottom-space"></div>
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
  subjects: {
    type: Array,
    default: () => []
  }
});

const emit = defineEmits(['update:show', 'refresh', 'logout']);

const loading = ref(false);
const loadError = ref('');
const shareSaving = ref(false);
const rotating = ref(false);
const nameSaving = ref(false);
const pinSaving = ref(false);
const addingSubject = ref(false);
const subSavingId = ref(null);
const subDeletingId = ref(null);
const exporting = ref('');
const logoutLoading = ref(false);

const settings = ref({
  student_name: '',
  share_token: '',
  share_enabled: false,
  has_default_pin: false
});
const nameInput = ref('');
const pinForm = reactive({
  current_pin: '',
  new_pin: ''
});
const subjectList = ref([]);
const newSubject = reactive({
  name: '',
  full_score: '100'
});

const shareLink = computed(() => {
  const token = settings.value?.share_token || '';
  if (!token) return '';
  return `${window.location.origin}/?share=${token}`;
});

function onPopupUpdate(val) {
  emit('update:show', val);
}

function close() {
  emit('update:show', false);
}

function syncSubjects() {
  subjectList.value = (props.subjects || []).map((s) => ({
    id: s.id,
    name: s.name,
    full_score: String(s.full_score ?? 100)
  }));
}

async function loadSettings() {
  loading.value = true;
  loadError.value = '';
  try {
    const data = await api.getSettings();
    settings.value = {
      student_name: data?.student_name || '',
      share_token: data?.share_token || '',
      share_enabled: Boolean(data?.share_enabled),
      has_default_pin: Boolean(data?.has_default_pin)
    };
    nameInput.value = settings.value.student_name;
    pinForm.current_pin = '';
    pinForm.new_pin = '';
    syncSubjects();
  } catch (err) {
    loadError.value = err?.message || '加载设置失败';
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.show,
  (val) => {
    if (val) {
      newSubject.name = '';
      newSubject.full_score = '100';
      loadSettings();
    }
  }
);

watch(
  () => props.subjects,
  () => {
    if (props.show && !loading.value) syncSubjects();
  },
  { deep: true }
);

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.top = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

async function copyLink() {
  const link = shareLink.value;
  if (!link) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(link);
      showToast('链接已复制');
      return;
    }
  } catch {
    // fall through to legacy copy
  }
  if (fallbackCopy(link)) {
    showToast('链接已复制');
  } else {
    showToast('复制失败，请长按链接手动复制');
  }
}

async function onShareToggle(val) {
  if (shareSaving.value) return;
  const next = Boolean(val);
  shareSaving.value = true;
  try {
    const res = await api.updateSettings({ share_enabled: next });
    settings.value = {
      ...settings.value,
      share_enabled: res?.share_enabled !== undefined ? Boolean(res.share_enabled) : next,
      has_default_pin:
        res?.has_default_pin !== undefined ? Boolean(res.has_default_pin) : settings.value.has_default_pin
    };
    showToast(next ? '已开启只读分享' : '已暂停只读分享');
  } catch (err) {
    showToast(err?.message || '设置失败');
  } finally {
    shareSaving.value = false;
  }
}

async function resetShareLink() {
  if (rotating.value) return;
  try {
    await showConfirmDialog({
      title: '重置只读链接',
      message: '重置后旧链接会立即失效，需要把新链接重新发给家人。确定继续吗？',
      confirmButtonText: '确认重置'
    });
  } catch {
    return;
  }
  rotating.value = true;
  try {
    const res = await api.rotateShareToken();
    if (res?.share_token) {
      settings.value = { ...settings.value, share_token: res.share_token };
    }
    showToast('只读链接已重置');
  } catch (err) {
    showToast(err?.message || '重置失败');
  } finally {
    rotating.value = false;
  }
}

async function saveName() {
  if (nameSaving.value) return;
  const name = nameInput.value.trim();
  if (!name) {
    showToast('请输入显示名称');
    return;
  }
  nameSaving.value = true;
  try {
    const res = await api.updateSettings({ student_name: name });
    const finalName = res?.student_name || name;
    settings.value = { ...settings.value, student_name: finalName };
    nameInput.value = finalName;
    showToast('显示名称已更新');
    emit('refresh');
  } catch (err) {
    showToast(err?.message || '保存失败');
  } finally {
    nameSaving.value = false;
  }
}

async function savePin() {
  if (pinSaving.value) return;
  const currentPin = pinForm.current_pin.trim();
  const newPin = pinForm.new_pin.trim();
  if (!currentPin) {
    showToast('请输入当前口令');
    return;
  }
  if (newPin.length < 4 || newPin.length > 20) {
    showToast('新口令长度需在 4 到 20 位之间');
    return;
  }
  pinSaving.value = true;
  try {
    const res = await api.updateSettings({ current_pin: currentPin, new_pin: newPin });
    settings.value = {
      ...settings.value,
      has_default_pin:
        res?.has_default_pin !== undefined ? Boolean(res.has_default_pin) : settings.value.has_default_pin
    };
    pinForm.current_pin = '';
    pinForm.new_pin = '';
    showToast('编辑口令已更新');
    emit('refresh');
  } catch (err) {
    showToast(err?.message || '更新口令失败');
  } finally {
    pinSaving.value = false;
  }
}

async function saveSubject(sub) {
  if (subSavingId.value != null) return;
  const full = Number(String(sub.full_score ?? '').trim());
  if (!Number.isFinite(full) || full <= 0) {
    showToast('满分需大于 0');
    return;
  }
  subSavingId.value = sub.id;
  try {
    await api.updateSubject(sub.id, { full_score: full });
    sub.full_score = String(full);
    showToast(`${sub.name} 满分已更新`);
    emit('refresh');
  } catch (err) {
    showToast(err?.message || '保存失败');
  } finally {
    subSavingId.value = null;
  }
}

async function addSubject() {
  if (addingSubject.value) return;
  const name = newSubject.name.trim();
  const full = Number(String(newSubject.full_score ?? '').trim());
  if (!name) {
    showToast('请输入科目名称');
    return;
  }
  if (!Number.isFinite(full) || full <= 0) {
    showToast('满分需大于 0');
    return;
  }
  addingSubject.value = true;
  try {
    const created = await api.createSubject({ name, full_score: full });
    if (created?.id != null) {
      subjectList.value.push({
        id: created.id,
        name: created.name || name,
        full_score: String(created.full_score ?? full)
      });
    }
    newSubject.name = '';
    newSubject.full_score = '100';
    showToast('科目已新增');
    emit('refresh');
  } catch (err) {
    showToast(err?.message || '新增失败');
  } finally {
    addingSubject.value = false;
  }
}

async function deleteSubject(sub) {
  if (subDeletingId.value != null) return;
  try {
    await showConfirmDialog({
      title: '删除科目',
      message: `确定删除科目「${sub.name}」吗？`,
      confirmButtonText: '确认删除',
      confirmButtonColor: '#ef4444'
    });
  } catch {
    return;
  }
  subDeletingId.value = sub.id;
  try {
    await api.deleteSubject(sub.id);
    subjectList.value = subjectList.value.filter((item) => item.id !== sub.id);
    showToast('科目已删除');
    emit('refresh');
  } catch (err) {
    showToast(err?.message || '删除失败');
  } finally {
    subDeletingId.value = null;
  }
}

async function exportData(format) {
  if (exporting.value) return;
  exporting.value = format;
  try {
    await api.downloadExport(format);
    showToast(format === 'csv' ? 'CSV 已导出' : 'JSON 已导出');
  } catch (err) {
    showToast(err?.message || '导出失败');
  } finally {
    exporting.value = '';
  }
}

async function handleLogout() {
  if (logoutLoading.value) return;
  logoutLoading.value = true;
  try {
    await api.logout();
    emit('update:show', false);
    emit('logout');
  } catch (err) {
    showToast(err?.message || '退出失败');
  } finally {
    logoutLoading.value = false;
  }
}
</script>

<style scoped>
.manage-wrap {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--st-bg-page);
}

.manage-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px 10px;
  background: #ffffff;
  border-bottom: 1px solid var(--st-border);
  flex-shrink: 0;
}

.manage-title {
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

.manage-body {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.state-box {
  padding: 40px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.state-text {
  font-size: 13px;
  color: var(--st-text-secondary);
}

.sec-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sec-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--st-text-primary);
}

.sec-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--st-text-muted);
  line-height: 1.45;
}

.share-link-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--st-radius-md);
  background: var(--st-bg-subtle);
}

.share-link {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--st-text-regular);
  word-break: break-all;
  line-height: 1.45;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hint-text {
  font-size: 11px;
  color: var(--st-text-muted);
  line-height: 1.45;
}

.hint-text.center {
  text-align: center;
}

.field-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12px;
  color: var(--st-text-secondary);
}

.field-with-btn {
  display: flex;
  align-items: center;
  gap: 8px;
}

.field-with-btn .field-input {
  flex: 1;
  min-width: 0;
}

.field-input {
  width: 100%;
  height: 36px;
  padding: 0 10px;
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

.soft-tip {
  padding: 8px 10px;
  border-radius: var(--st-radius-sm);
  background: var(--st-warning-light);
  color: #92400e;
  font-size: 12px;
}

.empty-tip {
  padding: 12px 8px;
  text-align: center;
  font-size: 12px;
  color: var(--st-text-muted);
  background: var(--st-bg-subtle);
  border-radius: var(--st-radius-md);
}

.subject-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.subject-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--st-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.subject-full {
  width: 68px;
  flex-shrink: 0;
}

.mini-btn {
  flex-shrink: 0;
  height: 30px;
  padding: 0 9px;
  border-radius: var(--st-radius-full);
  border: 1px solid var(--st-border);
  background: var(--st-bg-subtle);
  color: var(--st-text-regular);
  font-size: 12px;
  cursor: pointer;
}

.mini-btn.primary {
  border-color: var(--st-primary);
  background: var(--st-primary-light);
  color: var(--st-primary-dark);
}

.mini-btn.danger {
  border-color: #fecaca;
  background: var(--st-danger-light);
  color: var(--st-danger);
}

.mini-btn:disabled {
  opacity: 0.6;
}

.add-subject {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px dashed var(--st-border);
}

.add-subject .field-input {
  flex: 1;
  min-width: 0;
}

.add-subject .subject-full {
  flex: 0 0 68px;
}

.backup-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.logout-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 4px;
}

.bottom-space {
  height: 6px;
}
</style>
