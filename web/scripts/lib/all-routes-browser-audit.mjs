const FINITE_REQUEST_TYPES = new Set([
  'Document',
  'Stylesheet',
  'Image',
  'Media',
  'Font',
  'Script',
  'TextTrack',
  'XHR',
  'Fetch',
  'Prefetch',
  'Manifest',
  'SignedExchange',
  'Preflight',
  'Other',
]);
const TELEMETRY_ORIGINS = new Set([
  'https://www.google-analytics.com',
  'https://www.googletagmanager.com',
  'https://pagead2.googlesyndication.com',
]);

const delay = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));

function remoteObjectText(remoteObject) {
  if (Object.prototype.hasOwnProperty.call(remoteObject, 'value')) {
    try {
      return typeof remoteObject.value === 'string'
        ? remoteObject.value
        : JSON.stringify(remoteObject.value);
    } catch {
      return String(remoteObject.value);
    }
  }
  return remoteObject.description ?? remoteObject.type ?? 'unknown console value';
}

function requestLabel(rawUrl) {
  try {
    const url = new globalThis.URL(rawUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return '[invalid browser request URL]';
  }
}

function requestOrigin(rawUrl) {
  try {
    return new globalThis.URL(rawUrl).origin;
  } catch {
    return '';
  }
}

function isTelemetryRequest(rawUrl) {
  try {
    const url = new globalThis.URL(rawUrl);
    return (
      TELEMETRY_ORIGINS.has(url.origin) ||
      (/^o\d+\.ingest\.us\.sentry\.io$/.test(url.hostname) &&
        /^\/api\/\d+\/envelope\/?$/.test(url.pathname))
    );
  } catch {
    return false;
  }
}

function requestPathname(rawUrl) {
  try {
    return new globalThis.URL(rawUrl).pathname;
  } catch {
    return '';
  }
}

function isHttpRequest(rawUrl) {
  try {
    const protocol = new globalThis.URL(rawUrl).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function uniqueEntries(entries) {
  const seen = new Set();
  return entries.filter((entry) => {
    const key = JSON.stringify(entry);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function isExpectedRouteCancellation(rawUrl, canceled, errorText, auditedOrigins) {
  const origins = auditedOrigins instanceof Set ? auditedOrigins : new Set(auditedOrigins);
  const origin = requestOrigin(rawUrl);
  return (
    (origins.has(origin) || isTelemetryRequest(rawUrl)) &&
    canceled === true &&
    String(errorText ?? '') === 'net::ERR_ABORTED'
  );
}

function normalizeExpectedHttpFailure(rule) {
  let origin;
  try {
    origin = new globalThis.URL(rule?.origin).origin;
  } catch {
    throw new Error('Expected HTTP failures need an exact origin.');
  }
  const method = String(rule?.method ?? '')
    .trim()
    .toUpperCase();
  const pathname = String(rule?.pathname ?? '').trim();
  const statuses = [...new Set(rule?.statuses ?? [])].map(Number);
  if (!method || !pathname.startsWith('/') || !statuses.length) {
    throw new Error('Expected HTTP failures need a method, absolute pathname, and statuses.');
  }
  if (statuses.some((status) => !Number.isInteger(status) || status < 400 || status > 599)) {
    throw new Error('Expected HTTP failure statuses must be integers from 400 to 599.');
  }
  return { origin, method, pathname, statuses, required: rule?.required !== false, seen: 0 };
}

function matchesExpectedHttpFailure(request, status, rule) {
  return (
    requestOrigin(request.url) === rule.origin &&
    request.method === rule.method &&
    requestPathname(request.url) === rule.pathname &&
    rule.statuses.includes(status)
  );
}

export function createAllRoutesBrowserAudit(
  browser,
  { auditedOrigins, timeoutMs = 10_000, quietMs = 150, pollMs = 25 } = {},
) {
  if (typeof browser?.on !== 'function') {
    throw new Error('All-route browser audit needs a CDP session with event subscriptions.');
  }
  const origins = auditedOrigins instanceof Set ? auditedOrigins : new Set(auditedOrigins ?? []);
  const requests = new Map();
  const pending = new Map();
  const browserErrors = [];
  const networkErrors = [];
  const networkCancellations = [];
  const expectedHttpOutcomes = [];
  const expectedHttpFailures = [];
  const disposers = [];
  let activityVersion = 0;
  let drainedVersion = 0;
  let lastActivity = Date.now();

  const touch = () => {
    activityVersion += 1;
    lastActivity = Date.now();
  };
  const requestFor = (requestId, fallback = {}) =>
    requests.get(requestId) ?? {
      url: String(fallback.url ?? ''),
      method: String(fallback.method ?? 'GET').toUpperCase(),
      type: String(fallback.type ?? 'Other'),
    };
  const recordHttpFailure = (request, rawStatus) => {
    const status = Number(rawStatus);
    if (!Number.isInteger(status) || status < 400) return;
    const expected = expectedHttpFailures.find((rule) =>
      matchesExpectedHttpFailure(request, status, rule),
    );
    const entry = {
      method: request.method,
      url: requestLabel(request.url),
      status,
    };
    if (expected) {
      expected.seen += 1;
      expectedHttpOutcomes.push(entry);
      return;
    }
    networkErrors.push({
      kind: 'http-error',
      ...entry,
      text: `${request.method} ${requestLabel(request.url)} answered HTTP ${status}`,
    });
  };

  disposers.push(
    browser.on('Runtime.consoleAPICalled', (event) => {
      if (event.type !== 'error' && event.type !== 'assert') return;
      touch();
      browserErrors.push({
        kind: `console.${event.type}`,
        text: (event.args ?? []).map(remoteObjectText).join(' '),
      });
    }),
    browser.on('Runtime.exceptionThrown', (event) => {
      touch();
      const details = event.exceptionDetails ?? {};
      browserErrors.push({
        kind: 'page-exception',
        text:
          details.exception?.description ??
          details.text ??
          `${details.url ?? 'unknown source'}:${details.lineNumber ?? 0}`,
      });
    }),
    browser.on('Log.entryAdded', (event) => {
      if (event.entry?.level !== 'error') return;
      touch();
      browserErrors.push({
        kind: 'browser-log',
        text: [event.entry.url, event.entry.text].filter(Boolean).join(' '),
      });
    }),
    browser.on('Network.requestWillBeSent', ({ requestId, request, type, redirectResponse }) => {
      if (!isHttpRequest(request?.url) || isTelemetryRequest(request.url)) return;
      touch();
      if (redirectResponse) {
        const redirectedRequest = requestFor(requestId, {
          url: redirectResponse.url,
          method: request?.method,
          type,
        });
        recordHttpFailure(
          { ...redirectedRequest, url: redirectResponse.url ?? redirectedRequest.url },
          redirectResponse.status,
        );
      }
      const entry = {
        url: request.url,
        method: String(request.method ?? 'GET').toUpperCase(),
        type: String(type ?? 'Other'),
      };
      requests.set(requestId, entry);
      if (FINITE_REQUEST_TYPES.has(entry.type)) pending.set(requestId, entry);
    }),
    browser.on('Network.responseReceived', ({ requestId, response, type }) => {
      if (!isHttpRequest(response?.url) || isTelemetryRequest(response.url)) return;
      touch();
      const status = Number(response.status);
      if (
        status >= 200 &&
        status < 400 &&
        String(response.mimeType ?? '')
          .toLowerCase()
          .startsWith('text/event-stream')
      ) {
        pending.delete(requestId);
        return;
      }
      const request = requestFor(requestId, { url: response.url, type });
      recordHttpFailure({ ...request, url: response.url ?? request.url }, response.status);
    }),
    browser.on('Network.loadingFinished', ({ requestId }) => {
      if (!requests.has(requestId) && !pending.has(requestId)) return;
      touch();
      pending.delete(requestId);
      requests.delete(requestId);
    }),
    browser.on('Network.requestServedFromCache', ({ requestId }) => {
      if (!requests.has(requestId) && !pending.has(requestId)) return;
      touch();
      pending.delete(requestId);
    }),
    browser.on('Network.loadingFailed', ({ requestId, canceled, errorText, type }) => {
      const request = requestFor(requestId, { type });
      if (!isHttpRequest(request.url) || isTelemetryRequest(request.url)) return;
      touch();
      pending.delete(requestId);
      requests.delete(requestId);
      const normalizedError = String(errorText ?? '');
      const entry = {
        method: request.method,
        url: requestLabel(request.url),
        errorText: normalizedError,
      };
      if (isExpectedRouteCancellation(request.url, canceled, normalizedError, origins)) {
        networkCancellations.push(entry);
        return;
      }
      networkErrors.push({
        kind: 'network-error',
        ...entry,
        text: `${request.method} ${requestLabel(request.url)} failed to load (${normalizedError || 'unknown error'})`,
      });
    }),
  );

  const assertDrained = (action) => {
    if (pending.size || activityVersion !== drainedVersion) {
      throw new Error(`All-route browser audit must drain before ${action}.`);
    }
  };

  return {
    releasePendingAfterRedirect() {
      const released = pending.size;
      pending.clear();
      requests.clear();
      touch();
      return released;
    },
    expectHttpFailure(rule) {
      assertDrained('installing an expected HTTP outcome');
      const normalized = normalizeExpectedHttpFailure(rule);
      if (
        expectedHttpFailures.some(
          (candidate) =>
            candidate.method === normalized.method &&
            candidate.origin === normalized.origin &&
            candidate.pathname === normalized.pathname &&
            candidate.statuses.some((status) => normalized.statuses.includes(status)),
        )
      ) {
        throw new Error(
          `Duplicate expected HTTP failure for ${normalized.method} ${normalized.origin}${normalized.pathname}.`,
        );
      }
      expectedHttpFailures.push(normalized);
    },
    async drain(label) {
      const deadline = Date.now() + timeoutMs;
      while (true) {
        if (pending.size === 0 && Date.now() - lastActivity >= quietMs) {
          drainedVersion = activityVersion;
          return;
        }
        if (Date.now() >= deadline) break;
        await delay(pollMs);
      }
      if (pending.size) {
        const first = pending.values().next().value;
        networkErrors.push({
          kind: 'network-timeout',
          method: first.method,
          url: requestLabel(first.url),
          text: `${pending.size} request(s) did not drain after ${label}; first was ${first.method} ${requestLabel(first.url)}`,
        });
        pending.clear();
        touch();
      } else {
        networkErrors.push({
          kind: 'network-timeout',
          method: '',
          url: '',
          text: `browser requests did not reach the ${quietMs}ms quiet window after ${label}`,
        });
        touch();
      }
      drainedVersion = activityVersion;
    },
    snapshot() {
      assertDrained('taking a snapshot');
      const missingExpected = expectedHttpFailures
        .filter((rule) => rule.required && rule.seen === 0)
        .map((rule) => ({
          kind: 'expected-http-missing',
          method: rule.method,
          url: `${rule.origin}${rule.pathname}`,
          statuses: rule.statuses,
          text: `expected ${rule.method} ${rule.origin}${rule.pathname} to answer ${rule.statuses
            .map((status) => `HTTP ${status}`)
            .join(' or ')}`,
        }));
      return {
        browserErrors: uniqueEntries(browserErrors),
        networkErrors: uniqueEntries([...networkErrors, ...missingExpected]),
        networkCancellations: uniqueEntries(networkCancellations),
        expectedHttpOutcomes: uniqueEntries(expectedHttpOutcomes),
      };
    },
    reset() {
      assertDrained('reset');
      requests.clear();
      browserErrors.length = 0;
      networkErrors.length = 0;
      networkCancellations.length = 0;
      expectedHttpOutcomes.length = 0;
      expectedHttpFailures.length = 0;
      activityVersion = 0;
      drainedVersion = 0;
      lastActivity = Date.now();
    },
    close() {
      assertDrained('close');
      for (const dispose of disposers.splice(0)) dispose();
    },
  };
}
