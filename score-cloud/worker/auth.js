const DEFAULT_PIN = '888888';
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const COOKIE_NAME = 'st_edit_token';

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomToken(bytesLen = 18) {
  const bytes = new Uint8Array(bytesLen);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

async function hmacSign(secret, payload) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return toHex(sig);
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function getConfigMap(db) {
  const rows = await db.prepare('SELECT key, value FROM app_config').all();
  const map = {};
  for (const row of rows.results || []) {
    map[row.key] = row.value;
  }
  return map;
}

export async function setConfigValue(db, key, value) {
  await db
    .prepare(
      `INSERT INTO app_config (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    )
    .bind(key, String(value))
    .run();
}

export async function ensureInitializedConfig(env) {
  const db = env.DB;
  const cfg = await getConfigMap(db);
  if (!cfg.edit_pin_salt || !cfg.edit_pin_hash) {
    const salt = randomToken(16);
    const initialPin = env.DEFAULT_EDIT_PIN || DEFAULT_PIN;
    const hash = await sha256Hex(`${salt}:${initialPin}`);
    await setConfigValue(db, 'edit_pin_salt', salt);
    await setConfigValue(db, 'edit_pin_hash', hash);
    await setConfigValue(db, 'has_default_pin', initialPin === DEFAULT_PIN ? '1' : '0');
    cfg.edit_pin_salt = salt;
    cfg.edit_pin_hash = hash;
    cfg.has_default_pin = initialPin === DEFAULT_PIN ? '1' : '0';
  }
  if (!cfg.session_secret) {
    const secret = randomToken(32);
    await setConfigValue(db, 'session_secret', secret);
    cfg.session_secret = secret;
  }
  if (!cfg.share_token) {
    const shareToken = randomToken(16);
    await setConfigValue(db, 'share_token', shareToken);
    cfg.share_token = shareToken;
  }
  if (cfg.share_enabled === undefined) {
    await setConfigValue(db, 'share_enabled', '1');
    cfg.share_enabled = '1';
  }
  if (!cfg.student_name) {
    await setConfigValue(db, 'student_name', '成长成绩单');
    cfg.student_name = '成长成绩单';
  }
  if (cfg.has_default_pin === undefined) {
    await setConfigValue(db, 'has_default_pin', '1');
    cfg.has_default_pin = '1';
  }
  return cfg;
}

function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) result[k] = decodeURIComponent(v);
  }
  return result;
}

async function createEditToken(secret) {
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const nonce = randomToken(8);
  const payload = `edit.${exp}.${nonce}`;
  const sig = await hmacSign(secret, payload);
  return `${payload}.${sig}`;
}

async function verifyEditToken(token, secret) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 4) return false;
  const [role, expStr, nonce, sig] = parts;
  if (role !== 'edit') return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expectedSig = await hmacSign(secret, `${role}.${expStr}.${nonce}`);
  return timingSafeEqual(sig, expectedSig);
}

export async function resolveAuth(request, env) {
  const cfg = await ensureInitializedConfig(env);
  const url = new URL(request.url);
  const cookies = parseCookies(request.headers.get('Cookie'));
  const editToken = request.headers.get('X-Edit-Token') || cookies[COOKIE_NAME] || '';

  if (editToken && (await verifyEditToken(editToken, cfg.session_secret))) {
    return { mode: 'edit', cfg };
  }

  const shareToken = request.headers.get('X-Share-Token') || url.searchParams.get('share') || '';
  if (shareToken && cfg.share_enabled === '1' && timingSafeEqual(shareToken, cfg.share_token)) {
    return { mode: 'readonly', cfg };
  }

  return { mode: 'locked', cfg };
}

export async function verifyPinAndIssueToken(pin, env, request) {
  const cfg = await ensureInitializedConfig(env);
  const candidate = String(pin || '').trim();
  if (!candidate) return { ok: false, error: '请输入口令' };

  const hash = await sha256Hex(`${cfg.edit_pin_salt}:${candidate}`);
  if (!timingSafeEqual(hash, cfg.edit_pin_hash)) {
    return { ok: false, error: '口令不正确' };
  }

  const token = await createEditToken(cfg.session_secret);
  const isHttps = new URL(request.url).protocol === 'https:';
  const secureAttr = isHttps ? '; Secure' : '';
  const cookie = `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TOKEN_TTL_SECONDS}${secureAttr}`;
  return { ok: true, token, cookie, cfg };
}

export function buildLogoutCookie(request) {
  const isHttps = new URL(request.url).protocol === 'https:';
  const secureAttr = isHttps ? '; Secure' : '';
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}`;
}

export async function updatePin(currentPin, newPin, env) {
  const cfg = await ensureInitializedConfig(env);
  const cur = String(currentPin || '').trim();
  const next = String(newPin || '').trim();
  if (next.length < 4 || next.length > 20) {
    return { ok: false, error: '新口令长度需在 4 到 20 位之间' };
  }
  const curHash = await sha256Hex(`${cfg.edit_pin_salt}:${cur}`);
  if (!timingSafeEqual(curHash, cfg.edit_pin_hash)) {
    return { ok: false, error: '当前口令不正确' };
  }

  const newSalt = randomToken(16);
  const newHash = await sha256Hex(`${newSalt}:${next}`);
  const newSecret = randomToken(32);
  await setConfigValue(env.DB, 'edit_pin_salt', newSalt);
  await setConfigValue(env.DB, 'edit_pin_hash', newHash);
  await setConfigValue(env.DB, 'session_secret', newSecret);
  await setConfigValue(env.DB, 'has_default_pin', next === DEFAULT_PIN ? '1' : '0');

  const token = await createEditToken(newSecret);
  return { ok: true, token };
}

export async function rotateShareToken(env) {
  const nextToken = randomToken(16);
  await setConfigValue(env.DB, 'share_token', nextToken);
  return nextToken;
}
