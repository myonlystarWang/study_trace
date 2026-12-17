<template>
  <div class="app-root">
    <div v-if="phase === 'loading'" class="app-state">
      <van-loading size="24px" vertical>正在加载成绩数据</van-loading>
    </div>

    <div v-else-if="phase === 'error'" class="app-state">
      <p class="state-text">{{ errorMsg }}</p>
      <van-button type="primary" size="small" round @click="init">重新加载</van-button>
    </div>

    <AuthGate v-else-if="phase === 'locked'" @authenticated="handleAuthenticated" />

    <DashboardView
      v-else-if="phase === 'ready' && bootstrap"
      :data="bootstrap"
      @refresh="handleRefresh"
      @request-login="showLoginPopup = true"
      @logout="handleLogout"
    />

    <van-popup
      v-model:show="showLoginPopup"
      position="bottom"
      round
      :style="{ padding: '8px 16px 20px', maxWidth: '720px', left: '50%', transform: 'translateX(-50%)' }"
    >
      <AuthGate embedded @authenticated="handlePopupAuthenticated" />
    </van-popup>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { showToast } from 'vant';
import { api } from './api/client.js';
import AuthGate from './components/AuthGate.vue';
import DashboardView from './views/DashboardView.vue';

const phase = ref('loading');
const errorMsg = ref('');
const bootstrap = ref(null);
const showLoginPopup = ref(false);

async function loadBootstrap() {
  const data = await api.getBootstrap();
  bootstrap.value = data;
  phase.value = 'ready';
}

async function init() {
  phase.value = 'loading';
  errorMsg.value = '';
  try {
    const status = await api.getAuthStatus();
    if (status?.mode === 'locked') {
      phase.value = 'locked';
      return;
    }
    await loadBootstrap();
  } catch (err) {
    errorMsg.value = err?.message || '加载失败，请稍后重试';
    phase.value = 'error';
  }
}

async function handleAuthenticated() {
  phase.value = 'loading';
  try {
    await loadBootstrap();
  } catch (err) {
    showToast(err?.message || '加载失败');
    phase.value = 'locked';
  }
}

async function handlePopupAuthenticated() {
  showLoginPopup.value = false;
  try {
    await loadBootstrap();
    showToast('已切换到编辑模式');
  } catch (err) {
    showToast(err?.message || '加载失败');
    if (err?.status === 401) {
      await init();
    }
  }
}

async function handleRefresh(done) {
  try {
    await loadBootstrap();
  } catch (err) {
    showToast(err?.message || '刷新失败');
    if (err?.status === 401) {
      phase.value = 'locked';
      bootstrap.value = null;
    }
  } finally {
    if (typeof done === 'function') done();
  }
}

async function handleLogout() {
  showLoginPopup.value = false;
  bootstrap.value = null;
  await init();
}

onMounted(() => {
  init();
});
</script>

<style>
.app-root {
  min-height: 100vh;
  background: var(--st-bg-page);
}

.app-state {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 24px;
  color: var(--st-text-secondary);
}

.state-text {
  margin: 0;
  font-size: 14px;
  color: var(--st-text-secondary);
  text-align: center;
}
</style>
