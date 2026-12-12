import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { extractProduct, importProduct, isPublicAddress } from './product-import.mjs';
import { createServer } from './server.mjs';

const page = (value) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;

test('extracts only explicit product dimensions with supported units', () => {
  const html = page({ '@graph': [
    { '@type': 'WebSite', name: 'Store' },
    { '@type': ['Thing', 'Product'], name: ' Sofa ', width: '2,5 m',
      height: { '@type': 'QuantitativeValue', value: 30, unitCode: 'INH' },
      depth: { value: '800', unitText: 'mm' } },
  ] });
  assert.deepEqual(extractProduct(html), { name: 'Sofa', widthCm: 250, heightCm: 76.2, depthCm: 80 });
  assert.deepEqual(extractProduct(page({ '@type': 'Product', name: 'Chair', width: 10, height: '10 x 20 cm', depth: { value: 1, unitCode: 'unknown' } })),
    { name: 'Chair', widthCm: null, heightCm: null, depthCm: null });
  assert.equal(extractProduct('<script type="application/ld+json">{bad}</script><title>Chair 10 cm</title>'), null);
});

test('rejects special-use IPv4 and IPv6 including mapped and transition addresses', () => {
  for (const address of ['127.0.0.1', '10.1.2.3', '100.64.1.1', '169.254.169.254',
    '172.31.0.1', '192.168.1.1', '192.0.2.1', '198.18.1.1', '224.0.0.1',
    '::1', '::ffff:8.8.8.8', 'fc00::1', 'fe80::1', '2001:db8::1', '2002:0808:0808::1', '3fff::1']) {
    assert.equal(isPublicAddress(address), false, address);
  }
  for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) {
    assert.equal(isPublicAddress(address), true, address);
  }
});

test('validates each redirect and pins public DNS results', async () => {
  let requests = 0;
  const lookup = async (host) => host === 'safe.example'
    ? [{ address: '8.8.8.8', family: 4 }]
    : [{ address: '127.0.0.1', family: 4 }];
  const requestPage = async (url, address) => {
    requests++;
    assert.equal(url.hostname, 'safe.example');
    assert.equal(address.address, '8.8.8.8');
    return { status: 302, location: 'http://internal.example/' };
  };
  await assert.rejects(importProduct('https://safe.example/product', { lookup, requestPage }), { code: 'UNSAFE_URL' });
  assert.equal(requests, 1);
  await assert.rejects(importProduct('https://safe.example/', {
    lookup: async () => [{ address: '8.8.8.8', family: 4 }, { address: '::1', family: 6 }],
    requestPage,
  }), { code: 'UNSAFE_URL' });
  for (const url of ['file:///etc/passwd', 'http://127.1/', 'https://user:pass@example.com/', 'http://example.com:8080/']) {
    await assert.rejects(importProduct(url, { lookup, requestPage }));
  }
});

test('returns product metadata and reports missing product data and redirect loops', async () => {
  const lookup = async () => [{ address: '8.8.8.8', family: 4 }];
  const result = await importProduct('https://example.com/item#section', {
    lookup, requestPage: async () => ({ status: 200, html: page({ '@type': 'Product', name: 'Table', width: '1 m' }) }),
  });
  assert.deepEqual(result, { sourceUrl: 'https://example.com/item', name: 'Table', widthCm: 100, heightCm: null, depthCm: null });
  await assert.rejects(importProduct('https://example.com/', { lookup, requestPage: async () => ({ status: 200, html: '<title>No data</title>' }) }), { code: 'NO_PRODUCT_DATA' });
  await assert.rejects(importProduct('https://example.com/', { lookup, requestPage: async () => ({ status: 302, location: '/' }) }), { code: 'REDIRECT_ERROR' });
});

test('upstream transport pins DNS and rejects HTTP failures and oversized pages', async (t) => {
  let status = 200;
  let content = page({ '@type': 'Product', name: 'Sofa' });
  t.mock.method(http, 'request', (url, options, callback) => {
    assert.equal(url.hostname, 'store.example');
    assert.equal(options.family, 4);
    options.lookup('store.example', {}, (error, address, family) => {
      assert.equal(error, null);
      assert.equal(address, '8.8.8.8');
      assert.equal(family, 4);
    });
    const request = new EventEmitter();
    request.end = () => {
      const response = Readable.from([Buffer.from(content)]);
      response.statusCode = status;
      response.headers = { 'content-type': 'text/html' };
      callback(response);
      response.once('close', () => request.emit('close'));
      response.once('end', () => request.emit('close'));
    };
    request.destroy = (error) => { request.emit('error', error); request.emit('close'); };
    return request;
  });
  const options = { lookup: async () => [{ address: '8.8.8.8', family: 4 }] };
  assert.equal((await importProduct('http://store.example/', options)).name, 'Sofa');
  status = 403;
  await assert.rejects(importProduct('http://store.example/', options), { code: 'UPSTREAM_HTTP_ERROR', message: 'Product site returned HTTP 403.' });
  status = 200;
  content = 'x'.repeat(1_000_001);
  await assert.rejects(importProduct('http://store.example/', options), { code: 'TOO_LARGE' });
});

test('HTTP endpoint validates requests and returns structured errors', async (t) => {
  const server = createServer(async (url) => {
    if (url === 'bad') throw Object.assign(new Error('Unexpected'), { status: 200 });
    return { sourceUrl: url, name: null, widthCm: null, heightCm: null, depthCm: null };
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  async function send(body, headers = {}, path = '/api/product-import') {
    return new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: server.address().port, path, method: 'POST',
        headers: { host: '127.0.0.1:8787', 'content-type': 'application/json', ...headers } }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks)) }));
      });
      req.on('error', reject);
      req.end(body);
    });
  }
  assert.equal((await send('{"url":"https://example.com"}')).status, 200);
  assert.equal((await send('{}')).body.error.code, 'INVALID_REQUEST');
  assert.equal((await send('{')).status, 400);
  assert.equal((await send('{"url":"bad"}')).status, 500);
  assert.equal((await send('{"url":"x"}', { origin: 'https://attacker.example' })).status, 403);
  assert.equal((await send('{"url":"x"}', { host: 'attacker.example' })).status, 403);
  assert.equal((await send('url=x', { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await send('x'.repeat(4097))).status, 413);
  assert.equal((await send('{}', {}, '/other')).status, 404);
});

test('real endpoint rejects loopback destinations', async (t) => {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const result = await new Promise((resolve, reject) => {
    const request = http.request({
      host: '127.0.0.1', port: server.address().port, path: '/api/product-import', method: 'POST',
      headers: { host: '127.0.0.1:8787', 'content-type': 'application/json' },
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(Buffer.concat(chunks)) }));
    });
    request.on('error', reject);
    request.end(JSON.stringify({ url: 'http://127.0.0.1/' }));
  });
  assert.equal(result.status, 400);
  assert.equal(result.body.error.code, 'UNSAFE_URL');
});
