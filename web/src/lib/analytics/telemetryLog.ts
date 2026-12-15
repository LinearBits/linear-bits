/**
 * Zero-PII client-side ring buffer recording how product analytics, GA4/GTM,
 * PostHog, and first-party engagement signals were routed during the active tab.
 *
 * When consent is denied or undecided, only the closed event name and
 * `dropped_no_consent` status are counted/logged — parameters are never retained.
 */
import { analyticsAllowed, getConsent } from '@/lib/consent/consentStore';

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
let seq = 0;
const entries: TelemetryLogEntry[] = [];
const counts = { total: 0, sent: 0, droppedNoConsent: 0, queued: 0 };
const listeners = new Set<() => void>();
let cachedSnapshot: TelemetrySnapshot | null = null;

function consentStateValue(): 'unset' | 'granted' | 'denied' {
  const consent = getConsent();
  if (!consent) return 'unset';
  return consent.analytics ? 'granted' : 'denied';
}

function isGtmPresent(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as Window & { google_tag_manager?: unknown; dataLayer?: unknown[] };
  return Boolean(w.google_tag_manager) || Array.isArray(w.dataLayer);
}

function buildSnapshot(): TelemetrySnapshot {
  return {
    entries: [...entries],
    counts: { ...counts },
    consentState: consentStateValue(),
    gtmPresent: isGtmPresent(),
  };
}

function emit(): void {
  // Built on read: only the admin log panel reads it, and every tracked event lands here.
  cachedSnapshot = null;
  for (const listener of listeners) listener();
}

export function recordTelemetryEntry(
  event: string,
  status: TelemetryStatus,
  sinks: TelemetrySinks,
  params: Record<string, string> = {},
): void {
  seq += 1;
  counts.total += 1;
  if (status === 'sent') counts.sent += 1;
  else if (status === 'dropped_no_consent' || status === 'dropped_disabled')
    counts.droppedNoConsent += 1;
  else counts.queued += 1;

  // Never store parameters when consent is absent.
  const safeParams =
    status === 'dropped_no_consent' || status === 'dropped_disabled' || !analyticsAllowed()
      ? {}
      : { ...params };
  entries.unshift({
    id: seq,
    ts: new Date().toISOString(),
    event,
    status,
    sinks,
    params: safeParams,
  });
  if (entries.length > MAX_ENTRIES) {
    entries.length = MAX_ENTRIES;
  }
  emit();
}

export function getTelemetrySnapshot(): TelemetrySnapshot {
  if (!cachedSnapshot) {
    cachedSnapshot = buildSnapshot();
  }
  return cachedSnapshot;
}

export function subscribeTelemetryLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetTelemetryLogForTests(): void {
  seq = 0;
  entries.length = 0;
  counts.total = 0;
  counts.sent = 0;
  counts.droppedNoConsent = 0;
  counts.queued = 0;
  cachedSnapshot = null;
}
