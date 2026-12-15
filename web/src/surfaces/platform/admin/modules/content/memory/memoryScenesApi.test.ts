import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  createAdminMemoryScene,
  fetchAdminMemoryScenes,
  publishAdminMemoryScene,
  reorderAdminMemoryScenes,
  setDefaultAdminMemoryScene,
  unpublishAdminMemoryScene,
  updateAdminMemoryScene,
  uploadAdminMemorySceneImage,
} from './memoryScenesApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
  platformFetchStatus: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(platformFetchStatus).mockResolvedValue({
    ok: true,
    status: 200,
    data: { problems: [], assets: [], uploads: [], totals: { problems: 0, active: 0, deleted: 0 } },
  });
  vi.mocked(platformAuthRequest).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true },
  });
});

describe('memoryScenesApi', () => {
  it('loads the protected admin catalog', async () => {
    await expect(fetchAdminMemoryScenes()).resolves.toEqual({
      problems: [],
      assets: [],
      uploads: [],
      totals: { problems: 0, active: 0, deleted: 0 },
    });
    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/memory-scenes');
  });

  it('sends typed create and versioned edit payloads', async () => {
    const input = {
      title: 'Partner Café',
      trigger: 'Need then look',
      story: 'Find the missing partner before storing the current value.',
      artSrc: 'https://assets.example/scene.webp',
      motifIds: ['lookup-gate'],
      reason: 'Clarify the production scene',
    };
    await createAdminMemoryScene('two sum/a', { ...input, id: 'partner-cafe', publish: false });
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/admin/memory-scenes/two%20sum%2Fa', {
      method: 'POST',
      body: JSON.stringify({ ...input, id: 'partner-cafe', publish: false }),
    });

    await updateAdminMemoryScene('two sum/a', 'café?', { ...input, expectedVersion: 4 });
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/memory-scenes/two%20sum%2Fa/caf%C3%A9%3F',
      { method: 'PATCH', body: JSON.stringify({ ...input, expectedVersion: 4 }) },
    );
  });

  it('encodes both path segments and sends the audit note for publish and unpublish', async () => {
    await unpublishAdminMemoryScene('two sum/a', 'café?', '  Art is off-model  ');
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/memory-scenes/two%20sum%2Fa/caf%C3%A9%3F/unpublish',
      { method: 'POST', body: JSON.stringify({ reason: 'Art is off-model' }) },
    );

    await publishAdminMemoryScene('two sum/a', 'café?');
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/memory-scenes/two%20sum%2Fa/caf%C3%A9%3F/publish',
      { method: 'POST', body: JSON.stringify({ reason: '' }) },
    );
  });

  it('uploads the raw image with its own content type and a readable name', async () => {
    const image = new Blob(['webp'], { type: 'image/webp' });
    await uploadAdminMemorySceneImage(image, ' two sum & café.webp ');
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/memory-scene-images?name=two%20sum%20%26%20caf%C3%A9.webp',
      { method: 'POST', body: image, headers: { 'Content-Type': 'image/webp' } },
    );

    await uploadAdminMemorySceneImage(image, '   ');
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/admin/memory-scene-images', {
      method: 'POST',
      body: image,
      headers: { 'Content-Type': 'image/webp' },
    });
  });

  it('surfaces list failures to the panel', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'scene catalog unavailable',
    });
    await expect(fetchAdminMemoryScenes()).rejects.toThrow('scene catalog unavailable');
  });

  it('submits the full active scene order with each display version', async () => {
    await reorderAdminMemoryScenes('two sum/a', [
      { sceneId: 'map-detective', expectedVersion: 0 },
      { sceneId: 'café?', expectedVersion: 5 },
    ]);
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/memory-scenes/two%20sum%2Fa/order',
      {
        method: 'PUT',
        body: JSON.stringify({
          items: [
            { sceneId: 'map-detective', expectedVersion: 0 },
            { sceneId: 'café?', expectedVersion: 5 },
          ],
        }),
      },
    );
  });

  it('encodes both path segments and sends the display version for set-default', async () => {
    await setDefaultAdminMemoryScene('two sum/a', 'café?', 3);
    expect(platformAuthRequest).toHaveBeenLastCalledWith(
      '/api/admin/memory-scenes/two%20sum%2Fa/caf%C3%A9%3F/set-default',
      { method: 'POST', body: JSON.stringify({ expectedVersion: 3 }) },
    );
  });
});
