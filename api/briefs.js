// Vercel Serverless Function: /api/briefs
// Cloud persistence for each signed-in freelancer's client briefs (Redis/KV + memory fallback).

import { verifyToken } from './auth.js';
import { getRedisConfig, redisFetch } from './_redis.js';

const memBriefs = (globalThis.__briefreadyBriefs ||= new Map());

function getBearerToken(req) {
  const raw = req.headers?.authorization || req.headers?.Authorization || '';
  const m = String(raw).match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : '';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const token = getBearerToken(req);
  const user = verifyToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Valid session token is required.' });
  }

  const redis = getRedisConfig();
  const key = `briefready:briefs:${user.id}`;

  if (req.method === 'GET') {
    if (redis) {
      try {
        const data = await redisFetch(redis, `/get/${encodeURIComponent(key)}`);
        if (!data?.result) {
          return res.status(200).json({ activeId: null, list: [], mode: 'redis' });
        }
        const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
        return res.status(200).json({
          activeId: parsed?.activeId || null,
          list: Array.isArray(parsed?.list) ? parsed.list : [],
          mode: 'redis',
        });
      } catch (err) {
        return res.status(502).json({ error: err.message });
      }
    }
    const local = memBriefs.get(user.id);
    return res.status(200).json({
      activeId: local?.activeId || null,
      list: Array.isArray(local?.list) ? local.list : [],
      mode: 'memory',
    });
  }

  if (req.method === 'POST') {
    const activeId = typeof req.body?.activeId === 'string' ? req.body.activeId : null;
    const list = Array.isArray(req.body?.list) ? req.body.list.slice(0, 25) : null;
    if (!list) {
      return res.status(400).json({ error: 'Briefs list array is required.' });
    }
    const payload = { activeId, list, updatedAt: Date.now() };
    if (redis) {
      try {
        await redisFetch(redis, '', 'POST', JSON.stringify(['SET', key, JSON.stringify(payload)]));
        return res.status(200).json({ ok: true, mode: 'redis', updatedAt: payload.updatedAt });
      } catch (err) {
        return res.status(502).json({ error: err.message });
      }
    }
    if (memBriefs.size >= 500) memBriefs.delete(memBriefs.keys().next().value);
    memBriefs.set(user.id, payload);
    return res.status(200).json({ ok: true, mode: 'memory', updatedAt: payload.updatedAt });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
