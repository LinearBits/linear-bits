/**
 * Content-Security-Policy for every response this server serves. `serve` sends
 * none, so the SPA shipped framable with no XSS backstop at all.
 *
 * script-src has to keep 'unsafe-inline' — index.html boots the persisted theme
 * and Google Tag Manager from inline scripts, and this server cannot mint a
 * nonce without rewriting the HTML it proxies — and 'unsafe-eval' for the
 * in-browser JS worker runner (can tighten to 'wasm-unsafe-eval' once
 * `quickJsRunner.ts` replaces `AsyncFunction`). The load-bearing directives here are
 * therefore frame-ancestors, base-uri, form-action and object-src.
 *
 * connect-src falls back to `https:` rather than a host list when
 * nothing better is known: those origins are build-time VITE_* values baked into
 * the bundle, and guessing them wrong would blank the app — worse than no CSP.
 *
 * But the same VITE_* variables are ordinarily set on this service too (Railway
 * exposes service variables to the running container, not only to the build), so
 * when they are present we can name the exact origins instead of allowing every
 * HTTPS host on the internet. `https:` in script-src makes the directive close
 * to inert against an injected `<script src>`, which is the one thing it is
 * there to stop. CSP_SCRIPT_SRC / CSP_CONNECT_SRC still win outright.
 */
import { runtimeEnv } from './config.mjs';

/**
 * The origin of a configured URL. The retired `assets.`/`api.` hosts map to
 * nothing or to the apex that now serves them.
 */
export function originOf(value) {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const origin = new URL(raw).origin;
    if (origin === 'https://assets.linearbits.com') return null;
    if (origin === 'https://api.linearbits.com' || origin === 'https://api-dev.linearbits.com') {
      return 'https://linearbits.com';
    }
    return origin;
  } catch {
    return null;
  }
}

/** ws:// for an http:// origin, wss:// for https:// — Hocuspocus dials both spellings. */
function socketOrigins(value) {
  const origin = originOf(value);
  if (!origin) return [];
  if (origin.startsWith('ws://') || origin.startsWith('wss://')) return [origin];
  return [origin.replace(/^http/, 'ws')];
}

/**
 * Catalog is same-origin `/catalog`. Do not put `assets.linearbits.com` in
 * connect-src — that hostname has no live cert, and naming it made the service
 * worker CacheFirst those URLs until they hung.
 */
function assetOrigins(env) {
  const configured = originOf(env.VITE_ASSETS_URL);
  return configured ? [configured] : [];
}

/**
 * Cloudflare Web Analytics. The zone injects `beacon.min.js` into the HTML it
 * proxies — we never author the tag, so the only way to stop it being a console
 * CSP error on every page is to name its origins (or turn the feature off in the
 * Cloudflare dashboard). The beacon POSTs its RUM payload to cloudflareinsights.com.
 */
const CLOUDFLARE_BEACON_SCRIPT = 'https://static.cloudflareinsights.com';
const CLOUDFLARE_BEACON_INGEST = 'https://cloudflareinsights.com';

/**
 * Loopback belongs to the local `productionServer` preview only: a PROD bundle
 * on :4455 dials the pad API at :8070, including the collab websocket on
 * that same origin, over plain http/ws. Shipping them in the deployed
 * policy is dead weight at best.
 */
const LOCAL_PREVIEW_ORIGINS = Object.freeze([
  'http://127.0.0.1:8070',
  'http://localhost:8070',
  'ws://127.0.0.1:8070',
  'ws://localhost:8070',
  'ws://127.0.0.1:1234',
  'ws://localhost:1234',
]);

/** Public GitHub REST API origin for the header star-count button. */
const GITHUB_API_ORIGIN = 'https://api.github.com';

/** Stripe Embedded Checkout's script and the endpoints it calls. */
const STRIPE_SCRIPT_HOSTS = Object.freeze(['https://js.stripe.com']);
const STRIPE_CONNECT_HOSTS = Object.freeze([
  'https://api.stripe.com',
  'https://checkout.stripe.com',
  'https://m.stripe.com',
  'https://m.stripe.network',
]);

/**
 * GTM loads in script-src, but GA4's measurement beacons POST to these —
 * without them the container runs and every event is refused by connect-src,
 * i.e. analytics silently measure nothing.
 *
 * The Google Ads block is the conversion tag (AW-*), not GA4: /ccm/collect,
 * /pagead/form-data and /ccm/form-data are hit on www.google.com AND the
 * apex google.com, so both have to be named — with either missing, sign-up
 * conversions and enhanced-conversion match data are refused and Ads reports
 * zero conversions while the page looks fine.
 *
 * Consent Mode v2 also POSTs /ccm/s/collect to ad.doubleclick.net (Floodlight
 * / Campaign Manager). stats.g and googleads.g do not cover that host —
 * CSP *.doubleclick.net would, but g.doubleclick.net is two labels and still
 * has to be named explicitly. Leave ad.doubleclick.net off and the cookie
 * banner's Accept path logs a connect-src violation even though the page
 * renders.
 *
 * Advanced consent mode added a host the strict flow never reached: with the
 * container loading BEFORE a decision, Google sends privacy-limited cookieless
 * pings — the ones the cookie policy describes — to
 * pagead2.googlesyndication.com/ccm/collect. Leave it off and every
 * pre-consent ping is refused by connect-src, so the disclosure describes
 * measurement that never happens and the console fills with violations.
 */
