/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import type { Catalog, Item } from '@/content';
import { resetMemoryRoomOverridesForTests } from '@/lib/memory/memoryRoomOverrides';
import {
  problemMemoryRoomCanonicalKey,
  rawProblemMemoryRooms,
} from '@/surfaces/learning/learn/memory-room/problemMemoryRooms';
import {
  buildMemoryRoomWalk,
  isMemoryRoomDoorVisible,
  useMemoryRoomWalk,
} from './useMemoryRoomWalk';

describe('useMemoryRoomWalk', () => {
  // Without a CatalogProvider the hook reads the live catalog store, which
  // boots empty — an empty walk would make every assertion below vacuous.
  beforeEach(() => setLiveCatalog(staticCatalog, 'static'));
  afterEach(() => resetMemoryRoomOverridesForTests());

  it('walks the house in course, topic, catalog order', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    const { doors } = result.current;

    expect(doors).toHaveLength(24);
    // Ordinals are the room's address on the walk and must be dense and 1-based:
    // "door 47 of 381" is meaningless if the numbering has holes.
    expect(doors.map((door) => door.ordinal)).toEqual(doors.map((_, index) => index + 1));

    // Doors of one course are contiguous — a wing is a run of the walk, not a
    // filter over it.
    const firstSeen = new Map<string, number>();
    const lastSeen = new Map<string, number>();
    doors.forEach((door, index) => {
      if (!firstSeen.has(door.courseId)) firstSeen.set(door.courseId, index);
      lastSeen.set(door.courseId, index);
    });
    for (const [courseId, first] of firstSeen) {
      const last = lastSeen.get(courseId)!;
      const slice = doors.slice(first, last + 1);
      expect(slice.every((door) => door.courseId === courseId)).toBe(true);
    }
  });

  it('derives door identity without a bundled authored room index', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    for (const door of result.current.doors) {
      expect(problemMemoryRoomCanonicalKey(door.itemId, door.pluginId)).toBe(door.roomKey);
    }
  });

  it('opens each authored room at exactly one door', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    // The walk is a route through the house. Two catalog items can resolve to
    // one authored room (a curated problem and its imported twin share a plugin
    // id), and against the API catalog that put 21 rooms at two addresses each —
    // "door 1 of 402" for 381 rooms.
    const roomKeys = result.current.doors.map((door) => door.roomKey);
    expect(new Set(roomKeys).size).toBe(roomKeys.length);
  });

  it('does not turn an unauthored API problem into an extra room', () => {
    const course = staticCatalog.courses[0]!;
    const topic = course.topics[0]!;
    const source = topic.items.find((item) => item.kind === 'problem')!;
    const unauthored = {
      ...source,
      id: 'catalog-only-without-room',
      pluginId: 'catalog-only-without-room',
    } as Item;
    const apiCatalog = {
      ...staticCatalog,
      courses: [
        {
          ...course,
          topics: [{ ...topic, items: [...topic.items, unauthored] }, ...course.topics.slice(1)],
        },
        ...staticCatalog.courses.slice(1),
      ],
    } as Catalog;
    setLiveCatalog(apiCatalog, 'api');

    const { result } = renderHook(() => useMemoryRoomWalk());

    expect(result.current.door(unauthored.id)).toBeUndefined();
    expect(result.current.doors).toHaveLength(24);
  });

  it('opens a legacy alias twin under its curated id, where the learner stores key it', () => {
    // The API catalog can carry a legacy alias beside its curated original; when
    // the alias comes first on the walk, its door used to carry the alias id, so
    // the pick, recall grades and drill scores saved under `subsets` never showed.
    const curated = authoringCatalog.getItem('subsets');
    expect(curated).toBeTruthy();
    const twin = { ...curated!, id: 'imp-26-subsets' } as Item;
    const course = authoringCatalog.courses[0]!;
    const topic = course.topics[0]!;
    const apiCatalog = {
      ...authoringCatalog,
      courses: [
        {
          ...course,
          topics: [{ ...topic, items: [twin, ...topic.items] }, ...course.topics.slice(1)],
        },
        ...authoringCatalog.courses.slice(1),
      ],
    } as Catalog;
    setLiveCatalog(apiCatalog, 'api');

    const { result } = renderHook(() => useMemoryRoomWalk());
    const doors = result.current.doors.filter((door) => door.pluginId === curated!.pluginId);

    expect(doors.map((door) => door.itemId)).toEqual(['subsets']);
    expect(result.current.door('imp-26-subsets')?.itemId).toBe('subsets');
    expect(result.current.door('subsets')?.itemId).toBe('subsets');
  });

  it('resolves a door by item id or plugin id', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    const door = result.current.doors[0]!;
    expect(result.current.door(door.itemId)?.itemId).toBe(door.itemId);
    if (door.pluginId) expect(result.current.door(door.pluginId)?.itemId).toBe(door.itemId);
    expect(result.current.door('not-a-problem')).toBeUndefined();
  });

  it('resolves the legacy Two Sum link only when the sorted room is in the walk', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    const [first, second] = result.current.doors;
    const sorted = { ...second!, itemId: 'two-sum-sorted', pluginId: 'sorted', roomKey: 'sorted' };
    const other = { ...first!, itemId: 'other', pluginId: 'other', roomKey: 'other' };
    const walk = buildMemoryRoomWalk([other, sorted]);
    expect(walk.door('two-sum')?.itemId).toBe('two-sum-sorted');
    expect(buildMemoryRoomWalk([other]).door('two-sum')).toBeUndefined();
    const primary = { ...other, itemId: 'two-sum' };
    expect(buildMemoryRoomWalk([sorted, primary]).door('two-sum')?.itemId).toBe('two-sum');
  });

  it('wraps at both ends so the walk is a loop', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    const { doors, step } = result.current;
    const first = doors[0]!;
    const last = doors[doors.length - 1]!;

    expect(step(first.itemId, 1)?.itemId).toBe(doors[1]!.itemId);
    expect(step(first.itemId, -1)?.itemId).toBe(last.itemId);
    expect(step(last.itemId, 1)?.itemId).toBe(first.itemId);
    // An unknown id lands on the first door rather than nowhere: a mangled deep
    // link should still open a room.
    expect(step('not-a-problem', 1)?.itemId).toBe(first.itemId);
  });

  it('keeps the next door reachable when a retired twin has a separate room key', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    // Neighbours other than the canonical problem itself, wherever the catalog
    // happens to place its door.
    const [first, second, third] = result.current.doors.filter(
      (door) => door.itemId !== 'max-subarray-sum-k',
    );
    const canonical = { ...first!, itemId: 'max-subarray-sum-k' };
    const twin = {
      ...canonical,
      itemId: 'prep-arrays-max-sum-of-subarray-size-k',
      pluginId: 'retired-subarray-plugin',
      roomKey: 'retired-subarray-preview',
    };
    const walk = buildMemoryRoomWalk([canonical, second!, twin, third!]);

    expect(walk.doors.map((door) => door.itemId)).toEqual([
      canonical.itemId,
      second!.itemId,
      third!.itemId,
    ]);
    expect(walk.step(second!.itemId, 1)).toMatchObject({ itemId: third!.itemId, ordinal: 3 });
    // The walk renumbers doors, so compare the door it resolves, not the object.
    const canonicalDoor = { itemId: canonical.itemId, roomKey: canonical.roomKey, ordinal: 1 };
    expect(walk.door(twin.itemId)).toMatchObject(canonicalDoor);
    expect(walk.door(twin.roomKey)).toMatchObject(canonicalDoor);
  });

  it('drops a door whose rooms are all unpublished', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    const first = result.current.doors[0]!;
    const before = result.current.doors.length;
    const rooms = rawProblemMemoryRooms(first.itemId, first.title, first.pluginId, first.courseId);
    act(() => {
      resetMemoryRoomOverridesForTests(
        rooms.map((room) => ({
          itemId: first.itemId,
          roomId: room.id,
          hidden: true,
          isDefault: false,
          sortOrder: null,
          publishStatus: 'unpublished' as const,
        })),
      );
    });
    expect(result.current.door(first.itemId)).toBeUndefined();
    expect(result.current.doors).toHaveLength(before - 1);
    expect(result.current.doors.map((door) => door.ordinal)).toEqual(
      result.current.doors.map((_, index) => index + 1),
    );
  });

  it('keeps a pulled room off the walk even when a local preview plate exists', () => {
    const { result } = renderHook(() => useMemoryRoomWalk());
    const first = result.current.doors[0]!;
    const withPreview = { ...first, previewImageUrl: '/local/depth-plate.webp' };
    expect(isMemoryRoomDoorVisible(withPreview)).toBe(true);
    const rooms = rawProblemMemoryRooms(first.itemId, first.title, first.pluginId, first.courseId);
    resetMemoryRoomOverridesForTests(
      rooms.map((room) => ({
        itemId: first.itemId,
        roomId: room.id,
        hidden: true,
        isDefault: false,
        sortOrder: null,
        publishStatus: 'in_review' as const,
      })),
    );
    expect(isMemoryRoomDoorVisible(withPreview)).toBe(false);
    // A preview-only room has no published plate for an admin to pull.
    expect(
      isMemoryRoomDoorVisible({
        itemId: 'lc-preview-only',
        title: 'Preview only',
        pluginId: undefined,
        courseId: 'author-beast',
        previewImageUrl: '/local/lc-preview-only.webp',
      }),
    ).toBe(true);
  });
});
