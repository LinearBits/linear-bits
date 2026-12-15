import { performance } from 'node:perf_hooks';

const loopbackHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function assertLoopbackURL(rawURL) {
  const parsed = new URL(rawURL);
  if (parsed.protocol !== 'http:' || !loopbackHosts.has(parsed.hostname)) {
    throw new Error(`stress target must be loopback HTTP, received ${parsed.origin}`);
  }
  return parsed.origin;
}

export async function request({
  baseUrl,
  path,
  method = 'GET',
  origin,
  cookie,
  ip,
  body,
  headers = {},
  timeoutMs = 5000
}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error(`request timed out after ${timeoutMs}ms`)), timeoutMs);
  const startedAt = performance.now();
  try {
    const requestHeaders = { Accept: 'application/json', ...headers };
    if (origin) requestHeaders.Origin = origin;
    if (cookie) requestHeaders.Cookie = cookie;
    if (ip) requestHeaders['X-Forwarded-For'] = ip;
    if (body !== undefined) requestHeaders['Content-Type'] = requestHeaders['Content-Type'] ?? 'application/json';
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : requestHeaders['Content-Type'] === 'application/json' ? JSON.stringify(body) : body,
      signal: controller.signal
    });
    const text = await response.text();
    const contentType = response.headers.get('content-type') ?? '';
    let parsedBody = text;
    if (contentType.includes('json') && text !== '') {
      try {
        parsedBody = JSON.parse(text);
      } catch {
        parsedBody = null;
      }
    }
    return {
      status: response.status,
      durationMs: performance.now() - startedAt,
      bytes: Buffer.byteLength(text),
      body: parsedBody,
      contentType,
      cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '',
      retryAfter: response.headers.get('retry-after') ?? ''
    };
  } catch (error) {
    return {
      status: 0,
      durationMs: performance.now() - startedAt,
      bytes: 0,
      body: null,
      contentType: '',
      cookie: '',
      retryAfter: '',
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function requireResponse(options, expectedStatuses, label) {
  const response = await request(options);
  if (!expectedStatuses.includes(response.status)) {
    throw new Error(`${label} failed with HTTP ${response.status}${response.error ? `: ${response.error}` : ''}`);
  }
  return response;
}

export async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
}