const ANALYTICS_CONNECT_HOSTS = Object.freeze([
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
  'https://*.google-analytics.com',
  'https://analytics.google.com',
  'https://stats.g.doubleclick.net',
  'https://ad.doubleclick.net',
  'https://www.google.com',
  'https://google.com',
  'https://www.googleadservices.com',
  'https://googleads.g.doubleclick.net',
  'https://pagead2.googlesyndication.com',
]);

/**
 * Stripe Embedded Checkout / 3DS frames need js.stripe.com + hooks, and
 * CMS lesson embed blocks iframe the providers allowlisted in
 * packages/shared/src/lessons/media.ts isSafeEmbedUrl — keep the two lists
 * in sync (scripts/productionServer.test.mjs pins them). No bare `https:`
 * — a blanket scheme makes the allowlist decorative.
 */
const FRAME_SRC =
  "frame-src 'self' blob: https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com " +
  'https://www.youtube.com https://www.youtube-nocookie.com https://*.youtube.com https://*.youtube-nocookie.com ' +
  'https://player.vimeo.com https://player.twitch.tv https://codepen.io https://*.codepen.io ' +
  'https://imgur.com https://*.imgur.com https://gfycat.com https://*.gfycat.com ' +
  'https://coub.com https://*.coub.com https://vine.co https://*.vine.co ' +
  'https://instagram.com https://*.instagram.com https://platform.twitter.com https://twitter.com https://*.twitter.com https://platform.x.com ' +
  'https://pinterest.com https://*.pinterest.com https://facebook.com https://*.facebook.com https://aparat.com https://*.aparat.com';

