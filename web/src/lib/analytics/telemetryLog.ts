/**
 * Zero-PII client-side ring buffer recording how product analytics, GA4/GTM,
 * PostHog, and first-party engagement signals were routed during the active tab.
 *
 * When consent is denied or undecided, only the closed event name and
 * `dropped_no_consent` status are counted/logged — parameters are never retained.
 */
import { analyticsAllowed, getConsent } from '@/lib/consent/consentStore';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

export type TelemetryStatus = 'sent' | 'dropped_no_consent' | 'dropped_disabled' | 'queued';

export type TelemetrySinks = {
  gtm: boolean;
  ga4Ecommerce?: boolean;
  posthog: boolean;
  firstParty: boolean;
  debug?: boolean;
};

type TelemetryLogEntry = {
  id: number;
  ts: string;
  event: string;
  status: TelemetryStatus;
  sinks: TelemetrySinks;
  params: Record<string, string>;
};

export type TelemetrySnapshot = {
  entries: TelemetryLogEntry[];
  counts: {
    total: number;
    sent: number;
    droppedNoConsent: number;
    queued: number;
  };
  consentState: 'unset' | 'granted' | 'denied';
  gtmPresent: boolean;
};

const MAX_ENTRIES = 150;

interface TelemetryLogState {
  seq: number;
  entries: TelemetryLogEntry[];
  counts: { total: number; sent: number; droppedNoConsent: number; queued: number };
  listeners: Set<() => void>;
  cachedSnapshot: TelemetrySnapshot | null;
}

const TELEMETRY_LOG_TOKEN = createRuntimeToken<TelemetryLogState>('lib/analytics/telemetryLog');

function telemetryState(runtime: AppRuntime): TelemetryLogState {
  return runtime.get(TELEMETRY_LOG_TOKEN, () => ({
    seq: 0,
    entries: [],
    counts: { total: 0, sent: 0, droppedNoConsent: 0, queued: 0 },
    listeners: new Set(),
    cachedSnapshot: null,
  }));
}

function consentStateValue(runtime?: AppRuntime): 'unset' | 'granted' | 'denied' {
  const consent = getConsent(runtime);
  if (!consent) return 'unset';
  return consent.analytics ? 'granted' : 'denied';
}

function isGtmPresent(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as Window & { google_tag_manager?: unknown; dataLayer?: unknown[] };
  return Boolean(w.google_tag_manager) || Array.isArray(w.dataLayer);
}

const EMPTY_SNAPSHOT: TelemetrySnapshot = {
  entries: [],
  counts: { total: 0, sent: 0, droppedNoConsent: 0, queued: 0 },
  consentState: 'unset',
  gtmPresent: false,
};

function buildSnapshot(state: TelemetryLogState, runtime: AppRuntime): TelemetrySnapshot {
  return {
    entries: [...state.entries],
    counts: { ...state.counts },
    consentState: consentStateValue(runtime),
    gtmPresent: isGtmPresent(),
  };
}

function emit(state: TelemetryLogState): void {
  // Built on read: only the admin log panel reads it, and every tracked event lands here.
  state.cachedSnapshot = null;
  for (const listener of [...state.listeners]) listener();
}

export function recordTelemetryEntry(
  event: string,
  status: TelemetryStatus,
  sinks: TelemetrySinks,
  params: Record<string, string> = {},
  runtime?: AppRuntime,
): void {
  if (!runtime) return;
  const state = telemetryState(runtime);
  state.seq += 1;
  state.counts.total += 1;
  if (status === 'sent') state.counts.sent += 1;
  else if (status === 'dropped_no_consent' || status === 'dropped_disabled')
    state.counts.droppedNoConsent += 1;
  else state.counts.queued += 1;

  // Never store parameters when consent is absent.
  const safeParams =
    status === 'dropped_no_consent' || status === 'dropped_disabled' || !analyticsAllowed(runtime)
      ? {}
      : { ...params };
  state.entries.unshift({
    id: state.seq,
    ts: new Date().toISOString(),
    event,
    status,
    sinks,
    params: safeParams,
  });
  if (state.entries.length > MAX_ENTRIES) {
    state.entries.length = MAX_ENTRIES;
  }
  emit(state);
}

export function getTelemetrySnapshot(runtime?: AppRuntime): TelemetrySnapshot {
  if (!runtime) {
    return {
      ...EMPTY_SNAPSHOT,
      consentState: consentStateValue(),
      gtmPresent: isGtmPresent(),
    };
  }
  const state = telemetryState(runtime);
  if (!state.cachedSnapshot) {
    state.cachedSnapshot = buildSnapshot(state, runtime);
  }
  return state.cachedSnapshot;
}

export function subscribeTelemetryLog(listener: () => void, runtime?: AppRuntime): () => void {
  if (!runtime) return () => {};
  const state = telemetryState(runtime);
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

export function resetTelemetryLogForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const state = telemetryState(runtime);
  state.seq = 0;
  state.entries.length = 0;
  state.counts.total = 0;
  state.counts.sent = 0;
  state.counts.droppedNoConsent = 0;
  state.counts.queued = 0;
  state.cachedSnapshot = null;
}
