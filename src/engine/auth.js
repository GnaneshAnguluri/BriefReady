// Freelancer authentication manager: uses /api/auth when available with browser-local fallback.

const SESSION_KEY = 'briefready_session_v1';
const LOCAL_USERS_KEY = 'briefready_local_users_v1';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

function safeStorage() {
  return typeof localStorage !== 'undefined' ? localStorage : null;
}

function readJson(key, fallback) {
  const store = safeStorage();
  if (!store) return fallback;
  try {
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  const store = safeStorage();
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota or private mode failures */
  }
}

function makeSalt() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

async function digestSalted(password, salt) {
  const input = `${salt}:${password}:briefready-v1`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(input);
    const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
    return `s256:${Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  // Fallback for non-HTTPS LAN / environments without crypto.subtle
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `fb:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function makeUserId(email) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < email.length; i++) {
    const c = email.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + 31), 0x85ebca6b) >>> 0;
  }
  return `u_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

async function saveLocalUser({ id, name, email, password }) {
  const users = readJson(LOCAL_USERS_KEY, {});
  const salt = makeSalt();
  const hash = await digestSalted(password, salt);
  users[email] = { id: id || makeUserId(email), name, email, salt, hash, updatedAt: Date.now() };
  writeJson(LOCAL_USERS_KEY, users);
  return users[email];
}

function saveSession(session) {
  writeJson(SESSION_KEY, session);
  return session;
}

export function getProjectsStorageKey(user) {
  if (!user || user.isGuest || user.id === 'guest') {
    return {
      projectsKey: 'briefready-projects:v1',
      legacyKey: 'briefready-enhanced:v2',
    };
  }
  return {
    projectsKey: `briefready-projects:${user.id}`,
    legacyKey: null,
  };
}

export function validateSignUp({ name = '', email = '', password = '', confirmPassword = '' }) {
  const cleanName = String(name).trim().replace(/\s+/g, ' ');
  const cleanEmail = String(email).trim().toLowerCase();
  const pw = String(password);

  if (cleanName.length < 2) {
    return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
  }
  if (!EMAIL_RE.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (pw.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }
  if (confirmPassword !== undefined && confirmPassword !== '' && pw !== confirmPassword) {
    return { ok: false, error: 'Passwords do not match.' };
  }
  if (confirmPassword === '' && pw.length >= 6) {
    return { ok: false, error: 'Please confirm your password.' };
  }
  return { ok: true, error: null, normalized: { name: cleanName, email: cleanEmail, password: pw } };
}

export function validateSignIn({ email = '', password = '' }) {
  const cleanEmail = String(email).trim().toLowerCase();
  const pw = String(password);
  if (!EMAIL_RE.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!pw) {
    return { ok: false, error: 'Please enter your password.' };
  }
  return { ok: true, error: null, normalized: { email: cleanEmail, password: pw } };
}

export function getCurrentSession() {
  const sess = readJson(SESSION_KEY, null);
  if (!sess?.user?.id) return null;
  if (sess.isGuest || sess.user.isGuest) {
    signOut();
    return null;
  }
  if (sess.expiresAt && sess.expiresAt < Date.now()) {
    signOut();
    return null;
  }
  return sess;
}

export function signOut() {
  const store = safeStorage();
  if (!store) return;
  try {
    store.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function continueAsGuest() {
  // Guest sessions are intentionally ephemeral so reopening the app shows the login page.
  signOut();
  return {
    user: { id: 'guest', name: 'Guest Freelancer', email: '', isGuest: true },
    token: '',
    isGuest: true,
    signedInAt: Date.now(),
  };
}

export async function signUp({ name, email, password, confirmPassword }) {
  const check = validateSignUp({ name, email, password, confirmPassword });
  if (!check.ok) throw new Error(check.error);
  const { name: cleanName, email: cleanEmail, password: pw } = check.normalized;

  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'signup', name: cleanName, email: cleanEmail, password: pw }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409 || res.status === 400) {
      throw new Error(data.error || 'Unable to create account.');
    }
    if (res.ok && data?.user) {
      await saveLocalUser({ id: data.user.id, name: data.user.name, email: data.user.email, password: pw });
      return saveSession({
        user: { ...data.user, isGuest: false },
        token: data.token || '',
        mode: data.mode || 'server',
        isGuest: false,
        signedInAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS,
      });
    }
  } catch (err) {
    if (err?.message && /already exists|valid email|least 6|at least 2/i.test(err.message)) {
      throw err;
    }
    // Fall through to local browser storage when server auth is unreachable/offline
  }

  const users = readJson(LOCAL_USERS_KEY, {});
  if (users[cleanEmail]) {
    throw new Error('An account with this email already exists on this browser. Please sign in.');
  }
  const created = await saveLocalUser({ name: cleanName, email: cleanEmail, password: pw });
  return saveSession({
    user: { id: created.id, name: created.name, email: created.email, isGuest: false },
    token: 'local',
    mode: 'local',
    isGuest: false,
    signedInAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
}

export async function signIn({ email, password }) {
  const check = validateSignIn({ email, password });
  if (!check.ok) throw new Error(check.error);
  const { email: cleanEmail, password: pw } = check.normalized;

  let allowLocalFallback = true;
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'signin', email: cleanEmail, password: pw }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.user) {
      await saveLocalUser({ id: data.user.id, name: data.user.name, email: data.user.email, password: pw });
      return saveSession({
        user: { ...data.user, isGuest: false },
        token: data.token || '',
        mode: data.mode || 'server',
        isGuest: false,
        signedInAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS,
      });
    }
    if (res.status === 401 || data?.code === 'BAD_PASSWORD') {
      allowLocalFallback = false;
      throw new Error(data.error || 'Incorrect email or password.');
    }
  } catch (err) {
    if (!allowLocalFallback) throw err;
  }

  const users = readJson(LOCAL_USERS_KEY, {});
  const localUser = users[cleanEmail];
  if (!localUser) {
    throw new Error('No account found with this email. Please sign up first.');
  }
  const attemptHash = await digestSalted(pw, localUser.salt);
  if (attemptHash !== localUser.hash) {
    throw new Error('Incorrect email or password.');
  }

  return saveSession({
    user: { id: localUser.id, name: localUser.name, email: localUser.email, isGuest: false },
    token: 'local',
    mode: 'local',
    isGuest: false,
    signedInAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
}
