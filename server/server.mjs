import http from 'node:http';
import { importProduct, ImportError } from './product-import.mjs';

const MAX_BODY_BYTES = 4096;
const allowedHosts = new Set(['127.0.0.1:8787', '127.0.0.1:5173']);
const allowedOrigins = new Set(['http://127.0.0.1:8787', 'http://127.0.0.1:5173']);

export function createServer(importer = importProduct) {
  let active = 0;
  const server = http.createServer((req, res) => {
    function send(status, body) {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(JSON.stringify(body));
    }
    if (!allowedHosts.has(req.headers.host) || (req.headers.origin && !allowedOrigins.has(req.headers.origin))) {
      req.resume();
      send(403, { error: { code: 'FORBIDDEN', message: 'Host or origin is not allowed.' } });
      return;
    }
    if (req.url !== '/api/product-import' || req.method !== 'POST') {
      req.resume();
      send(404, { error: { code: 'NOT_FOUND', message: 'Endpoint not found.' } });
      return;
    }
    if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?\s*$/i.test(req.headers['content-type'] || '')) {
      req.resume();
      send(415, { error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Use application/json.' } });
      return;
    }
    if (active >= 8) {
      req.resume();
      send(429, { error: { code: 'BUSY', message: 'Too many imports; try again.' } });
      return;
    }
    active++;
    let started = false;
    let released = false;
    function release() {
      if (!released) { released = true; active--; }
    }
    req.on('error', () => { if (!started) release(); });
    res.once('close', () => { if (!started) release(); });
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        send(413, { error: { code: 'BODY_TOO_LARGE', message: 'Request body is too large.' } });
      } else if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', async () => {
      if (tooLarge) return;
      started = true;
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!body || typeof body !== 'object' || Array.isArray(body) ||
            Object.keys(body).length !== 1 || typeof body.url !== 'string') {
          throw new ImportError('INVALID_REQUEST', 'Expected JSON object with a single url string.');
        }
        send(200, await importer(body.url));
      } catch (error) {
        if (error instanceof SyntaxError) error = new ImportError('INVALID_REQUEST', 'Invalid JSON body.');
        if (!(error instanceof ImportError)) error = new ImportError('INTERNAL_ERROR', 'Product import failed.', 500);
        send(error.status, { error: { code: error.code, message: error.message } });
      } finally {
        release();
      }
    });
  });
  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  return server;
}
