// Vercel Serverless Function: /api/reply
// Relays client form submissions back to the freelancer screen without manual pasting.
// Uses Upstash Redis / Vercel KV when configured, with an in-memory fallback for warm/local runs.

import { getRedisConfig, redisFetch } from './_redis.js';

const memStore = (globalThis.__briefreadyReplyStore ||= new Map());
const RID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

function pruneMemory() {
  const now = Date.now();
  for (const [k, v] of memStore.entries()) {
    if (now - v.receivedAt > 24 * 60 * 60 * 1000) memStore.delete(k);
  }
  while (memStore.size > 500) {
    const firstKey = memStore.keys().next().value;
    memStore.delete(firstKey);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'POST') {
    const rid = typeof req.body?.rid === 'string' ? req.body.rid.trim() : '';
    const replyText = typeof req.body?.replyText === 'string' ? req.body.replyText.trim() : '';
    if (!RID_RE.test(rid)) {
      return res.status(400).json({ error: 'Valid reply channel ID (rid) is required.' });
    }
    if (!replyText) {
      return res.status(400).json({ error: 'Reply text is required.' });
    }

    const payload = {
      replyText: replyText.slice(0, 8000),
      receivedAt: Date.now(),
    };

    const redis = getRedisConfig();
    if (redis) {
      try {
        const rawKey = `briefready:reply:${rid}`;
        await redisFetch(
          redis,
          '',
          'POST',
          JSON.stringify(['SET', rawKey, JSON.stringify(payload), 'EX', 604800])
        );
        return res.status(200).json({ ok: true, mode: 'redis', receivedAt: payload.receivedAt });
      } catch (err) {
        return res.status(502).json({ error: err.message });
      }
    }

    pruneMemory();
    memStore.set(rid, payload);
    return res.status(200).json({ ok: true, mode: 'memory', receivedAt: payload.receivedAt });
  }

  if (req.method === 'GET') {
    const rid = typeof req.query?.rid === 'string' ? req.query.rid.trim() : '';
    if (!RID_RE.test(rid)) {
      return res.status(400).json({ error: 'Valid rid query parameter is required.' });
    }

    const redis = getRedisConfig();
    if (redis) {
      try {
        const key = encodeURIComponent(`briefready:reply:${rid}`);
        const data = await redisFetch(redis, `/get/${key}`);
        if (!data?.result) {
          return res.status(200).json({ found: false, mode: 'redis' });
        }
        const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
        return res.status(200).json({
          found: true,
          mode: 'redis',
          replyText: parsed.replyText,
          receivedAt: parsed.receivedAt,
        });
      } catch (err) {
        return res.status(502).json({ error: err.message });
      }
    }

    const entry = memStore.get(rid);
    if (!entry) {
      return res.status(200).json({ found: false, mode: 'memory' });
    }
    return res.status(200).json({
      found: true,
      mode: 'memory',
      replyText: entry.replyText,
      receivedAt: entry.receivedAt,
    });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
