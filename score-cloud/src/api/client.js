const EDIT_TOKEN_KEY = 'st_score_edit_token';
const SHARE_TOKEN_KEY = 'st_score_share_token';

export function getStoredEditToken() {
  try {
    return localStorage.getItem(EDIT_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredEditToken(token) {
  try {
    if (token) localStorage.setItem(EDIT_TOKEN_KEY, token);
    else localStorage.removeItem(EDIT_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getActiveShareToken() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('share');
    if (fromUrl) {
      sessionStorage.setItem(SHARE_TOKEN_KEY, fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem(SHARE_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function clearShareToken() {
  try {
    sessionStorage.removeItem(SHARE_TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const editToken = getStoredEditToken();
  if (editToken) {
    headers['X-Edit-Token'] = editToken;
  }
  const shareToken = getActiveShareToken();
  if (shareToken) {
    headers['X-Share-Token'] = shareToken;
  }

  const resp = await fetch(path, {
    credentials: 'include',
    ...options,
    headers,
    body: options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
      ? JSON.stringify(options.body)
      : options.body
  });

  const contentType = resp.headers.get('content-type') || '';
  if (!resp.ok) {
    let errMsg = `请求失败 (${resp.status})`;
    if (contentType.includes('application/json')) {
      const data = await resp.json().catch(() => ({}));
      if (data?.error) errMsg = data.error;
    }
    const err = new Error(errMsg);
    err.status = resp.status;
    throw err;
  }

  if (contentType.includes('application/json')) {
    return resp.json();
  }
  return resp.text();
}

export const api = {
  getAuthStatus: () => request('/api/auth/status'),
  login: async (pin) => {
    const res = await request('/api/auth/login', { method: 'POST', body: { pin } });
    if (res?.token) setStoredEditToken(res.token);
    return res;
  },
  logout: async () => {
    await request('/api/auth/logout', { method: 'POST' });
    setStoredEditToken('');
  },
  getBootstrap: () => request('/api/bootstrap'),
  createExam: (payload) => request('/api/exams', { method: 'POST', body: payload }),
  updateExam: (id, payload) => request(`/api/exams/${id}`, { method: 'PUT', body: payload }),
  upsertExamScore: (examId, payload) => request(`/api/exams/${examId}/score`, { method: 'POST', body: payload }),
  deleteExam: (id) => request(`/api/exams/${id}`, { method: 'DELETE' }),
  createSubject: (payload) => request('/api/subjects', { method: 'POST', body: payload }),
  updateSubject: (id, payload) => request(`/api/subjects/${id}`, { method: 'PUT', body: payload }),
  deleteSubject: (id) => request(`/api/subjects/${id}`, { method: 'DELETE' }),
  getSettings: () => request('/api/settings'),
  updateSettings: async (payload) => {
    const res = await request('/api/settings', { method: 'PUT', body: payload });
    if (res?.token) setStoredEditToken(res.token);
    return res;
  },
  rotateShareToken: () => request('/api/settings/rotate-share', { method: 'POST' }),
  recognizeScreenshot: (image_base64) => request('/api/ocr/score-image', { method: 'POST', body: { image_base64 } }),
  downloadExport: async (format = 'json') => {
    const headers = {};
    const editToken = getStoredEditToken();
    if (editToken) headers['X-Edit-Token'] = editToken;
    const resp = await fetch(`/api/export?format=${encodeURIComponent(format)}`, {
      credentials: 'include',
      headers
    });
    if (!resp.ok) throw new Error('导出失败');
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scores-${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
};
