import { describe, expect, it, vi } from 'vitest';

/**
 * Public raster discovery is generic and carries no authored selection table.
 * A problem with only nested published plates still forms its own gallery.
 */

const CATALOG = [
  'memory-scenes/problems/arrays/two-sum.webp',
  'memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.webp',
  // A second room for two-sum-sorted, published as a flat sibling…
  'memory-scenes/problems/arrays/two-sum-sorted-lighthouse.webp',
  'memory-scenes/problems/arrays/two-sum-sorted-lighthouse.mp4',
  // …and a third, in a folder of its own.
  'memory-scenes/problems/arrays/two-sum-sorted/harbour-dns-desk.webp',
  'memory-scenes/problems/arrays/task-scheduler/alternate/visual-cue-edit-1.webp',
  'memory-scenes/problems/arrays/task-scheduler-lighthouse.webp',
  'memory-scenes/problems/arrays/task-scheduler-lighthouse.mp4',
  'memory-scenes/problems/arrays/task-scheduler/harbour-dns-desk.webp',
];

vi.mock('@linearbits/shared/assets/catalog', () => ({
  catalogAssetUrl: (logicalPath: string) =>
    CATALOG.includes(logicalPath) ? `https://cdn.test/catalog/${logicalPath}` : null,
  catalogEntry: (logicalPath: string) =>
    CATALOG.includes(logicalPath)
      ? { key: logicalPath, sha256: '', bytes: 0, width: 1672, height: 941 }
      : null,
}));

vi.mock('@linearbits/shared/assets/catalogHelpers', () => ({
  listCatalogByPrefix: (prefix: string) =>
    CATALOG.filter((logicalPath) => logicalPath.startsWith(prefix)).map((logicalPath) => ({
      logicalPath,
      url: `https://cdn.test/catalog/${logicalPath}`,
      entry: { key: logicalPath, sha256: '', bytes: 0 },
    })),
}));

vi.mock('@linearbits/shared/assets/problem-room-runtime-selections', () => ({
  runtimeProblemRoomSelection: () => null,
}));

const { problemMemoryRooms } = await import('./problemMemoryRooms');

describe('a problem’s own rooms', () => {
  it('finds only this problem’s nested public rooms when its parent was retired', () => {
    const rooms = problemMemoryRooms('task-scheduler', 'Task Scheduler');

    // An alternate is a second take on a reading, so the reading leads.
    expect(rooms.map((room) => [room.id, room.variant])).toEqual([
      ['problem-harbour-dns-desk', 'Harbour Dns Desk'],
      ['problem-alternate-visual-cue-edit-1', 'Alternate Visual Cue Edit 1'],
    ]);
    expect(rooms.every((room) => room.kind === 'problem')).toBe(true);
    expect(rooms.every((room) => room.name === 'Task Scheduler')).toBe(true);
    expect(rooms[0]?.videoUrl).toBeNull();
  });

  it('never lends a room to the problem whose slug is a prefix of it', () => {
    const rooms = problemMemoryRooms('prep-arrays-two-sum', 'Two sum');

    // `two-sum-sorted*` belongs to two-sum-sorted, not to two-sum.
    expect(rooms.map((room) => room.id)).toEqual([
      'scene-book-memory-two-sum-shared-cabinet-refined-v1',
      'scene-book-memory-two-sum-brute-force-second-solution-v1',
    ]);
    expect(rooms[0]?.imageUrl).toBe('/assets/scene-book/two-sum-shared-cabinet-refined-v1.webp');
    expect(rooms.every((room) => !room.imageUrl.includes('two-sum-sorted'))).toBe(true);
  });
});
