import {
  redactTelemetryText as redact,
  reportError,
  setFirstPartyErrorSink,
  scrubTelemetryStack,
  scrubUrl,
  type ErrorReportContext,
} from '@/lib/observability/reportError';
import { isExpectedExternalBrowserError } from '@/lib/observability/browserErrorNoise';
import { isStaleChunkError, isStaleChunkReloadPending } from '@/lib/runtime/staleChunkRecovery';
import {
  hostsLearnPadOnThisOrigin,
  LEARN_PAD_PUBLIC_ORIGIN,
  UNUSABLE_PUBLIC_API_HOSTS,
  setSchemaFailureReporter,
} from '@linearbits/shared/api';

/**
 * A dependency-free crash beacon for our own backend, sitting beside the vendor
 * seam in lib/observability rather than replacing it.
 *
 * Two things it covers that nothing else did: React error boundaries swallow the
 * throw, so a crashed route or panel body never reaches a window handler and the
 * vendor SDK's global integration never sees it; and a build with no Sentry DSN —
 * which is every build today — had no sink at all.
 *
 * Inert in Vite `dev` and under test: crash volume from a developer's own
 * reloads is noise, and a test run must never open a socket. Production Learn
 * hosts post to same-origin `/api/client-errors` even when the baked endpoint
 * still names `learn-dev` or `api.linearbits.com`. It also never throws — a
 * reporter that can break the page it reports on is worse than no reporter.
 */

const configuredEndpoint = String(import.meta.env.VITE_CLIENT_ERROR_ENDPOINT ?? '').trim();
const release = String(import.meta.env.VITE_BUILD_ID ?? '').trim();

/** One noisy render loop can fire hundreds of identical catches per second. */
const SESSION_LIMIT = 12;
const MESSAGE_LIMIT = 300;
const STACK_FRAMES = 8;
const EXTRA_LIMIT = 500;
const TAG_LIMIT = 80;
const DEDUPE_TTL_MS = 30_000;

let sent = 0;
const seen = new Map<string, number>();
const probing = new Set<string>();
let endpointOverride: string | null = null;

/**
 * Learn reverse-proxies pad. A beacon baked as learn-dev or api.linearbits.com
 * is a CORS preflight to a host that times out; stay on this origin instead.
 */
export function resolveCrashBeaconEndpoint(configured: string, pageHref: string): string {
  if (!pageHref) return configured;
  try {
    const page = new URL(pageHref);
    const baked = configured.trim();
    const endpointHost = baked ? new URL(baked, page.href).hostname : '';
    if (UNUSABLE_PUBLIC_API_HOSTS.has(endpointHost)) {
      if (hostsLearnPadOnThisOrigin(page.hostname)) {
        return `${page.origin.replace(/\/+$/, '')}/api/client-errors`;
      }
      return `${LEARN_PAD_PUBLIC_ORIGIN}/api/client-errors`;
    }
    if (!hostsLearnPadOnThisOrigin(page.hostname)) return configured;
    const sameOrigin = `${page.origin.replace(/\/+$/, '')}/api/client-errors`;
    if (!baked) return sameOrigin;
    if (endpointHost !== page.hostname) return sameOrigin;
    return configured;
  } catch {
    return configured;
  }
}

function activeEndpoint(): string {
  if (endpointOverride !== null) return endpointOverride;
  if (import.meta.env.DEV || import.meta.env.MODE === 'test') return '';
  const href = typeof location === 'undefined' ? '' : location.href;
  return resolveCrashBeaconEndpoint(configuredEndpoint, href);
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/** Origin + pathname of a failed element's src/href; the query may carry a token. */
function resourceUrl(target: Element): string {
  const raw =
    (target as Partial<HTMLScriptElement & HTMLLinkElement>).src ||
    (target as Partial<HTMLLinkElement>).href ||
    '';
  if (!raw) return '';
  try {
    const url = new URL(raw, typeof location === 'undefined' ? undefined : location.href);
    return `${url.origin}${url.pathname}`;
  } catch {
    return '';
  }
}

function isExpectedAuthPreloadFailure(target: Element): boolean {
  if (!(target instanceof HTMLLinkElement)) return false;
  if (!target.rel.split(/\s+/).includes('preload') || target.as !== 'fetch') return false;
  try {
    const url = new URL(target.href, location.href);
    return url.origin === location.origin && url.pathname === '/api/auth/me';
  } catch {
    return false;
  }
}

// Crawlers and automation (Googlebot's renderer, Puppeteer scrapers) abort
// stylesheet/image/preload requests by design; their failures are not ours.
const AUTOMATED_UA =
  /bot\b|crawler|spider|HeadlessChrome|Lighthouse|Google-InspectionTool|GoogleOther\b|BingPreview|facebookexternalhit/i;

function isAutomatedClient(): boolean {
  try {
    return navigator.webdriver === true || AUTOMATED_UA.test(navigator.userAgent);
  } catch {
    return false;
  }
}

type ResourceProbe = 'reachable' | 'unprobed' | 'network' | `http-${number}`;

/**
 * Re-request a same-origin asset whose element failed. A scraper or extension
 * that blocks by resource type (stylesheet, image) lets this fetch through, so a
 * 200 here means the server was fine and only this client refused the load —
 * production saw thousands of such reports for assets that always served.
 */
async function probeResource(url: string): Promise<ResourceProbe> {
  try {
    if (new URL(url).origin !== location.origin) return 'unprobed';
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store', credentials: 'omit' });
    return res.ok ? 'reachable' : `http-${res.status}`;
  } catch {
    return 'network';
  }
}

/** Tags are indexed dimensions, so they stay short — but a caller can still put a
 * slug or an id in one, and nothing else scrubs them. */
function scrubTags(tags: ErrorReportContext['tags']): Record<string, string> | undefined {
  if (!tags) return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tags)) out[key] = redact(value, TAG_LIMIT);
  return out;
}

