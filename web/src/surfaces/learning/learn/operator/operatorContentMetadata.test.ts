import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadIllustrationMetadata, loadMemoryRoomMetadata } from './operatorContentMetadata';

const fetchMetadata = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/shared/api/client', () => ({
  platformFetchStatus: (...args: unknown[]) => fetchMetadata(...args),
}));

beforeEach(() => fetchMetadata.mockReset());

describe('operator content metadata', () => {
  it('distinguishes an indexed room from a recorded creation date', async () => {
    fetchMetadata.mockResolvedValue({
      ok: true,
      data: {
        kind: 'memory-room',
        itemId: 'two-sum',
        roomId: 'room-a',
        createdAt: null,
        roomIndexedAt: '2026-10-29T12:00:00Z',
        assetCreatedAt: null,
      },
    });
    const result = await loadMemoryRoomMetadata('two-sum', 'room-a');
    expect(fetchMetadata).toHaveBeenCalledWith(
      '/api/admin/content/metadata?kind=memory-room&itemId=two-sum&roomId=room-a',
    );
    expect(result.rows).toContainEqual({
      label: 'Record created',
      value: 'Not recorded for this source',
    });
    expect(result.rows.find((row) => row.label === 'Spec indexed')?.dateTime).toBe(
      '2026-10-29T12:00:00Z',
    );
    expect(result.rows).toContainEqual({
      label: 'Artwork uploaded',
      value: 'Not recorded for this source',
    });
  });

  it('shows an uploaded image timestamp when its media record supplies one', async () => {
    fetchMetadata.mockResolvedValue({
      ok: true,
      data: {
        kind: 'illustration',
        itemId: 'two-sum',
        sampleId: 'scene-a',
        assetCreatedAt: '2026-10-29T13:00:00Z',
      },
    });
    const result = await loadIllustrationMetadata('two-sum', 'scene-a', 'learn-scenes/a.webp');
    expect(fetchMetadata).toHaveBeenCalledWith(
      '/api/admin/content/metadata?kind=illustration&itemId=two-sum&sampleId=scene-a&src=learn-scenes%2Fa.webp',
    );
    expect(result.rows.find((row) => row.label === 'Artwork uploaded')?.dateTime).toBe(
      '2026-10-29T13:00:00Z',
    );
  });
});
