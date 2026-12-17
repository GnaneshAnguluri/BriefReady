// Vercel Serverless Function: /api/auth
// Freelancer Sign Up / Sign In / Session Verification using salted scrypt + HMAC-SHA256.
// Persists users in Upstash Redis / Vercel KV when configured, with an in-memory fallback.

import crypto from 'node:crypto';
import { getRedisConfig, redisFetch } from './_redis.js';

const memUsers = (globalThis.__briefreadyUsers ||= new Map());
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

function getTokenSecret() {
  return (
    process.env.AUTH_SECRET ||
    process.env.GEMINI_API_KEY ||
    (globalThis.__briefreadyEphemeralSecret ||= crypto.randomBytes(32).toString('hex'))
  );
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password, salt, expectedHash) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function signToken(user) {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getTokenSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', getTokenSecret()).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed?.sub || !parsed?.exp || parsed.exp < Date.now()) return null;
    return { id: parsed.sub, email: parsed.email, name: parsed.name };
  } catch {
    return null;
  }
}

async function getUser(email) {
  const redis = getRedisConfig();
  if (redis) {
    const key = encodeURIComponent(`briefready:user:${email}`);
    const data = await redisFetch(redis, `/get/${key}`);
    if (!data?.result) return { user: null, mode: 'redis' };
    const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
    return { user: parsed, mode: 'redis' };
  }
  return { user: memUsers.get(email) || null, mode: 'memory' };
}

async function saveUser(user) {
  const redis = getRedisConfig();
  if (redis) {
    const rawKey = `briefready:user:${user.email}`;
    await redisFetch(redis, '', 'POST', JSON.stringify(['SET', rawKey, JSON.stringify(user)]));
    return 'redis';
  }
  if (memUsers.size >= 1000) {
    memUsers.delete(memUsers.keys().next().value);
  }
  memUsers.set(user.email, user);
  return 'memory';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const action = typeof req.body?.action === 'string' ? req.body.action : '';

  if (action === 'verify') {
    const user = verifyToken(req.body?.token);
    if (!user) return res.status(401).json({ valid: false });
    return res.status(200).json({ valid: true, user });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  if (action === 'signup') {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ') : '';
    if (name.length < 2 || name.length > 60) {
      return res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    try {
      const existing = await getUser(email);
      if (existing.user) {
        return res.status(409).json({
          code: 'EMAIL_EXISTS',
          error: 'An account with this email already exists. Please sign in instead.',
        });
      }

      const { salt, hash } = hashPassword(password);
      const userRecord = {
        id: `u_${crypto.createHash('sha256').update(email).digest('hex').slice(0, 16)}`,
        name,
        email,
        salt,
        hash,
        createdAt: Date.now(),
      };
      const mode = await saveUser(userRecord);
      const publicUser = { id: userRecord.id, name: userRecord.name, email: userRecord.email };
      return res.status(201).json({
        user: publicUser,
        token: signToken(publicUser),
        mode,
      });
    } catch (err) {
      return res.status(502).json({ error: err?.message || 'Unable to create account.' });
    }
  }

  if (action === 'signin') {
    if (!password) {
      return res.status(400).json({ error: 'Please enter your password.' });
    }

    try {
      const { user: userRecord, mode } = await getUser(email);
      if (!userRecord) {
        return res.status(404).json({
          code: 'USER_NOT_FOUND',
          error: 'No account found with this email. Please sign up first.',
        });
      }
      if (!verifyPassword(password, userRecord.salt, userRecord.hash)) {
        return res.status(401).json({
          code: 'BAD_PASSWORD',
          error: 'Incorrect email or password.',
        });
      }
      const publicUser = { id: userRecord.id, name: userRecord.name, email: userRecord.email };
      return res.status(200).json({
        user: publicUser,
        token: signToken(publicUser),
        mode,
      });
    } catch (err) {
      return res.status(502).json({ error: err?.message || 'Unable to sign in.' });
    }
  }

  return res.status(400).json({ error: 'Invalid auth action.' });
}
