/**
 * Local HTTP server for Phase 0 UI/testing. Uses Node's built-in SQLite,
 * no wrangler install or Cloudflare account required.
 *
 *   node services/dev-server.mjs        -> http://127.0.0.1:8787
 *   NYXIH_SERVICES_PORT=8788 ...
 *   ADMIN_TOKEN=... (default: dev-admin-not-for-production)
 */
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './src/app.js';
import { createSqliteD1 } from './src/node-d1.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.NYXIH_SERVICES_PORT || 8787);
const dbFile =
  process.env.NYXIH_SERVICES_DB || path.join(here, '.local', 'nyxih-services.sqlite');
const adminToken = process.env.ADMIN_TOKEN || 'dev-admin-not-for-production';
const db = createSqliteD1({ file: dbFile });
const app = createApp({ DB: db, ADMIN_TOKEN: adminToken });

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request(`http://${req.headers.host || `127.0.0.1:${port}`}${req.url}`, {
      method: req.method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : body
    });
    const response = await app.fetch(request);
    const headers = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
    console.log(`${req.method} ${req.url} -> ${response.status}`);
  } catch (error) {
    console.error('local server error', error);
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: { code: 'local_error', message: error.message } }));
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Nyxih Services local API: http://127.0.0.1:${port}`);
  console.log(`SQLite: ${dbFile}`);
  console.log(`Admin token: ${adminToken}`);
});
