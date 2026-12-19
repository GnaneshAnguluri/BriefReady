import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import analyzeHandler from './api/analyze.js';
import replyHandler from './api/reply.js';
import authHandler from './api/auth.js';
import briefsHandler from './api/briefs.js';

function mountApiMiddleware(middlewares, path, handler) {
  middlewares.use(path, (req, res, next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    req.query = Object.fromEntries(url.searchParams.entries());
    const sendJson = (status, data) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    };
    const resAdapter = {
      setHeader: (k, v) => res.setHeader(k, v),
      status: (code) => ({ json: (obj) => sendJson(code, obj) }),
    };

    if (req.method === 'POST') {
      let raw = '';
      req.on('data', (chunk) => (raw += chunk));
      req.on('end', () => {
        try {
          req.body = raw ? JSON.parse(raw) : {};
        } catch {
          req.body = {};
        }
        Promise.resolve(handler(req, resAdapter)).catch(next);
      });
      return;
    }
    Promise.resolve(handler(req, resAdapter)).catch(next);
  });
}

function localApiRelayPlugin() {
  return {
    name: 'local-api-relay',
    configureServer(server) {
      mountApiMiddleware(server.middlewares, '/api/analyze', analyzeHandler);
      mountApiMiddleware(server.middlewares, '/api/reply', replyHandler);
      mountApiMiddleware(server.middlewares, '/api/auth', authHandler);
      mountApiMiddleware(server.middlewares, '/api/briefs', briefsHandler);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const key of [
    'GEMINI_API_KEY',
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
    'KV_REST_API_URL',
    'KV_REST_API_TOKEN',
    'AUTH_SECRET',
  ]) {
    if (!process.env[key] && env[key]) {
      process.env[key] = env[key];
    }
  }
  return {
    plugins: [react(), localApiRelayPlugin()],
  };
});
