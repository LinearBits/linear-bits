/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import {
  reportCrash,
  resetCrashReporterForTests,
  resolveCrashBeaconEndpoint,
} from './crashReporter';

const ENDPOINT = 'https://api.example/api/client-errors';

// The transport is a cookie-less keepalive fetch — sendBeacon is deliberately
// not used (it always attaches same-site cookies; see post() in crashReporter).
const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 204 })));

async function payloads(): Promise<Record<string, unknown>[]> {
  // Let resource-error HEAD probes settle before reading the POSTed reports.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => JSON.parse(String(init?.body)));
}

function headProbes(): string[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'HEAD')
    .map(([input]) => String(input));
}

beforeEach(() => {
  fetchMock.mockClear();
  fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
  vi.stubGlobal('fetch', fetchMock);
  // happy-dom reports itself as automation; resource reports skip automation.
  vi.spyOn(navigator, 'webdriver', 'get').mockReturnValue(false);
  resetCrashReporterForTests(ENDPOINT);
  setConsent(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetCrashReporterForTests();
  resetConsentForTests();
});

describe('crash beacon endpoint rewrite', () => {
  it('stays on the Learn origin when the baked host is learn-dev or the dead API', () => {
    expect(
      resolveCrashBeaconEndpoint(
        'https://learn-dev.linearbits.com/api/client-errors',
        'https://linear-pad-learning-hub-development.up.railway.app/learn',
      ),
    ).toBe('https://linear-pad-learning-hub-development.up.railway.app/api/client-errors');
    expect(
      resolveCrashBeaconEndpoint(
        'https://api.linearbits.com/api/client-errors',
        'https://linearbits.com/',
      ),
    ).toBe('https://linearbits.com/api/client-errors');
  });

  it('does not rewrite a usable sibling sink', () => {
    expect(
      resolveCrashBeaconEndpoint(
        'https://jobs.example.test/api/client-errors',
        'https://games.linearbits.com/',
      ),
    ).toBe('https://jobs.example.test/api/client-errors');
  });

  it('rewrites the dead public API host even off the Learn hub', () => {
    expect(
      resolveCrashBeaconEndpoint(
        'https://api.linearbits.com/api/client-errors',
        'https://games.linearbits.com/',
      ),
    ).toBe('https://linearbits.com/api/client-errors');
  });
});

describe('crash beacon gating', () => {
  it('sends nothing when no endpoint is configured', () => {
    resetCrashReporterForTests();
    reportCrash(new Error('boom'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports regardless of analytics consent — first-party scrubbed crash telemetry', () => {
    // Legitimate-interest posture, matching the Sentry sink in reportError.ts:
    // consent gates measurement, not error reporting to our own origin.
    setConsent(false);
    reportCrash(new Error('boom'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retain browser and external-script teardown noise', () => {
    const cloudflare = new Error("Cannot read properties of undefined (reading 'at')");
    cloudflare.stack =
      `${cloudflare.message}\n` +
      '    at https://static.cloudflareinsights.com/beacon.min.js/v123:1:234';
    const embeddedBridge = new Error('Error invoking postMessage: Java object is gone');
    embeddedBridge.stack =
      `${embeddedBridge.message}\n` + '    at sendDataToNative (iabjs://bridge:1:10198)';

    reportCrash(new Error('Script error.'));
    reportCrash(cloudflare);
    reportCrash(embeddedBridge);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('crash beacon payload', () => {
  it('carries the boundary context and strips identifying detail', async () => {
    window.history.replaceState({}, '', '/learn/dojo?room=8F2A11');
    reportCrash(new TypeError('cannot read notes for learner@example.com'), {
      where: 'shell-boundary',
      tags: { label: 'app' },
      extra: { componentStack: 'at ProblemPanelBody' },
    });

    const [report] = await payloads();
    expect(report).toMatchObject({
      v: 1,
      name: 'TypeError',
      message: 'cannot read notes for [email]',
      where: 'shell-boundary',
      tags: { label: 'app' },
      extra: { componentStack: 'at ProblemPanelBody' },
    });
    expect(String(report?.url)).toMatch(/\/learn\/dojo$/);
  });

  it('redacts opaque tokens that ride inside a crash message', async () => {
    reportCrash(new Error('PUT rejected for session_9f2b7c41aa8e4d0fb6c3e5a7d1904f22'));

    const [report] = await payloads();
    expect(report?.message).toBe('PUT rejected for [token]');
  });

  it('redacts the stack header too — it repeats the message verbatim', async () => {
    reportCrash(new Error('invite for learner@example.com failed'));

    const [report] = await payloads();
    // The frames themselves keep their chunk hashes, so the build still maps.
    expect(String(report?.stack)).toContain('[email]');
    expect(String(report?.stack)).not.toContain('learner@example.com');
  });

  it('redacts tags, which callers can fill with a slug or an id', async () => {
    reportCrash(new Error('boom'), { tags: { panel: 'node:9f2b7c41aa8e4d0fb6c3e5a7d1904f22' } });

    const [report] = await payloads();
    expect(report?.tags).toEqual({ panel: 'node:[token]' });
  });

  it('strips query data from relative path and URL extras', async () => {
    reportCrash(new Error('admin request failed'), {
      extra: {
        path: '/api/admin/memory-rooms/room-1/annotations?reason=private-audit-reason',
        url: 'https://api.example/interview?candidate=private-name',
      },
    });

    const [report] = await payloads();
    expect(report?.extra).toEqual({
      path: '/api/admin/memory-rooms/room-1/annotations',
      url: 'https://api.example/interview',
    });
    expect(JSON.stringify(report)).not.toContain('private-audit-reason');
    expect(JSON.stringify(report)).not.toContain('private-name');
  });

  it('redacts the error name, where tag, and opaque page-path segments', async () => {
    window.history.replaceState({}, '', '/share/session_9f2b7c41aa8e4d0fb6c3e5a7d1904f22');
    const error = new Error('boom');
    error.name = 'Failure_9f2b7c41aa8e4d0fb6c3e5a7d1904f22';
    reportCrash(error, { where: 'route_9f2b7c41aa8e4d0fb6c3e5a7d1904f22' });

    const [report] = await payloads();
    expect(report?.name).toBe('[token]');
    expect(report?.where).toBe('[token]');
    expect(report?.url).toBe('http://localhost:3000/share/[token]');
  });

  it('wraps a non-Error throw so the report still has a message', async () => {
    reportCrash('plain string failure');

    const [report] = await payloads();
    expect(report).toMatchObject({ name: 'Error', message: 'plain string failure' });
  });
});

describe('crash beacon volume', () => {
  it('deduplicates a repeated crash for 30 seconds, then reports a new incident', () => {
    let now = new Date('2026-09-08T12:00:00Z').getTime();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const boom = () => new Error('same failure');
    reportCrash(boom());
    reportCrash(boom());
    now += 29_999;
    reportCrash(boom());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    now += 1;
    reportCrash(boom());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stops after the session limit even when every crash is different', () => {
    for (let i = 0; i < 30; i += 1) reportCrash(new Error(`failure ${i}`));

    expect(fetchMock).toHaveBeenCalledTimes(12);
  });
});

describe('crash beacon resilience', () => {
  it('posts keepalive with credentials omitted — reports must not carry cookies', () => {
    reportCrash(new Error('cookie check'));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      keepalive: true,
      credentials: 'omit',
    });
  });

  it('never throws out of the crash path when the transport fails', () => {
    fetchMock.mockImplementation(() => {
      throw new Error('fetch exploded');
    });

    expect(() => reportCrash(new Error('boom'))).not.toThrow();
  });
});

describe('global handlers', () => {
  it('captures uncaught errors and unhandled rejections', async () => {
    window.dispatchEvent(
      new ErrorEvent('error', { error: new Error('uncaught boom'), message: 'uncaught boom' }),
    );
    // happy-dom has no PromiseRejectionEvent constructor; the handler only reads
    // `reason`, so a plain event carrying one exercises the same path.
    window.dispatchEvent(
      Object.assign(new Event('unhandledrejection'), { reason: new Error('rejected boom') }),
    );

    const reports = await payloads();
    expect(reports.map((report) => report.where)).toEqual(['window-error', 'unhandled-rejection']);
  });

  it('wraps a string-only error event so it fingerprints like an Error', async () => {
    window.dispatchEvent(new ErrorEvent('error', { message: 'bare string throw' }));
    window.dispatchEvent(new ErrorEvent('error', { message: 'bare string throw' }));
    const reports = await payloads();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ name: 'Error', message: 'bare string throw' });
  });

  it('still drops cross-origin "Script error." noise', async () => {
    window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }));
    expect(await payloads()).toHaveLength(0);
  });

  it('reports resource load failures from the capture phase with a scrubbed URL', async () => {
    // Element `error` events do not bubble; only a capture listener sees them.
    // An <img> rather than a <script>: happy-dom tries to execute an appended
    // script and logs a NotSupportedError; the handler path is tag-agnostic.
    const img = document.createElement('img');
    img.src = 'https://cdn.example/assets/plate-abc123.webp?token=secret#frag';
    document.body.appendChild(img);
    img.dispatchEvent(new Event('error'));
    const reports = await payloads();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      where: 'resource-error',
      message: 'Failed to load img https://cdn.example/assets/plate-abc123.webp',
      tags: { tag: 'img', probe: 'unprobed' },
    });
    expect(JSON.stringify(reports[0])).not.toContain('secret');
    img.remove();
  });

  it('ignores the expected guest auth preload failure while reporting other failed links', async () => {
    const auth = document.createElement('link');
    auth.rel = 'preload';
    auth.as = 'fetch';
    auth.href = '/api/auth/me';
    document.head.appendChild(auth);
    auth.dispatchEvent(new Event('error'));

    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(new Response(null, { status: init?.method === 'HEAD' ? 404 : 204 })),
    );
    const asset = document.createElement('link');
    asset.rel = 'preload';
    asset.as = 'fetch';
    asset.href = '/api/catalog';
    document.head.appendChild(asset);
    asset.dispatchEvent(new Event('error'));

    const reports = await payloads();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      where: 'resource-error',
      message: `Failed to load link ${location.origin}/api/catalog`,
      tags: { tag: 'link', probe: 'http-404' },
    });
    auth.remove();
    asset.remove();
  });

  it('drops a same-origin failure when the asset still serves (client-side block)', async () => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/assets/problem-marks-CH0Xl9B2.css';
    document.head.appendChild(link);
    link.dispatchEvent(new Event('error'));
    expect(await payloads()).toHaveLength(0);
    expect(headProbes()).toEqual([`${location.origin}/assets/problem-marks-CH0Xl9B2.css`]);
    link.remove();
  });

  it('reports a same-origin failure the probe cannot reach', async () => {
    fetchMock.mockImplementation((_input, init) =>
      init?.method === 'HEAD'
        ? Promise.reject(new TypeError('Failed to fetch'))
        : Promise.resolve(new Response(null, { status: 204 })),
    );
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/assets/orbit-DwfmkMPx.css';
    document.head.appendChild(link);
    link.dispatchEvent(new Event('error'));
    const reports = await payloads();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      where: 'resource-error',
      tags: { tag: 'link', probe: 'network' },
    });
    link.remove();
  });

  it.each(['Googlebot/2.1', 'GoogleOther'])('skips resource failures from %s', async (crawler) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      `Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X) Chrome/157.0 Mobile Safari/537.36 (compatible; ${crawler})`,
    );
    const img = document.createElement('img');
    img.src = 'https://cdn.example/assets/x.webp';
    document.body.appendChild(img);
    img.dispatchEvent(new Event('error'));
    expect(await payloads()).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
    img.remove();
  });

  it('drops stale-chunk failures while the recovery reload is pending', async () => {
    const pending = window as unknown as Record<string, unknown>;
    pending.__linearPadStaleChunkReloadScheduled = true;
    try {
      window.dispatchEvent(
        Object.assign(new Event('unhandledrejection'), {
          reason: new TypeError(
            'Failed to fetch dynamically imported module: https://x/assets/a-12345678.js',
          ),
        }),
      );
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/assets/orbit-DwfmkMPx.css';
      document.head.appendChild(link);
      link.dispatchEvent(new Event('error'));
      expect(await payloads()).toEqual([]);
      expect(headProbes()).toEqual([]);
      link.remove();
    } finally {
      delete pending.__linearPadStaleChunkReloadScheduled;
    }
  });

  it('does not probe a failed resource when no report could be sent', async () => {
    resetCrashReporterForTests('');
    const img = document.createElement('img');
    img.src = '/x.png';
    document.body.appendChild(img);
    img.dispatchEvent(new Event('error'));
    expect(headProbes()).toEqual([]);

    resetCrashReporterForTests(ENDPOINT);
    for (let i = 0; i < 12; i += 1) reportCrash(new Error(`distinct ${i}`));
    img.dispatchEvent(new Event('error'));
    expect(headProbes()).toEqual([]);
    img.remove();
  });

  it('sends one probe for a burst of failures on the same URL', async () => {
    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(new Response(null, { status: init?.method === 'HEAD' ? 404 : 204 })),
    );
    const imgs = Array.from({ length: 5 }, () => {
      const img = document.createElement('img');
      img.src = '/avatar.png';
      document.body.appendChild(img);
      return img;
    });
    for (const img of imgs) img.dispatchEvent(new Event('error'));
    expect(await payloads()).toHaveLength(1);
    expect(headProbes()).toEqual([`${location.origin}/avatar.png`]);
    for (const img of imgs) img.remove();
  });

  it('ignores element error events without a src or href', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);
    div.dispatchEvent(new Event('error'));
    expect(await payloads()).toHaveLength(0);
    div.remove();
  });
});
