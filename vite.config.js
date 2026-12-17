import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import replyHandler from './api/reply.js';

function localApiRelayPlugin() {
  return {
    name: 'local-reply-relay',
    configureServer(server) {
      server.middlewares.use('/api/reply', (req, res, next) => {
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
            Promise.resolve(replyHandler(req, resAdapter)).catch(next);
          });
          return;
        }
        Promise.resolve(replyHandler(req, resAdapter)).catch(next);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiRelayPlugin()],
});
