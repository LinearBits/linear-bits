import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readPlatformSceneDefaultVersion,
  setPlatformSceneDefault,
} from './platformSceneDefaultApi';

const requests = vi.hoisted(() => ({
  fetch: vi.fn(),
  auth: vi.fn(),
}));

vi.mock('@linearbits/shared/api/client', () => ({
  platformFetchStatus: requests.fetch,
  platformAuthRequest: requests.auth,
}));

beforeEach(() => {
  requests.fetch.mockReset();
  requests.auth.mockReset();
  requests.fetch.mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      problems: [
        {
          problemId: 'two-sum',
          frontSceneDisplayVersion: 7,
          scenes: [{ id: 'scene-one', published: true, displayVersion: 4 }],
        },
      ],
    },
  });
});

describe('platform illustration default API', () => {
  it('reads the CAS version for a published scene or the front illustration', async () => {
    await expect(readPlatformSceneDefaultVersion('two-sum', 'scene-one', true)).resolves.toBe(4);
    await expect(readPlatformSceneDefaultVersion('two-sum', 'front-scene', true)).resolves.toBe(7);
    expect(requests.fetch).toHaveBeenCalledWith('/api/admin/memory-scenes');
  });

  it('rejects an unpublished target and an unavailable front illustration', async () => {
    await expect(readPlatformSceneDefaultVersion('two-sum', 'missing', true)).rejects.toThrow(
      'Only a published illustration',
    );
    await expect(readPlatformSceneDefaultVersion('two-sum', 'front-scene', false)).rejects.toThrow(
      'front illustration cannot',
    );
  });

  it('sends the selected scene and expected version through the audited admin route', () => {
    setPlatformSceneDefault('two sum', 'scene one', 4);
    expect(requests.auth).toHaveBeenCalledWith(
      '/api/admin/memory-scenes/two%20sum/scene%20one/set-default',
      { method: 'POST', body: JSON.stringify({ expectedVersion: 4 }) },
    );
  });
});
