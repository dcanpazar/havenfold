import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

export class ImportError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function inV4Range(address, base, bits) {
  const number = (s) => s.split('.').reduce((n, octet) => (n * 256 + Number(octet)) >>> 0, 0);
  return (number(address) >>> (32 - bits)) === (number(base) >>> (32 - bits));
}

export function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    return ![
      ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10],
      ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
      ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24],
      ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
      ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
    ].some(([base, bits]) => inV4Range(address, base, bits));
  }
  if (family !== 6) return false;
  // Only global unicast; exclude protocol assignments, documentation and 6to4.
  const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const first = parseInt(canonical.split(':')[0], 16);
  if (!Number.isInteger(first) || first < 0x2000 || first > 0x3fff) return false;
  const groups = canonical.split(':');
  const second = parseInt(groups[1] || '0', 16);
  if (first === 0x2001 && (second <= 0x1ff || second === 0xdb8)) return false;
  if (first === 0x2002 || (first === 0x3fff && second <= 0xfff)) return false;
  return true;
}

function validateUrl(input) {
  let url;
  try {
    if (typeof input !== 'string' || input.length > 2048) throw new Error();
    url = new URL(input);
  } catch {
    throw new ImportError('INVALID_URL', 'Provide a valid HTTP(S) product URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      (url.port && url.port !== (url.protocol === 'https:' ? '443' : '80'))) {
    throw new ImportError('INVALID_URL', 'Only HTTP(S) URLs without credentials or nonstandard ports are allowed.');
  }
  url.hash = '';
  return url;
}

async function resolvePublic(url, deadline, lookup = dnsLookup) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const literalFamily = net.isIP(host);
  let addresses;
  try {
    addresses = literalFamily ? [{ address: host, family: literalFamily }] :
      await withDeadline(lookup(host, { all: true, verbatim: true }), deadline);
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError('FETCH_FAILED', 'Could not resolve the product site.', 502);
  }
  if (!addresses.length || addresses.some(({ address, family }) =>
    net.isIP(address) !== family || !isPublicAddress(address))) {
    throw new ImportError('UNSAFE_URL', 'The URL resolves to a non-public address.', 400);
  }
  return addresses[0];
}

function withDeadline(promise, deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return Promise.reject(new ImportError('TIMEOUT', 'Product site timed out.', 504));
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new ImportError('TIMEOUT', 'Product site timed out.', 504)), remaining);
    }),
  ]).finally(() => clearTimeout(timer));
}

function requestPage(url, address, deadline) {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      reject(new ImportError('TIMEOUT', 'Product site timed out.', 504));
      return;
    }
    const request = (url.protocol === 'https:' ? https : http).request(url, {
      method: 'GET',
      agent: false,
      family: address.family,
      autoSelectFamily: false,
      headers: { accept: 'text/html,application/xhtml+xml', 'accept-encoding': 'identity', 'user-agent': 'ProductMetadataImport/1.0' },
      lookup: (_hostname, _options, callback) => callback(null, address.address, address.family),
    }, (response) => {
      const status = response.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        resolve({ status, location: response.headers.location });
        return;
      }
      if (status < 200 || status >= 300) {
        response.destroy();
        reject(new ImportError('UPSTREAM_HTTP_ERROR', `Product site returned HTTP ${status}.`, 502));
        return;
      }
      const contentType = (response.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!['text/html', 'application/xhtml+xml'].includes(contentType) ||
          (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity')) {
        response.destroy();
        reject(new ImportError('UNSUPPORTED_CONTENT', 'Product site did not return uncompressed HTML.', 422));
        return;
      }
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          response.destroy();
          reject(new ImportError('TOO_LARGE', 'Product page exceeds the size limit.', 502));
        } else chunks.push(chunk);
      });
      response.on('end', () => resolve({ status, html: Buffer.concat(chunks).toString('utf8') }));
      response.on('error', () => reject(new ImportError('FETCH_FAILED', 'Failed to read the product page.', 502)));
      response.on('aborted', () => reject(new ImportError('FETCH_FAILED', 'Product page response was interrupted.', 502)));
    });
    const timer = setTimeout(() => request.destroy(new ImportError('TIMEOUT', 'Product site timed out.', 504)), remaining);
    request.on('close', () => clearTimeout(timer));
    request.on('error', (error) => reject(error instanceof ImportError ? error :
      new ImportError('FETCH_FAILED', 'Could not access the product site.', 502)));
    request.end();
  });
}

const units = new Map([
  ['cm', 1], ['cmt', 1], ['centimeter', 1], ['centimeters', 1], ['centimetre', 1], ['centimetres', 1],
  ['mm', 0.1], ['mmt', 0.1], ['millimeter', 0.1], ['millimeters', 0.1],
  ['m', 100], ['mtr', 100], ['meter', 100], ['meters', 100], ['metre', 100], ['metres', 100],
  ['in', 2.54], ['inh', 2.54], ['inch', 2.54], ['inches', 2.54],
  ['ft', 30.48], ['fot', 30.48], ['foot', 30.48], ['feet', 30.48],
]);

function dimension(value) {
  let amount, unit;
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d+(?:[.,]\d+)?)\s*([a-z]+)$/i);
    if (!match) return null;
    [, amount, unit] = match;
  } else if (value && typeof value === 'object' && !Array.isArray(value)) {
    amount = value.value;
    unit = value.unitCode ?? value.unitText;
    if ((typeof amount !== 'number' && typeof amount !== 'string') ||
        !/^\d+(?:[.,]\d+)?$/.test(String(amount).trim()) || typeof unit !== 'string') return null;
  } else return null;
  const factor = units.get(unit.trim().toLowerCase());
  const result = Number(String(amount).trim().replace(',', '.')) * factor;
  return factor && Number.isFinite(result) && result > 0 ? Math.round(result * 10000) / 10000 : null;
}

export function extractProduct(html) {
  const products = [];
  function visit(value) {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
    if (types.some((type) => typeof type === 'string' && /^(?:https?:\/\/schema\.org\/)?Product$/i.test(type))) products.push(value);
    if (value['@graph']) visit(value['@graph']);
  }
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)(?=\s|$)/i.test(match[1])) continue;
    try { visit(JSON.parse(match[2])); } catch { /* Invalid JSON-LD is ignored. */ }
  }
  for (const product of products) {
    const data = {
      name: typeof product.name === 'string' && product.name.trim() ? product.name.trim() : null,
      widthCm: dimension(product.width),
      heightCm: dimension(product.height),
      depthCm: dimension(product.depth),
    };
    if (Object.values(data).some((value) => value !== null)) return data;
  }
  return null;
}

export async function importProduct(input, options = {}) {
  let url = validateUrl(input);
  const sourceUrl = url.href;
  const deadline = Date.now() + TIMEOUT_MS;
  for (let redirects = 0; ; redirects++) {
    const address = await resolvePublic(url, deadline, options.lookup);
    const page = await (options.requestPage || requestPage)(url, address, deadline);
    if (page.location !== undefined || [301, 302, 303, 307, 308].includes(page.status)) {
      if (!page.location || redirects >= MAX_REDIRECTS) throw new ImportError('REDIRECT_ERROR', 'Product site has an invalid or excessive redirect.', 502);
      let next;
      try { next = new URL(page.location, url); } catch { throw new ImportError('REDIRECT_ERROR', 'Product site returned an invalid redirect.', 502); }
      url = validateUrl(next.href);
      continue;
    }
    const data = extractProduct(page.html);
    if (!data) throw new ImportError('NO_PRODUCT_DATA', 'No supported product metadata found; enter details manually.', 422);
    return { sourceUrl, ...data };
  }
}
