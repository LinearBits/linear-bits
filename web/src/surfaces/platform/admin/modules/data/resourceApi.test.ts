import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bulkCreateResource,
  fetchResourceCatalog,
  listResource,
  recordResourceExport,
} from './resourceApi';

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('database resource response contracts', () => {
  beforeEach(() => vi.stubEnv('VITE_API_SERVER_URL', 'https://api.example.test'));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('does not treat a missing table catalog as an empty database', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await expect(fetchResourceCatalog()).rejects.toThrow('Incomplete resource catalog response');
  });

  it('posts an export audit and throws when the server refuses it', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    await recordResourceExport('games', { format: 'csv', rows: 3, filters: { title: 'Snake' } });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/api/admin/resources/games/exports');
    expect((init as RequestInit).method).toBe('POST');
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      format: 'csv',
      rows: 3,
      filters: { title: 'Snake' },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'audit failed' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    await expect(recordResourceExport('games', { format: 'csv', rows: 3 })).rejects.toThrow();
  });

  it('does not treat a missing row total as an empty table', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ rows: [] })));

    await expect(listResource('interview_sessions')).rejects.toThrow(
      'Incomplete resource list response',
    );
  });

  it('sends imported rows as one bounded bulk-create request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ created: 2 }));
    vi.stubGlobal('fetch', fetchMock);
    await bulkCreateResource('tags', [{ id: 'a' }, { id: 'b' }]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/api/admin/resources/tags/bulk');
    expect((init as RequestInit).method).toBe('POST');
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      op: 'create',
      rows: [{ id: 'a' }, { id: 'b' }],
    });
  });
});
