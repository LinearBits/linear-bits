import { afterEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import {
  commentExportPath,
  EMPTY_COMMENT_FILTERS,
  fetchCommentExport,
  restoreComment,
} from './communityApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
}));

function respond(body: string, init: { status?: number; type?: string } = {}) {
  return new Response(body, {
    status: init.status ?? 200,
    headers: { 'Content-Type': init.type ?? 'text/csv; charset=utf-8' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(platformAuthRequest).mockReset();
});

describe('fetchCommentExport', () => {
  it('returns the CSV text when the route answers text/csv', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => respond('id,body\nc-1,x'));
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchCommentExport({ ...EMPTY_COMMENT_FILTERS, status: 'all' });
    expect(res).toEqual({ ok: true, data: { available: true, csv: 'id,body\nc-1,x' } });
    expect(String(fetchMock.mock.calls[0]![0])).toContain(
      commentExportPath({ ...EMPTY_COMMENT_FILTERS, status: 'all' }),
    );
  });

  it('reports the tables as missing on an available:false JSON body, never as a file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respond('{"available":false}', { type: 'application/json' })),
    );
    expect(await fetchCommentExport(EMPTY_COMMENT_FILTERS)).toEqual({
      ok: true,
      data: { available: false },
    });
  });

  it('refuses a 200 that is neither CSV nor the availability answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respond('<html>', { type: 'text/html' })),
    );
    expect(await fetchCommentExport(EMPTY_COMMENT_FILTERS)).toEqual({
      ok: false,
      error: 'The export did not return a CSV file.',
    });
  });

  it('surfaces the server error on a refused export', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        respond('{"error":"community manage grant required"}', {
          status: 403,
          type: 'application/json',
        }),
      ),
    );
    expect(await fetchCommentExport(EMPTY_COMMENT_FILTERS)).toEqual({
      ok: false,
      error: 'community manage grant required',
    });
  });
});

describe('restoreComment', () => {
  it("keeps the server's 409 reason and falls back when it gives none", async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'author removed this comment',
    });
    expect(await restoreComment('c-1', 'why')).toEqual({
      ok: false,
      error: 'author removed this comment',
    });
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'Request failed (409)',
    });
    expect(await restoreComment('c-1', 'why')).toEqual({
      ok: false,
      error: 'This comment is not removed.',
    });
  });
});
