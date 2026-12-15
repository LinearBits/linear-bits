import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({
  platformAuthRequest: vi.fn(),
  platformFetch: vi.fn(),
  platformFetchResult,
}));

import { pullPublicProblemPreview, pullPublicProblemPreviews } from './contentApi';

describe('public problem preview API', () => {
  beforeEach(() => {
    platformFetchResult.mockReset().mockResolvedValue({ ok: true, status: 200, data: null });
  });

  it('loads the collection without attaching an account session', async () => {
    await pullPublicProblemPreviews();
    expect(platformFetchResult).toHaveBeenCalledWith('/api/content/public-previews', {
      auth: false,
    });
  });

  it('encodes detail ids and preserves cancellation', async () => {
    const controller = new AbortController();
    await pullPublicProblemPreview('problem/with slash', controller.signal);
    expect(platformFetchResult).toHaveBeenCalledWith(
      '/api/content/public-previews/problem%2Fwith%20slash',
      { auth: false, signal: controller.signal },
    );
  });
});
