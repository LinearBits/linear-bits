const SAFE_RESPONSE_HEADERS = [
  'content-type',
  'cache-control',
  'content-length',
  'etag',
  'cf-ray',
  'cf-cache-status',
  'x-request-id',
] as const;

export interface EmptyBodyDiagnostics {
  headers: Record<string, string | null>;
  visibilityState?: string;
  online?: boolean;
  msSinceNavigationStart?: number;
}

/**
 * Captures safe, non-PII response and browser diagnostics when an endpoint
 * returns an empty body where JSON was expected (e.g., HTTP/3 or proxy drops).
 */
export function collectEmptyBodyDiagnostics(headers: Headers): EmptyBodyDiagnostics {
  const safeHeaders: Record<string, string | null> = {};
  for (const name of SAFE_RESPONSE_HEADERS) {
    safeHeaders[`header_${name.replace(/-/g, '_')}`] = headers.get(name);
  }
  const diagnostics: EmptyBodyDiagnostics = { headers: safeHeaders };
  if (typeof document !== 'undefined') {
    diagnostics.visibilityState = document.visibilityState;
  }
  if (typeof navigator !== 'undefined') {
    diagnostics.online = navigator.onLine;
  }
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    diagnostics.msSinceNavigationStart = Math.round(performance.now());
  }
  return diagnostics;
}
