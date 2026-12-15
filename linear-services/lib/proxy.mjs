// The forward-fetch core every reverse-proxy Worker at the edge shares.
//
// Five Workers had their own copy of this block: build the upstream URL, strip
// the hop headers a client must not be able to spoof, set Host, stream the body
// for the methods that carry one, fetch with `redirect: 'manual'`. Copies drift,
// and two of them had: `linearpad-proxy` and `www-linearbits-redirect` ended the
// block with
//
//     return new Response(response.body, { status, statusText, headers });
//
// instead of returning what `fetch` gave back. That reconstruction looks
// harmless and is not:
//
//   - It drops `response.webSocket`. A 101 Switching Protocols response carries
//     the accepted socket on that property, and it is the only way to hand the
//     socket on; rebuilding the Response loses it and the upgrade dies at the
//     edge. linearbits.com serves the collaborative board over a WebSocket, so
//     this is the live failure mode, not a theoretical one.
//   - `new Response(body, { status: 101 | 204 | 304 })` throws or silently
//     discards the body, because those statuses are null-body statuses in the
//     fetch spec.
//   - A reconstructed response loses the `redirected` / response-type flags, and
//     a redirected response replayed for a request whose redirect mode is not
//     `follow` surfaces in the browser as a bare network error from the Service
//     Worker's FetchEvent rather than as the upstream status.
//
// So the contract of this module is one line long: `forwardRequest` returns the
// upstream Response object itself, unmodified. Every converted Worker asserts
// that identity in its own test, because the property is invisible in a
// response-body assertion and would be quietly lost again by the next edit.

/**
 * What an edge-fronted origin must never take from a visitor: the
 * `x-linearbits-*` family the Workers themselves set (edge secret, country), and
 * the Cloudflare request metadata a client could otherwise pre-fill.
 */
export const EDGE_SPOOFABLE_HEADERS = Object.freeze([
  /^x-linearbits-/,
  'cf-ray',
  'cf-visitor',
  'cf-ipcountry',
  'cf-connecting-ip',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'forwarded',
  'x-real-ip',
  'true-client-ip',
]);

function isDisallowedUpstreamHost(hostname) {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  if (host.includes(':')) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:')
    ) {
      return true;
    }
  }
  return false;
}

export function configuredHttpsUrl(value, { allowPath = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password ||
        isDisallowedUpstreamHost(url.hostname) ||
        url.href !== url.origin + url.pathname || (!allowPath && url.pathname !== '/')) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

/**
 * The upstream URL for `incoming`: the upstream origin with the visitor's path
 * and query and nothing else of theirs. The fields are assigned on a clone of
 * the origin on purpose. `new URL(incoming.pathname + incoming.search, origin)`
 * re-parses the path as a reference, and a path that starts with `//` (or
 * normalises to one: `/\host`, `/.//host`) is a scheme-relative reference whose
 * authority REPLACES the origin's host. A crafted link then made a Worker send
 * the visitor's cookies, and any edge secret it adds, to whatever host the link
 * named. Assigning `pathname` keeps `//host/x` as a path on the upstream host.
 *
 * @param {URL|string} origin Upstream origin, e.g. `https://app.up.railway.app`.
 * @param {URL} incoming The visitor's request URL.
 * @returns {URL}
 */
export function upstreamUrl(origin, incoming) {
  const target = new URL(origin);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  return target;
}

/**
 * The answer when the upstream fetch itself fails (origin down, DNS, reset).
 * Letting the rejection escape made Cloudflare answer with its own 1101
 * "Worker threw exception" HTML page at 500, which a Service Worker surfaces
 * as a network error; a plain 502 is what a reverse proxy means here.
 */
export function upstreamUnavailable(error) {
  console.error('upstream fetch failed', error);
  return new Response('Bad Gateway', { status: 502, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * The visitor's two-letter country as Cloudflare saw it, or '' when it is
 * missing, malformed, or Cloudflare's own unknown marker (`XX`).
 */
export function edgeCountry(request) {
  const country = request.cf?.country;
  if (typeof country !== 'string') return '';
  const normalized = country.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) && normalized !== 'XX' ? normalized : '';
}

/**
 * Forward a request to an upstream origin and return the upstream Response
 * **unmodified** — the same object `fetch` resolved to, not a copy of it.
 *
 * Header handling is deliberately explicit rather than clever: a Worker says
 * which headers to drop and which to set, and nothing else is touched. `Host` is
 * the one exception — it is always rewritten to the upstream host, since
 * forwarding with the client's Host is never what a reverse proxy wants, and
 * `setHeaders` is applied afterwards so a caller can still override it.
 *
 * @param {Request} request Inbound request; its body is streamed, never buffered.
 * @param {URL|string} targetUrl Fully-built upstream URL (path and query included).
 * @param {object} options
 * @param {URL|string} options.origin The upstream origin the Worker means to talk
 *   to, stated independently of how `targetUrl` was built. Required: a target on
 *   any other origin is refused before anything is fetched, because the cookies
 *   and edge headers below go wherever the URL points.
 * @param {Array<string|RegExp>} [options.deleteHeaders] Headers to strip before
 *   forwarding. A string matches one header name case-insensitively; a RegExp is
 *   tested against the lower-cased name, which is how the `x-linearbits-*` family
 *   is stripped — it is a class of spoofable headers, not a fixed list, so a new
 *   member must not need an edit in every Worker to be stripped.
 * @param {Record<string, string|undefined|null>} [options.setHeaders] Headers to
 *   set after the strip. `undefined` / `null` values are skipped, so a caller can
 *   build the map unconditionally; an empty string is set as an empty header,
 *   which is what a Worker forwarding an unset edge secret already sent.
 * @returns {Promise<Response>} The upstream Response, untouched.
 */
export function forwardRequest(request, targetUrl, options = {}) {
  const { origin, deleteHeaders = [], setHeaders = {} } = options;
  if (origin === undefined || origin === null) {
    throw new TypeError('forwardRequest needs options.origin: the upstream origin to stay on.');
  }
  const target = new URL(targetUrl);
  const upstreamOrigin = new URL(origin).origin;
  if (target.origin !== upstreamOrigin) {
    throw new Error(
      `forwardRequest refused ${target.origin}: the upstream origin is ${upstreamOrigin}.`,
    );
  }

  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) {
    const lower = name.toLowerCase();
    const drop = deleteHeaders.some((matcher) =>
      matcher instanceof RegExp ? matcher.test(lower) : String(matcher).toLowerCase() === lower,
    );
    if (drop) headers.delete(name);
  }
  headers.set('Host', target.host);
  for (const [name, value] of Object.entries(setHeaders)) {
    if (value === undefined || value === null) continue;
    headers.set(name, value);
  }

  const init = {
    method: request.method,
    headers,
    // Keep redirects visible to the browser so Set-Cookie / Location stay on the
    // edge hostname instead of being followed through to the Railway origin.
    redirect: 'manual',
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    // Required for streaming request bodies; without it undici rejects the init
    // outright and workerd buffers where it should stream.
    init.duplex = 'half';
  }

  return fetch(target, init);
}
