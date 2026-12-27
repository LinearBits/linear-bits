import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAnimations, runBuild } from './saveApi';

function respond(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe('runBuild', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks the save-server for the manifest build', async () => {
    const fetchMock = respond(200, {
      ok: true,
      target: 'manifest',
      output: 'done',
      durationMs: 12,
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(runBuild('')).resolves.toEqual({
      ok: true,
      target: 'manifest',
      output: 'done',
      durationMs: 12,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/authoring/build');
    expect(JSON.parse(String(init.body))).toEqual({ target: 'manifest' });
  });

  it('resolves a failed build so its output can be shown', async () => {
    vi.stubGlobal('fetch', respond(500, { ok: false, output: 'boom', code: 1 }));

    await expect(runBuild('')).resolves.toEqual({
      ok: false,
      target: 'manifest',
      output: 'boom',
      code: 1,
    });
  });

  it('rejects a refused session instead of reporting a build failure', async () => {
    vi.stubGlobal('fetch', respond(401, { error: 'unauthorized' }));

    await expect(runBuild('')).rejects.toThrow('401');
  });
});

it('says the save server did not answer when a request runs out of time', async () => {
  const limit = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal);
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    return new Promise((_resolve, reject) => {
      init.signal!.addEventListener('abort', () => reject(new DOMException('', 'TimeoutError')));
    });
  });
  const pending = expect(fetchAnimations('http://save')).rejects.toThrow(/did not answer in time/);
  limit.abort();
  await pending;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
