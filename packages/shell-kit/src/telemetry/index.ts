import {
  hostsLearnPadOnThisOrigin,
  LEARN_PAD_PUBLIC_ORIGIN,
  UNUSABLE_PUBLIC_API_HOSTS,
} from '@linearbits/shared/api';

export interface TelemetryErrorContext {
  source: string;
  action?: string;
  extra?: Record<string, unknown>;
}

type TelemetryCrashSink = (error: unknown, context: TelemetryErrorContext) => void;
type AnalyticsTrackSink = (event: string, properties?: Record<string, unknown>) => void;

let crashSink: TelemetryCrashSink | null = null;
let trackSink: AnalyticsTrackSink | null = null;

export function registerCrashReporter(sink: TelemetryCrashSink | null): void {
  crashSink = sink;
}

export function registerAnalyticsTracker(sink: AnalyticsTrackSink | null): void {
  trackSink = sink;
}

export function reportCrash(error: unknown, context: TelemetryErrorContext): void {
  if (crashSink) {
    try {
      crashSink(error, context);
      return;
    } catch {
      // Fall through cleanly.
    }
  }
}

export function track(event: string, properties?: Record<string, unknown>): void {
  if (!trackSink) return;
  try {
    trackSink(event, properties);
  } catch {
    // Telemetry never throws into UI flows.
  }
}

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
    if (!baked || endpointHost !== page.hostname) return sameOrigin;
    return configured;
  } catch {
    return configured;
  }
}
