import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INVALID_RESPONSE_CODE, profileResponseSchema } from '@linearbits/shared/api';
import type { ErrorReportContext } from '@/lib/observability/reportError';
import {
  platformAuthRequest,
  platformFetchResult,
  resetPlatformConfiguredCache,
  setPlatformFetchAudience,
} from './platformClient';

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

type Me = { id: string; plan_id?: string; extra?: string };
const meSchema = profileResponseSchema<Me>();

describe('platformFetchResult response schema', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
    vi.restoreAllMocks();
    reportError.mockClear();
  });

  it('returns the body untouched (unknown keys kept) when it satisfies the schema', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ id: 'u1', plan_id: 'pro', extra: 'kept' })),
    );
    const result = await platformFetchResult<Me>('/api/auth/me', { schema: meSchema });
    expect(result).toEqual({
      ok: true,
      status: 200,
      data: { id: 'u1', plan_id: 'pro', extra: 'kept' },
    });
  });

  it('turns a wrong-shaped 200 into a typed failure and reports it without values', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ id: 42, email: 'secret@example.com' })),
    );
    const result = await platformFetchResult<Me>('/api/auth/me', { schema: meSchema });
    expect(result).toMatchObject({ ok: false, status: 200, code: INVALID_RESPONSE_CODE });
    expect(reportError).toHaveBeenCalledTimes(1);
    const [error, context] = reportError.mock.calls[0]!;
    expect((error as Error).message).toContain('failed schema: GET /api/auth/me');
    expect(JSON.stringify(context)).toContain('id:invalid_type');
    expect(JSON.stringify([error, context])).not.toContain('secret@example.com');
  });

  it('checks each caller but still shares one deduped request', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse({ id: 'u1' }));
    vi.stubGlobal('fetch', fetchMock);
    const strict = { parse: () => Promise.reject(new Error('unused')) as never };
    const [plain, checked] = await Promise.all([
      platformFetchResult<Me>('/api/auth/me'),
      platformFetchResult<Me>('/api/auth/me', {
        schema: {
          parse: (u) => ((u as { id?: unknown }).id === 'u1' ? (u as Me) : strict.parse()),
        },
      }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(plain.ok && checked.ok).toBe(true);
  });

  it('does not run the schema on a refusal or a bodiless 204', async () => {
    const parse = vi.fn((u: unknown) => u as Me);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse({ error: 'no' }, 404)));
    const refused = await platformFetchResult<Me>('/api/x', { schema: { parse } });
    expect(refused).toMatchObject({ ok: false, status: 404 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(null, 204)));
    const empty = await platformFetchResult<Me>('/api/y', { schema: { parse }, method: 'DELETE' });
    expect(empty).toEqual({ ok: true, status: 204, data: null });
    expect(parse).not.toHaveBeenCalled();
  });

  it('skips automatic GET replay when retry is false and strips retry from fetch init', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'down' }, 503));
    vi.stubGlobal('fetch', fetchMock);
    const result = await platformFetchResult('/api/articles/published', { retry: false });
    expect(result).toMatchObject({ ok: false, status: 503 });
    const apiCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/articles/published'),
    );
    expect(apiCalls).toHaveLength(1);
    const [, init] = apiCalls[0] as [string, Record<string, unknown>];
    expect('retry' in init).toBe(false);
  });
});

describe('platformAuthRequest', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
    vi.restoreAllMocks();
  });

  it('reports a bodiless success as null instead of inventing an empty object', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(null, 204)));
    const res = await platformAuthRequest<{ ok: boolean }>('/api/auth/stop-impersonation', {
      method: 'POST',
    });
    expect(res).toEqual({ ok: true, data: null });
  });

  it('fails a schema-checked request whose body is missing or malformed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(null, 204)));
    const empty = await platformAuthRequest<Me>('/api/auth/otp/verify', {
      method: 'POST',
      schema: meSchema,
    });
    expect(empty).toMatchObject({ ok: false, code: INVALID_RESPONSE_CODE });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ nope: true })));
    const bad = await platformAuthRequest<Me>('/api/auth/otp/verify', {
      method: 'POST',
      schema: meSchema,
    });
    expect(bad).toMatchObject({ ok: false, code: INVALID_RESPONSE_CODE });
  });
});