export function contentSecurityPolicy(env = runtimeEnv()) {
  const override = env.CONTENT_SECURITY_POLICY?.trim();
  if (override) return override;

  const api = originOf(env.VITE_API_SERVER_URL);
  const assets = assetOrigins(env);
  const hocuspocus = socketOrigins(env.VITE_HOCUSPOCUS_URL);
  // Crash beacon + Sentry ingest are fetch targets too; without these the
  // first deploy that sets a DSN has every error report refused by its own CSP.
  const crashBeacon = originOf(env.VITE_CLIENT_ERROR_ENDPOINT);
  const sentryIngest = originOf(env.VITE_SENTRY_DSN);
  const posthogApi = originOf(env.VITE_POSTHOG_HOST);
  const posthogAssets = originOf(env.VITE_POSTHOG_ASSET_HOST);
  const cityOrigin = originOf(env.VITE_BIG_O_CITY_ORIGIN);
  const loopback = env.NODE_ENV === 'production' ? [] : LOCAL_PREVIEW_ORIGINS;

  // GTM (and the tags it injects), the Cloudflare beacon, PostHog and Stripe
  // Embedded Checkout (js.stripe.com) are the cross-origin scripts in play.
  // Always named hosts, never an `https:` fallback, which is near-inert against
  // an injected <script src>.
  const knownScriptHosts = [
    'https://www.googletagmanager.com',
    CLOUDFLARE_BEACON_SCRIPT,
    posthogAssets,
    ...STRIPE_SCRIPT_HOSTS,
  ].filter(Boolean);
  const scriptSrc =
    env.CSP_SCRIPT_SRC?.trim() ||
    `'self' 'unsafe-inline' 'unsafe-eval' blob: ${knownScriptHosts.join(' ')}`;

  const sameOriginApi = env.VITE_API_SERVER_URL?.trim() === '/';
  const knownConnectHosts = [
    api,
    // The SW fetches catalog art itself (workbox CacheFirst), and a SW fetch is
    // connect-src, not img-src — an origin allowed only by `img-src https:`
    // still fails there.
    ...assets,
    crashBeacon,
    sentryIngest,
    posthogApi,
    posthogAssets,
    CLOUDFLARE_BEACON_INGEST,
    GITHUB_API_ORIGIN,
    ...hocuspocus,
    ...STRIPE_CONNECT_HOSTS,
    ...ANALYTICS_CONNECT_HOSTS,
    ...loopback,
  ].filter(Boolean);
  const connectSrc =
    env.CSP_CONNECT_SRC?.trim() ||
    (api || sameOriginApi
      ? `'self' blob: data: ${knownConnectHosts.join(' ')}`
      : ["'self' https: wss: blob: data:", ...loopback].join(' ').trim());
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src ${scriptSrc}`,
    // Fonts are self-hosted (public/fonts): no page loads Google Fonts, so the
    // CSP no longer allows it to.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    // Feedback captures are served as images from the pad API. In production
    // that is an https origin the wildcard already covers; in a local preview it
    // is http://localhost:8070, which is neither 'self' nor https: — so the same
    // loopback list connect-src carries has to be named here, or the operator
    // sees "capture could not be loaded" and blames the backend.
    `img-src ${["'self'", 'data:', 'blob:', 'https:', ...new Set([api, ...assets, ...loopback].filter((origin) => origin?.startsWith('http:')))].join(' ')}`,
    `media-src ${["'self'", 'data:', 'blob:', 'https:', ...new Set([api, ...assets].filter((origin) => origin?.startsWith('http:')))].join(' ')}`,
    `connect-src ${connectSrc}`,
    // The JS runner spawns a Worker from a blob: URL, and plugin previews and
    // the GTM noscript tag are framed children.
    "worker-src 'self' blob: data:",
    cityOrigin?.startsWith('https://') ? `${FRAME_SRC} ${cityOrigin}` : FRAME_SRC,
    "manifest-src 'self'",
  ].join('; ');
}

/**
 * Headers added to every static response. CSP_REPORT_ONLY=true lets a deploy
 * watch for violations before enforcing, since a CSP that breaks the app is
 * worse than none.
 */
function shouldSendHsts(env) {
  if (env.DISABLE_HSTS === 'true' || env.DISABLE_HSTS === '1') return false;
  const canonical = env.PUBLIC_CANONICAL_ORIGIN?.trim() ?? '';
  if (canonical.startsWith('http://')) return false;
  if (
    env.SINGLE_UNIT === 'true' &&
    !canonical.startsWith('https://') &&
    env.TRUST_PROXY_HEADERS !== 'true' &&
    env.TRUST_PROXY_HEADERS !== '1'
  ) {
    return false;
  }
  return true;
}

function buildStaticSecurityHeaders(env) {
  const cspHeader =
    env.CSP_REPORT_ONLY === 'true' || env.CSP_REPORT_ONLY === '1'
      ? 'Content-Security-Policy-Report-Only'
      : 'Content-Security-Policy';
  const headers = {
    [cspHeader]: contentSecurityPolicy(env),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Stripe Embedded Checkout / Apple Pay / Google Pay need the Payment
    // Request API in the Stripe frames (payment=() blocks express checkout).
    // Named origins, not `*`: frame-src also allows lesson-embed providers,
    // which have no business calling the Payment Request API. Note `(*)` is
    // invalid structured-field syntax and parses as "self only".
    // Geolocation is first-party only: Jobs' "Near me" asks for it on a click,
    // and no embedded frame ever may.
    'Permissions-Policy':
      'accelerometer=(), camera=(), geolocation=(self), gyroscope=(), magnetometer=(), microphone=(), ' +
      'payment=(self "https://js.stripe.com" "https://checkout.stripe.com" "https://hooks.stripe.com"), usb=()',
    // Keep OAuth/payment popups usable while isolating unrelated top-level tabs.
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    // Static Learn resources are intentionally reusable by sibling linearbits.com apps.
    'Cross-Origin-Resource-Policy': 'same-site',
  };
  if (shouldSendHsts(env)) {
    headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains';
  }
  return headers;
}

/**
 * The header set depends only on a fixed list of environment values and was
 * rebuilt — nine URL parses, several Sets and a ~2.5 KB join — for EVERY static
 * response. Build it once per distinct fingerprint of those values instead. The
 * list must name every key the builders read (assetOrigins included): a missing
 * one hands a second environment the first one's policy.
 */
const SECURITY_HEADER_ENV_KEYS = Object.freeze([
  'CONTENT_SECURITY_POLICY',
  'CSP_CONNECT_SRC',
  'CSP_REPORT_ONLY',
  'CSP_SCRIPT_SRC',
  'DISABLE_HSTS',
  'NODE_ENV',
  'PUBLIC_CANONICAL_ORIGIN',
  'SINGLE_UNIT',
  'TRUST_PROXY_HEADERS',
  'VITE_API_SERVER_URL',
  'VITE_ASSETS_URL',
  'VITE_BIG_O_CITY_ORIGIN',
  'VITE_CLIENT_ERROR_ENDPOINT',
  'VITE_HOCUSPOCUS_URL',
  'VITE_POSTHOG_ASSET_HOST',
  'VITE_POSTHOG_HOST',
  'VITE_SENTRY_DSN',
]);
const securityHeadersCache = new Map();

export function staticSecurityHeaders(env = runtimeEnv()) {
  let fingerprint = '';
  for (const key of SECURITY_HEADER_ENV_KEYS) fingerprint += `${key}=${env[key] ?? ''}\u0000`;
  const cached = securityHeadersCache.get(fingerprint);
  if (cached) return cached;
  const headers = Object.freeze(buildStaticSecurityHeaders(env));
  // Tests hand in many small env objects; production sees one. Bound it anyway.
  if (securityHeadersCache.size >= 32) securityHeadersCache.clear();
  securityHeadersCache.set(fingerprint, headers);
  return headers;
}
