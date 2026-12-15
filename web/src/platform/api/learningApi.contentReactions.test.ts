import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPlatformConfiguredCache, setPlatformFetchAudience } from './platformClient';
import { fetchContentReaction } from './learningApi';

function snapshot(count: number): Response {
  return new Response(JSON.stringify({ counts: { 'locks-in': count }, score: count, mine: null }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchContentReaction', () => {
  beforeEach(() => {
    // The function answers an empty tally under Vitest unless told otherwise.
    vi.stubEnv('VITEST', '');
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('sends a fresh read of its own instead of joining a GET already in flight', async () => {
    const releases: ((response: Response) => void)[] = [];
    const fetchMock = vi.fn<typeof fetch>(
      () =>
        new Promise<Response>((resolve) => {
          releases.push(resolve);
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const beforeVote = fetchContentReaction('scene', 'two-sum');
    const sharedBeforeVote = fetchContentReaction('scene', 'two-sum');
    const afterVote = fetchContentReaction('scene', 'two-sum', undefined, { fresh: true });
    // A second vote's read must not ride on the first vote's read either.
    const afterSecondVote = fetchContentReaction('scene', 'two-sum', undefined, { fresh: true });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ cache: 'no-store' });
    releases[0]!(snapshot(1));
    releases[1]!(snapshot(2));
    releases[2]!(snapshot(3));

    await expect(beforeVote).resolves.toMatchObject({ data: { counts: { 'locks-in': 1 } } });
    await expect(sharedBeforeVote).resolves.toMatchObject({ data: { counts: { 'locks-in': 1 } } });
    await expect(afterVote).resolves.toMatchObject({ data: { counts: { 'locks-in': 2 } } });
    await expect(afterSecondVote).resolves.toMatchObject({ data: { counts: { 'locks-in': 3 } } });
  });
});
