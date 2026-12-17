<template>
  <div class="auth-gate" :class="{ embedded: embedded }">
    <div class="auth-card st-card">
      <div class="auth-badge">ST</div>
      <h1 class="auth-title">智学迹 · 成绩追踪</h1>
      <p class="auth-desc">输入家人编辑口令后将自动记住 30 天</p>
      <form class="auth-form" @submit.prevent="submit">
        <input
          v-model="pin"
          class="auth-input"
          type="password"
          inputmode="text"
          autocomplete="current-password"
          placeholder="请输入编辑口令"
          maxlength="32"
          :disabled="loading"
        />
        <van-button
          type="primary"
          block
          round
          native-type="submit"
          :loading="loading"
          loading-text="正在验证"
        >
          进入
        </van-button>
      </form>
      <p class="auth-note">口令仅用于本机登录，30 天内免重复输入</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { showToast } from 'vant';
import { api } from '../api/client.js';

defineProps({
  embedded: {
    type: Boolean,
    default: false
  }
});

const emit = defineEmits(['authenticated']);
const pin = ref('');
const loading = ref(false);

async function submit() {
  const value = pin.value.trim();
  if (!value) {
    showToast('请输入口令');
    return;
  }
  loading.value = true;
  try {
    const res = await api.login(value);
    if (res?.ok === false) {
      showToast(res.error || '口令不正确');
      return;
    }
    pin.value = '';
    emit('authenticated', res);
  } catch (err) {
    showToast(err?.message || '口令不正确');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.auth-gate {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 18px;
  background: linear-gradient(160deg, #eaf3ff 0%, #f5f5f7 46%, #ffffff 100%);
}

.auth-gate.embedded {
  min-height: 0;
  padding: 8px 4px 12px;
  background: transparent;
}

.auth-card {
  width: 100%;
  max-width: 380px;
  padding: 28px 22px 22px;
  text-align: center;
}

.auth-gate.embedded .auth-card {
  box-shadow: none;
  border: none;
  padding: 8px 6px 4px;
}

.auth-badge {
  width: 46px;
  height: 46px;
  margin: 0 auto 12px;
  border-radius: 14px;
  background: var(--st-primary);
  color: #ffffff;
  font-weight: 700;
  font-size: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0.5px;
  box-shadow: var(--st-shadow-float);
}

.auth-title {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  color: var(--st-text-primary);
}

.auth-desc {
  margin: 8px 0 20px;
  font-size: 13px;
  color: var(--st-text-secondary);
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.auth-input {
  width: 100%;
  height: 44px;
  padding: 0 14px;
  border-radius: var(--st-radius-md);
  border: 1px solid var(--st-border);
  background: var(--st-bg-subtle);
  color: var(--st-text-primary);
  font-size: 15px;
  outline: none;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.auth-input:focus {
  border-color: var(--st-primary);
  background: #ffffff;
}

.auth-note {
  margin: 14px 0 0;
  font-size: 12px;
  color: var(--st-text-muted);
}
</style>
