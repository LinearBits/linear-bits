import { describe, expect, it, vi } from 'vitest';

const PARENT = 'memory-scenes/problems/binary-search/binary-search.webp';
const EXTENDED = 'memory-scenes/problems/binary-search/binary-search/extended.webp';
const VISUAL_CUE = 'memory-scenes/problems/binary-search/binary-search/visual-cue.webp';

vi.mock('@linearbits/shared/assets/catalog', () => ({
  catalogAssetUrl: (logicalPath: string) =>
    [PARENT, EXTENDED, VISUAL_CUE].includes(logicalPath)
      ? `https://cdn.test/catalog/${logicalPath}`
      : null,
  catalogEntry: (logicalPath: string) =>
    [PARENT, EXTENDED, VISUAL_CUE].includes(logicalPath)
      ? { key: `${logicalPath}.hash`, sha256: 'hash', bytes: 1, width: 1376, height: 768 }
      : null,
}));

vi.mock('@linearbits/shared/assets/catalogHelpers', () => ({
  listCatalogByPrefix: (prefix: string) =>
    [PARENT, EXTENDED, VISUAL_CUE]
      .filter((logicalPath) => logicalPath.startsWith(prefix))
      .map((logicalPath) => ({
        logicalPath,
        url: `https://cdn.test/catalog/${logicalPath}`,
        entry: { key: `${logicalPath}.hash`, sha256: 'hash', bytes: 1 },
      })),
}));

vi.mock('@linearbits/shared/assets/problem-room-runtime-selections', () => ({
  runtimeProblemRoomSelection: (itemId: string) =>
    itemId === 'binary-search'
      ? {
          itemId,
          selectedRoomId: 'problem-visual-cue',
          publishedRooms: [
            { role: 'extension', roomId: 'problem-visual-cue', logicalPath: VISUAL_CUE },
            { role: 'parent', roomId: 'problem', logicalPath: PARENT },
            { role: 'extension', roomId: 'problem-extended', logicalPath: EXTENDED },
          ],
        }
      : null,
}));

const { problemMemoryRooms } = await import('./problemMemoryRooms');

describe('problem room publication policy', () => {
  it('renders the parent and extended page before the default visual cue', () => {
    const rooms = problemMemoryRooms('binary-search', 'Binary search');

    expect(rooms.map((room) => room.id)).toEqual([
      'problem',
      'problem-extended',
      'problem-visual-cue',
    ]);
    expect(rooms[0]?.imageLogicalPath).toBe(PARENT);
    expect(rooms[1]?.imageLogicalPath).toBe(EXTENDED);
    expect(rooms[2]?.variant).toBe('Visual Cue');
    expect(rooms[2]?.isDefault).toBe(true);
    expect(rooms[2]?.metadata).toBeUndefined();
  });

  it('does not render catalog extras that are absent from the publication policy', () => {
    expect(
      problemMemoryRooms('binary-search', 'Binary search').map((room) => room.imageLogicalPath),
    ).toEqual([PARENT, EXTENDED, VISUAL_CUE]);
  });
});