function scrubExtra(extra: ErrorReportContext['extra']): Record<string, string> | undefined {
  if (!extra) return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(extra)) {
    const raw = String(value);
    const withoutQuery = /(?:url|path|route)/i.test(key) ? (raw.split(/[?#]/)[0] ?? '') : raw;
    out[key] = redact(withoutQuery, EXTRA_LIMIT);
  }
  return out;
}

function post(endpoint: string, body: string): void {
  try {
    // No sendBeacon: it always attaches same-site cookies, which would let the
    // API attribute reports to signed-in users and void the "no user identity"
    // basis for reporting without the analytics-consent gate. fetch keepalive
    // gives the same on-unload delivery with credentials omitted.
    void fetch(endpoint, {
      method: 'POST',
      body,
      keepalive: true,
      credentials: 'omit',
      headers: { 'content-type': 'application/json' },
    }).catch(() => {});
  } catch {
    // A failed report must never become a second crash.
  }
}

function beacon(error: unknown, context?: ErrorReportContext): void {
  try {
    const endpoint = activeEndpoint();
    if (endpoint === '') return;
    // Deliberately NOT gated on analytics consent: this is first-party,
    // scrubbed (no user id, emails/tokens/query strings stripped) crash
    // telemetry to our own API — legitimate-interest error reporting, the same
    // posture as the Sentry sink in reportError.ts. Gating it on the consent
    // banner meant the sink we control only saw opted-in visitors while
    // Sentry saw everyone — the inconsistency, not the reporting, was the bug.
    if (sent >= SESSION_LIMIT) return;

    const failure = toError(error);
    if (isExpectedExternalBrowserError(failure)) return;
    // Recovery already scheduled the reload that fixes it; Sentry drops these too.
    if (isStaleChunkReloadPending() && isStaleChunkError(failure)) return;
    const stack = scrubTelemetryStack(failure.stack, STACK_FRAMES);
    const fingerprint = `${failure.name}|${failure.message}|${stack?.split('\n')[1] ?? ''}`;
    const now = Date.now();
    const lastSeenAt = seen.get(fingerprint);
    if (lastSeenAt !== undefined && now - lastSeenAt < DEDUPE_TTL_MS) return;
    seen.set(fingerprint, now);
    sent += 1;

    post(
      endpoint,
      JSON.stringify({
        v: 1,
        name: redact(failure.name, TAG_LIMIT),
        message: redact(failure.message, MESSAGE_LIMIT),
        stack,
        where: context?.where ? redact(context.where, TAG_LIMIT) : undefined,
        tags: scrubTags(context?.tags),
        extra: scrubExtra(context?.extra),
        url: typeof location === 'undefined' ? '' : redact(scrubUrl(location.href), EXTRA_LIMIT),
        release: release || undefined,
        at: now,
      }),
    );
  } catch {
    // Ditto — never throw out of a crash path.
  }
}

/**
 * Report a crash an error boundary contained. Boundaries are the one case the
 * vendor SDK cannot see for itself, so this fans out to both sinks.
 */
export function reportCrash(error: unknown, context?: ErrorReportContext): void {
  reportError(error, context);
  beacon(error, context);
}

// The shared HTTP client (billing, admin) has no telemetry of its own; a 2xx body
// that fails its response schema is reported through this seam.
setSchemaFailureReporter(({ path, method, status, issues }) =>
  reportCrash(new Error(`Platform response failed schema: ${method} ${path}`), {
    where: 'platform-fetch',
    extra: { path, method, status, issues },
  }),
);

/** Test-only: the session counters and the endpoint are module state. */
export function resetCrashReporterForTests(endpoint?: string): void {
  sent = 0;
  seen.clear();
  probing.clear();
  endpointOverride = endpoint ?? null;
}

// Uncaught errors and rejections already reach the vendor SDK's own global
// integration, so they go to the beacon only — routing them through reportCrash
// would double-report every one of them once a DSN exists.
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    // A bare string reason has no stack, so wrap it: fingerprinting dedupes on
    // `name|message|frame`, and `toError` would otherwise see a fresh String.
    beacon(event.error ?? new Error(String(event.message)), { where: 'window-error' });
  });
  // Resource load failures (`<script>`, `<link>`, `<img>`) fire `error` on the
  // element and do not bubble, so only a capture-phase listener sees them.
  window.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (!(target instanceof Element) || target === document.documentElement) return;
      // Guest auth preloads can answer 401 or be canceled during navigation.
      if (isExpectedAuthPreloadFailure(target)) return;
      const url = resourceUrl(target);
      if (!url || isAutomatedClient()) return;
      // The probe is only worth a request when its verdict can still be sent.
      if (activeEndpoint() === '' || sent >= SESSION_LIMIT || probing.has(url)) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      // A pending stale-chunk reload explains a missing hashed asset of the old build.
      if (isStaleChunkReloadPending() && url.startsWith(`${location.origin}/assets/`)) return;
      const tag = target.tagName.toLowerCase();
      probing.add(url);
      void probeResource(url).then((probe) => {
        probing.delete(url);
        if (probe === 'reachable') return;
        beacon(new Error(`Failed to load ${tag} ${url}`), {
          where: 'resource-error',
          tags: { tag, probe },
        });
      });
    },
    true,
  );
  window.addEventListener('unhandledrejection', (event) => {
    beacon(event.reason, { where: 'unhandled-rejection' });
  });
}

setFirstPartyErrorSink(beacon);
