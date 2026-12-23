import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ErrorReportContext } from '@/lib/observability/reportError';

const reportError = vi.hoisted(() =>
  vi.fn<(error: unknown, context?: ErrorReportContext) => void>(),
);
vi.mock('@/lib/observability/reportError', () => ({
  reportError,
  redactTelemetryText: (v: string) => v,
  scrubTelemetryStack: (v: string | undefined) => v,
  scrubUrl: (v: string) => v,
  setFirstPartyErrorSink: () => {},
}));

type Listener = () => void;

/** The node test environment has no document; the client reads one on first use. */
function fakeDocument() {
  const listeners = new Map<string, Listener[]>();
  return {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener(type: string, listener: Listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    removeEventListener() {},
    fire(type: string) {
      for (const listener of listeners.get(type) ?? []) listener();
    },
  };
}

function stalledFetch() {
  return vi.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), {
          once: true,
        });
      }),
  );
}

describe('deadline reports and page visibility', () => {
  let doc: ReturnType<typeof fakeDocument>;
  let client: typeof import('./platformClient');

  beforeEach(async () => {
    vi.resetModules();
    reportError.mockClear();
    doc = fakeDocument();
    vi.stubGlobal('document', doc);
    vi.stubGlobal('fetch', stalledFetch());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    client = await import('./platformClient');
    // The client watches visibility from its first use, which the app makes at boot.
    client.resetPlatformConfiguredCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function deadlineReports(): Promise<number> {
    reportError.mockClear();
    const pending = client.platformFetchResult('/api/learning/guest-import', {
      method: 'POST',
      body: '{}',
    });
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(pending).resolves.toMatchObject({ reason: 'deadline-exceeded' });
    return reportError.mock.calls.filter(([error]) =>
      String((error as Error).message).startsWith('Platform request deadline exceeded'),
    ).length;
  }

  it('reports a deadline on a page that stayed in front', async () => {
    expect(await deadlineReports()).toBe(1);
  });

  it('mutes a deadline that fires right after a long-hidden tab returns', async () => {
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    doc.visibilityState = 'visible';
    doc.fire('visibilitychange');
    expect(await deadlineReports()).toBe(0);
  });

  it('mutes a deadline while the page is hidden', async () => {
    doc.visibilityState = 'hidden';
    expect(await deadlineReports()).toBe(0);
  });

  it('reports again once the page has been back past the grace window', async () => {
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    doc.visibilityState = 'visible';
    doc.fire('visibilitychange');
    await vi.advanceTimersByTimeAsync(61_000);
    expect(await deadlineReports()).toBe(1);
  });
});
