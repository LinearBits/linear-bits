import type * as SentryReact from '@sentry/react';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';
import {
  isExpectedExternalBrowserError,
  isExpectedExternalBrowserEvent,
} from './browserErrorNoise';
import { isStaleChunkError, isStaleChunkReloadPending } from '@/lib/runtime/staleChunkRecovery';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * The app's one error-monitoring seam. Everything here is INERT without
 * VITE_SENTRY_DSN: `initErrorMonitoring` returns immediately and `reportError`
 * does nothing, so this ships safely before a DSN exists.
 *
 * The SDK is pulled in through a dynamic import rather than a static one so a
 * build with no DSN never downloads it and it stays out of the entry chunk —
 * monitoring must not cost the landing page a single byte.
 */

type SentryModule = typeof SentryReact;

export type ErrorReportContext = {
  /** Where the failure surfaced, e.g. 'boot-boundary' or 'platform-fetch'. */
  where?: string;
  tags?: Record<string, string>;
  extra?: Record<string, string | number | boolean | null>;
};

export function validBrowserSentryDsn(value: unknown): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const pathParts = url.pathname.split('/').filter(Boolean);
    const projectId = pathParts[pathParts.length - 1];
    if (url.protocol !== 'https:' || !url.username || !projectId || !/^\d+$/.test(projectId)) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

const rawDsn = String(import.meta.env.VITE_SENTRY_DSN ?? '').trim();
const dsn = validBrowserSentryDsn(rawDsn);

const FIRST_PARTY_ERROR_EVENT = 'linearbits:first-party-error';
const FIRST_PARTY_SINK_RESET_EVENT = 'linearbits:first-party-sink-reset';
const REPORT_ERROR_EVENT = 'linearbits:report-error';

type FirstPartyErrorDetail = { error: unknown; context?: ErrorReportContext | undefined };

export function setFirstPartyErrorSink(
  sink: (error: unknown, context?: ErrorReportContext) => void,
): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const onError = (event: Event) => {
    const detail = (event as CustomEvent<FirstPartyErrorDetail>).detail;
    if (!detail) return;
    try {
      sink(detail.error, detail.context);
    } catch {
      /* Reporting must not break its caller. */
    }
  };
  const onReset = () => {
    window.removeEventListener(FIRST_PARTY_ERROR_EVENT, onError);
    window.removeEventListener(FIRST_PARTY_SINK_RESET_EVENT, onReset);
  };
  window.addEventListener(FIRST_PARTY_ERROR_EVENT, onError);
  window.addEventListener(FIRST_PARTY_SINK_RESET_EVENT, onReset);
  return onReset;
}

/** A failed chunk fetch is retried by the next report, but not forever. */
const MAX_LOAD_ATTEMPTS = 3;
/**
 * A crash during boot fires before the SDK chunk has arrived — precisely the
 * report worth keeping — so hold a bounded backlog and flush it on load.
 */
const QUEUE_LIMIT = 25;
/**
 * The plan's monthly error quota is shared by the API, development and every
 * open tab; it ran out on 2026-11-11 and hid two weeks of crashes. One page
 * reports each distinct failure once and at most PAGE_EVENT_BUDGET in all —
 * a render loop or a retry storm is one issue, not a thousand events.
 */
const PAGE_EVENT_BUDGET = 10;

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const OPAQUE_TOKEN = /\b[A-Za-z0-9_-]{24,}\b/g;
const URL_WITH_QUERY = /https?:\/\/[^\s)]+/g;
const RELATIVE_URL_WITH_QUERY = /(^|[\s("'`])((?:\/|\.\.?\/)[^\s"'`()?#]+)[?#][^\s"'`()]+/g;
const STACK_FRAME = /^\s*at\s|@\S*:\d+:\d+\)?$/;

interface ErrorMonitoringState {
  sentry: SentryModule | null;
  loading: Promise<SentryModule | null> | null;
  loadAttempts: number;
  readonly queued: Array<[unknown, ErrorReportContext | undefined]>;
  pageEventsSent: number;
  readonly pageSignatures: Set<string>;
  reportListenerInstalled: boolean;
  earlyListenersInstalled: boolean;
  reportListener: ((event: Event) => void) | null;
  earlyListener: ((event: Event) => void) | null;
}

const ERROR_MONITORING_TOKEN = createRuntimeToken<ErrorMonitoringState>(
  'observability/errorMonitoring',
);

function stateOf(runtime: AppRuntime): ErrorMonitoringState {
  return runtime.get(ERROR_MONITORING_TOKEN, () => ({
    sentry: null,
    loading: null,
    loadAttempts: 0,
    queued: [],
    pageEventsSent: 0,
    pageSignatures: new Set<string>(),
    reportListenerInstalled: false,
    earlyListenersInstalled: false,
    reportListener: null,
    earlyListener: null,
  }));
}

export function isErrorMonitoringEnabled(): boolean {
  return dsn !== null;
}

/** Drops the query string and fragment: room codes, invite tokens and share
 * ids ride in them, and the path alone locates the failure. Shared with the
 * self-hosted beacon in lib/telemetry so both sinks scrub URLs identically. */
export function scrubUrl(value: string): string {
  try {
    const url = new URL(
      value,
      typeof location === 'undefined' ? 'http://localhost' : location.href,
    );
    return `${url.origin}${url.pathname}`;
  } catch {
    return value.split(/[?#]/)[0] ?? value;
  }
}

export function redactTelemetryText(value: string, limit = 500): string {
  return value
    .replace(URL_WITH_QUERY, (url) => scrubUrl(url))
    .replace(RELATIVE_URL_WITH_QUERY, '$1$2')
    .replace(EMAIL, '[email]')
    .replace(OPAQUE_TOKEN, '[token]')
    .slice(0, limit);
}

/**
 * Frames keep their chunk hashes (they are how a stack maps to a build) but lose
 * any query string, which is where a share token would be. Non-frame lines are
 * the header V8 puts at the top — the message verbatim — so they get the same
 * redaction the `message` field gets, or the address we scrubbed out of `message`
 * would ship anyway one field over.
 */
export function scrubTelemetryStack(stack: string | undefined, frames = 8): string | undefined {
  if (!stack) return undefined;
  return stack
    .split('\n')
    .slice(0, frames)
    .map((line) =>
      STACK_FRAME.test(line)
        ? redactTelemetryText(line.replace(/\?[^\s)]*/g, ''), 500)
        : redactTelemetryText(line, 500),
    )
    .join('\n');
}

function scrubRecord(
  values: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!values) return undefined;
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      if (typeof value !== 'string') return [key, value];
      const withoutQuery = /(?:url|path|route)/i.test(key) ? (value.split(/[?#]/)[0] ?? '') : value;
      return [key, redactTelemetryText(withoutQuery)];
    }),
  );
}

function sanitizedError(error: unknown): Error {
  const source = error instanceof Error ? error : new Error(String(error));
  const clean = new Error(redactTelemetryText(source.message));
  clean.name = redactTelemetryText(source.name, 80);
  const stack = scrubTelemetryStack(source.stack);
  if (stack) clean.stack = stack;
  return clean;
}

/**
 * Strips everything that could carry a learner's content or credentials.
 * `sendDefaultPii: false` already suppresses most of it; this is the guard that
 * keeps a future SDK default — or an integration someone adds later — from
 * quietly shipping the session cookie or a request body to a third party.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const request = event.request;
  if (request) {
    delete request.data;
    delete request.cookies;
    delete request.headers;
    delete request.query_string;
    if (typeof request.url === 'string') {
      request.url = redactTelemetryText(scrubUrl(request.url));
    }
  }
  // Identity is never needed to triage a crash, and IP addresses are PII.
  delete event.user;
  if (typeof event.message === 'string') event.message = redactTelemetryText(event.message);
  for (const value of event.exception?.values ?? []) {
    if (typeof value.value === 'string') value.value = redactTelemetryText(value.value);
    for (const frame of value.stacktrace?.frames ?? []) {
      if (typeof frame.filename === 'string') {
        frame.filename = redactTelemetryText(scrubUrl(frame.filename));
      }
      if (typeof frame.abs_path === 'string') {
        frame.abs_path = redactTelemetryText(scrubUrl(frame.abs_path));
      }
    }
  }
  if (event.tags) {
    for (const [key, value] of Object.entries(event.tags)) {
      if (typeof value === 'string') event.tags[key] = redactTelemetryText(value, 80);
    }
  }
  const detail = event.contexts?.detail;
  if (detail) event.contexts!.detail = scrubRecord(detail) ?? {};
  return event;
}

/**
 * A stale chunk after a deploy rejects through the SDK's global handler even
 * though recovery has already scheduled the reload that fixes it; those were
 * the largest browser issue. Unrecovered ones (offline, guard spent) still ship.
 */
function isRecoveringStaleChunkEvent(event: ErrorEvent): boolean {
  if (!isStaleChunkReloadPending()) return false;
  const values = event.exception?.values ?? [];
  const texts = values.length
    ? values.map((value) => `${value.type ?? ''} ${value.value ?? ''}`)
    : [String(event.message ?? '')];
  return texts.some((text) => isStaleChunkError(text));
}

function spendPageBudget(state: ErrorMonitoringState, event: ErrorEvent): boolean {
  const first = event.exception?.values?.[0];
  const signature = `${first?.type ?? ''}|${first?.value ?? event.message ?? ''}`.slice(0, 300);
  if (state.pageSignatures.has(signature) || state.pageEventsSent >= PAGE_EVENT_BUDGET) {
    return false;
  }
  state.pageSignatures.add(signature);
  state.pageEventsSent += 1;
  return true;
}

function prepareErrorEventWithState(
  state: ErrorMonitoringState,
  event: ErrorEvent,
): ErrorEvent | null {
  if (isExpectedExternalBrowserEvent(event) || isRecoveringStaleChunkEvent(event)) return null;
  if (!spendPageBudget(state, event)) return null;
  return scrubEvent(event);
}

export function prepareErrorEvent(
  event: ErrorEvent,
  runtime: AppRuntime = currentAppRuntime(),
): ErrorEvent | null {
  if (runtime) return prepareErrorEventWithState(stateOf(runtime), event);
  if (isExpectedExternalBrowserEvent(event) || isRecoveringStaleChunkEvent(event)) return null;
  return scrubEvent(event);
}

export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  // Console breadcrumbs replay every argument that was logged, which in this
  // app routinely includes whole API payloads and store snapshots.
  if (crumb.category === 'console') return null;
  if (typeof crumb.message === 'string') crumb.message = redactTelemetryText(crumb.message);
  const data = crumb.data;
  if (data) {
    for (const key of ['url', 'from', 'to'] as const) {
      if (typeof data[key] === 'string') {
        data[key] = redactTelemetryText(scrubUrl(data[key]));
      }
    }
    delete data.body;
    delete data.input;
  }
  return crumb;
}

function capture(mod: SentryModule, error: unknown, context?: ErrorReportContext): void {
  if (isExpectedExternalBrowserError(error)) return;
  mod.withScope((scope) => {
    if (context?.where) scope.setTag('where', redactTelemetryText(context.where, 80));
    for (const [key, value] of Object.entries(context?.tags ?? {})) {
      scope.setTag(key, redactTelemetryText(value, 80));
    }
    if (context?.extra) scope.setContext('detail', scrubRecord(context.extra) ?? {});
    mod.captureException(sanitizedError(error));
  });
}

function load(state: ErrorMonitoringState): Promise<SentryModule | null> {
  if (state.loading) return state.loading;
  if (state.loadAttempts >= MAX_LOAD_ATTEMPTS) return Promise.resolve(null);
  state.loadAttempts += 1;
  const attempt: Promise<SentryModule | null> = import('@sentry/react')
    .then((mod) => {
      mod.init({
        dsn: dsn!,
        // VITE_BUILD_ID stamps the release so a stack trace can be tied to the
        // deploy that produced it; without it Sentry groups every build as one.
        release: String(import.meta.env.VITE_BUILD_ID ?? '').trim() || undefined,
        // A production build without Railway metadata is a mis-built image;
        // reporting it as `production` would hide that.
        environment:
          String(import.meta.env.VITE_RAILWAY_ENVIRONMENT_NAME ?? '').trim() ||
          (import.meta.env.PROD ? 'unknown' : import.meta.env.MODE),
        // Crash reports only: no tracing spans and no session replay. Both
        // record user interaction and content, which this app must not export.
        sendDefaultPii: false,
        tracesSampleRate: 0,
        beforeSend: (event) => prepareErrorEventWithState(state, event),
        beforeBreadcrumb: scrubBreadcrumb,
      });
      state.sentry = mod;
      for (const [error, context] of state.queued.splice(0)) capture(mod, error, context);
      return mod;
    })
    .catch((error: unknown) => {
      // Monitoring failing to load must never be the reason the app breaks.
      console.error('Error monitoring failed to load.', error);
      if (state.loading === attempt) state.loading = null;
      return null;
    });
  state.loading = attempt;
  return attempt;
}

const EARLY_EVENTS = ['error', 'unhandledrejection'] as const;

function reportQueued(
  state: ErrorMonitoringState,
  error: unknown,
  context?: ErrorReportContext,
): void {
  if (state.queued.length < QUEUE_LIMIT) state.queued.push([error, context]);
  void load(state);
}

function reportToState(
  state: ErrorMonitoringState,
  error: unknown,
  context?: ErrorReportContext,
): void {
  if (!isErrorMonitoringEnabled()) return;
  if (state.sentry) {
    capture(state.sentry, error, context);
    return;
  }
  reportQueued(state, error, context);
}

function installReportListener(state: ErrorMonitoringState): void {
  if (
    state.reportListenerInstalled ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return;
  }
  state.reportListenerInstalled = true;
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<FirstPartyErrorDetail>).detail;
    if (detail) reportToState(state, detail.error, detail.context);
  };
  state.reportListener = listener;
  window.addEventListener(REPORT_ERROR_EVENT, listener);
}

/**
 * Starts the SDK if a DSN is configured. Safe to call more than once. `defer`
 * puts the 128 KB chunk off until the caller's moment; an error before then
 * loads it at once and is reported from the queue.
 */
export function initErrorMonitoring(
  defer?: (load: () => void) => void,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!isErrorMonitoringEnabled() || !runtime) return;
  const state = stateOf(runtime);
  installReportListener(state);
  if (!defer) {
    void load(state);
    return;
  }
  if (
    !state.earlyListenersInstalled &&
    typeof window !== 'undefined' &&
    typeof window.addEventListener === 'function'
  ) {
    state.earlyListenersInstalled = true;
    const onEarlyError = (event: Event) => {
      const { error, reason, message } = event as Partial<
        ErrorEventInit & PromiseRejectionEventInit
      >;
      if (state.sentry) return;
      reportQueued(state, error ?? reason ?? message, { where: event.type });
    };
    state.earlyListener = onEarlyError;
    for (const type of EARLY_EVENTS) window.addEventListener(type, onEarlyError);
  }
  defer(() => void load(state));
}

/**
 * Report a crash. Callers should keep their existing console.error — this is an
 * addition to local diagnostics, not a replacement for them.
 */
export function reportError(
  error: unknown,
  context?: ErrorReportContext,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent<FirstPartyErrorDetail>(FIRST_PARTY_ERROR_EVENT, {
        detail: { error, context },
      }),
    );
  }
  if (!isErrorMonitoringEnabled()) return;
  if (runtime) {
    reportToState(stateOf(runtime), error, context);
    return;
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent<FirstPartyErrorDetail>(REPORT_ERROR_EVENT, { detail: { error, context } }),
    );
  }
}

/** Test-only: clear per-runtime SDK state and detach listeners. */
export function resetErrorMonitoringForTests(runtime: AppRuntime = currentAppRuntime()): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(FIRST_PARTY_SINK_RESET_EVENT));
  }
  const state = stateOf(runtime);
  state.sentry = null;
  state.loading = null;
  state.loadAttempts = 0;
  state.queued.length = 0;
  state.pageEventsSent = 0;
  state.pageSignatures.clear();
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
    if (state.reportListener) {
      window.removeEventListener(REPORT_ERROR_EVENT, state.reportListener);
      state.reportListener = null;
      state.reportListenerInstalled = false;
    }
    if (state.earlyListener) {
      for (const type of EARLY_EVENTS) window.removeEventListener(type, state.earlyListener);
      state.earlyListener = null;
      state.earlyListenersInstalled = false;
    }
  }
}
