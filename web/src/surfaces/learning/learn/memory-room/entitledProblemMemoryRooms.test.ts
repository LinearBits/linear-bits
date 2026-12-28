import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROBLEM_ROOM_SELECTION_POLICY } from '@linearbits/shared/assets/problem-room-selections';
import { catalogEntry } from '@linearbits/shared/assets/catalog';
import { TWO_POINTER_MEMORY_BY_ID } from '@/content/twoPointerMemoryFamily';
import { TWO_POINTER_SECOND_SOLUTION_ROOMS } from '@/content/twoPointerSecondSolutionRooms';
import { resetMemoryRoomOverridesForTests } from '@/lib/memory/memoryRoomOverrides';
import type { MemoryRoomPayload } from '@/lib/memory/roomSpec';
import {
  hasPublicProblemMemoryRoom,
  hasVisiblePublicProblemMemoryRoom,
  problemMemoryRoomsForPayload,
  problemMemoryRoomsFromPublicArt,
  rawProblemMemoryRoomsFromPublicArt,
  resolveEntitledProblemMemoryRoom,
  resetPublicProblemPlateIndexForTests,
} from './entitledProblemMemoryRooms';

const testRuntime = createTestRuntime();

afterEach(() => {
  resetMemoryRoomOverridesForTests();
  resetPublicProblemPlateIndexForTests(testRuntime);
  vi.unstubAllEnvs();
});

const promotedRooms = [
  ['prep-arrays-two-sum', 'Two Sum', 2, 'two-sum-shared-cabinet-refined-v1', 'brute-force-pairs'],
  [
    'frequency-counts-core',
    'Build a Frequency Table',
    5,
    'frequency-table-shared-cabinet-v1',
    'sorted-run-length-counts',
  ],
  [
    'prep-hash-maps-find-top-k-frequent-elements',
    'Top K Frequent Elements',
    5,
    'top-k-frequent-shared-cabinet-v1',
    'bounded-min-heap-by-frequency',
  ],
  [
    'subarray-sum-k-core',
    'Subarray Sum Equals K',
    5,
    'subarray-sum-k-shared-cabinet-v1',
    'prefix-pair-scan',
  ],
  [
    'prep-trees-path-sum-to-k',
    'Path Sum to K',
    5,
    'path-sum-k-shared-cabinet-v1',
    'all-downward-path-recursion',
  ],
  [
    'prep-prefix-sum-continuous-subarray-sum',
    'Continuous Subarray Sum',
    5,
    'continuous-subarray-sum-shared-cabinet-v1',
    'eligible-remainder-set',
  ],
  [
    'prep-trees-lowest-common-ancestor-of-a-binary-tree',
    'Lowest Common Ancestor of a Binary Tree',
    4,
    'binary-lca-two-reports-meet',
    'iterative-parent-map',
  ],
  [
    'prep-strings-find-first-unique-character',
    'First Unique Character in a String',
    4,
    'first-unique-earliest-singleton',
    'nested-byte-scan',
  ],
  [
    'imp-2-alien-dictionary',
    'Alien Dictionary',
    2,
    'alien-dictionary-zero-indegree-w-wheel-v3',
    'depth-first-character-order',
  ],
  [
    'course-schedule',
    'Course Schedule',
    2,
    'course-schedule-zero-indegree-course-zero-v2',
    'dfs-topological-sort',
  ],
  [
    'imp-0-07-shortest-distance-from-all-buildings',
    'Shortest Distance From All Buildings',
    2,
    'shortest-distance-all-buildings-three-house-total-seven-v3',
    'progressive-grid-marking',
  ],
  [
    'imp-15-find-all-possible-recipes-from-given-supplies',
    'Find All Possible Recipes From Given Supplies',
    2,
    'recipes-given-supplies-bread-becomes-supply-v3',
    'fixed-point-availability-scan',
  ],
] as const;

const graphWingItems = new Set([
  'imp-2-alien-dictionary',
  'course-schedule',
  'imp-0-07-shortest-distance-from-all-buildings',
  'imp-15-find-all-possible-recipes-from-given-supplies',
]);

describe('entitled problem Memory Room raster policy', () => {
  it('replaces the old LCA III rooms with the CDN-backed class in every mode', () => {
    const identity = {
      itemId: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
      label: 'Lowest Common Ancestor of a Binary Tree III',
    };
    vi.stubEnv('MODE', 'development');
    const rooms = rawProblemMemoryRoomsFromPublicArt(identity);
    expect(rooms.map((room) => room.approachId)).toEqual([undefined, 'ancestor-set']);
    expect(rooms[0]?.isDefault).toBe(true);
    expect(
      rooms.every((room) => room.imageUrl.includes('/catalog/memory-room-classes/two-pointers/')),
    ).toBe(true);

    vi.stubEnv('MODE', 'production');
    const published = rawProblemMemoryRoomsFromPublicArt(identity);
    expect(published.map((room) => room.id)).toEqual(rooms.map((room) => room.id));
  });

  it('resolves the published rooms for all 381 problem IDs', () => {
    expect(PROBLEM_ROOM_SELECTION_POLICY.selections).toHaveLength(381);
    for (const selection of PROBLEM_ROOM_SELECTION_POLICY.selections) {
      const rooms = rawProblemMemoryRoomsFromPublicArt({
        itemId: selection.itemId,
        label: selection.title,
        courseId: selection.courseId,
      });
      const promoted = promotedRooms.find(([itemId]) => itemId === selection.itemId);
      if (TWO_POINTER_MEMORY_BY_ID.has(selection.itemId)) {
        expect(
          rooms.every((room) => room.id.startsWith('scene-book-memory-two-pointer-class-')),
          selection.itemId,
        ).toBe(true);
        expect(rooms, selection.itemId).toHaveLength(
          1 +
            TWO_POINTER_SECOND_SOLUTION_ROOMS.filter((room) => room.id === selection.itemId).length,
        );
        expect(rooms[0]?.isDefault, selection.itemId).toBe(true);
        continue;
      }
      if (promoted) {
        expect(rooms, selection.itemId).toHaveLength(promoted[2]);
        expect(
          rooms.every((room) => room.id.startsWith('scene-book-memory-')),
          selection.itemId,
        ).toBe(true);
        continue;
      }
      // Older parent and extended readings precede visual cues and alternates.
      // The publication default is independent of the pager position.
      const published = selection.publishedRooms;
      const cue = published.find((room) => room.roomId === 'problem-visual-cue');
      const canonical = published.some((room) => room.roomId === 'problem')
        ? [selection.canonicalLogicalPath]
        : [];
      const siblings = published.filter(
        (room) => room.role === 'extension' && room.roomId !== 'problem-visual-cue',
      );
      const paths = (rows: typeof siblings) => rows.map((room) => room.logicalPath).sort();
      expect(
        rooms
          .filter((room) => !room.id.startsWith('scene-book-memory-'))
          .map((room) => room.imageLogicalPath),
        selection.itemId,
      ).toEqual([
        ...canonical,
        ...paths(siblings.filter((room) => !room.logicalPath.includes('/alternate/'))),
        ...(cue ? [cue.logicalPath] : []),
        ...paths(siblings.filter((room) => room.logicalPath.includes('/alternate/'))),
      ]);
      expect(rooms.find((room) => room.isDefault)?.id ?? null, selection.itemId).toBe(
        selection.selectedRoomId,
      );
    }
  });

  it('uses only the new room sets in production and opens their primary scenes first', () => {
    vi.stubEnv('DEV', false);
    for (const [itemId, label, count, mainName, alternateApproach] of promotedRooms) {
      const identity = { itemId, label };
      const rooms = problemMemoryRoomsFromPublicArt(identity);
      expect(rooms, itemId).toHaveLength(count);
      expect(
        rooms.every((room) => room.id.startsWith('scene-book-memory-')),
        itemId,
      ).toBe(true);
      expect(rooms[0]?.id, itemId).toBe(`scene-book-memory-${mainName}`);
      expect(rooms[0]?.isDefault, itemId).toBe(true);
      expect(rooms[0]?.variant, itemId).toBeNull();
      expect(
        rooms.filter((room) => room.isDefault),
        itemId,
      ).toHaveLength(1);
      expect(rooms.find((room) => room.approachId)?.approachId, itemId).toBe(alternateApproach);
      expect(
        rooms.every((room) => room.authoredScene && room.imageUrl.endsWith('.webp')),
        itemId,
      ).toBe(true);
      if (graphWingItems.has(itemId)) {
        expect(
          rooms.every(
            (room) =>
              room.imageUrl.includes('/catalog/scene-book/') &&
              room.imageLogicalPath.startsWith('scene-book/') &&
              room.imageAssetKey === catalogEntry(room.imageLogicalPath)?.key,
          ),
          itemId,
        ).toBe(true);
      }
      expect(
        rooms
          .filter((room) => room.illustrationOverlay)
          .every(
            (room) =>
              room.illustrationOverlay?.apparatusLabel && room.illustrationOverlay.cornerLabel,
          ),
        itemId,
      ).toBe(true);
      expect(resolveEntitledProblemMemoryRoom(rooms, 'problem-extended')?.id, itemId).toBe(
        rooms[0]?.id,
      );
      if (/-v[23]$/.test(mainName)) {
        for (const previousVersion of mainName.endsWith('-v3') ? ['v1', 'v2'] : ['v1']) {
          const previousRoomId = `scene-book-memory-${mainName.replace(/-v[23]$/, `-${previousVersion}`)}`;
          expect(resolveEntitledProblemMemoryRoom(rooms, previousRoomId)?.id, itemId).toBe(
            rooms[0]?.id,
          );
        }
      }
      expect(hasPublicProblemMemoryRoom(identity), itemId).toBe(true);
      expect(hasVisiblePublicProblemMemoryRoom(identity), itemId).toBe(true);
    }
  });

  it('opens the platform default unless a Pro learner has a valid personal room choice', () => {
    const selection = PROBLEM_ROOM_SELECTION_POLICY.selections.find(
      (entry) => entry.publishedRooms.length > 1,
    )!;
    const identity = {
      itemId: selection.itemId,
      label: selection.title,
      courseId: selection.courseId,
    };
    const raw = rawProblemMemoryRoomsFromPublicArt(identity);
    const personalRoom = raw.find((room) => room.isDefault)!;
    const platformRoom = raw.find((room) => room.id !== personalRoom.id)!;
    resetMemoryRoomOverridesForTests([
      {
        itemId: selection.itemId,
        roomId: platformRoom.id,
        hidden: false,
        isDefault: true,
        sortOrder: null,
        publishStatus: 'published',
      },
    ]);

    const rooms = problemMemoryRoomsFromPublicArt(identity);
    expect(rooms.find((room) => room.isDefault)?.id).toBe(platformRoom.id);
    expect(resolveEntitledProblemMemoryRoom(rooms, undefined)?.id).toBe(platformRoom.id);
    expect(resolveEntitledProblemMemoryRoom(rooms, personalRoom.id)?.id).toBe(personalRoom.id);
    expect(resolveEntitledProblemMemoryRoom(rooms, 'unpublished-room')?.id).toBe(platformRoom.id);
  });

  it('does not guess a sibling room for intentionally roomless Coin Change II', () => {
    const identity = {
      itemId: 'imp-60-coin-change-ii',
      label: 'Coin Change II',
      courseId: 'dynamic-programming',
    };
    expect(rawProblemMemoryRoomsFromPublicArt(identity)).toEqual([]);
    expect(hasPublicProblemMemoryRoom(identity)).toBe(false);
  });

  it('never lends Department Top Three Salaries to the unpainted SQL problems', () => {
    for (const [itemId, label] of [
      ['prep-database-employee-department-roster', 'Employee Department Roster'],
      ['prep-database-second-highest-distinct-salary', 'Second Highest Distinct Salary'],
      ['prep-database-customer-order-counts', 'Customer Order Counts'],
    ] as const) {
      const identity = { itemId, label, pluginId: itemId, courseId: 'database' };
      expect(rawProblemMemoryRoomsFromPublicArt(identity), itemId).toEqual([]);
      expect(hasPublicProblemMemoryRoom(identity), itemId).toBe(false);
    }
  });

  it('never fuzzy-matches reading lessons without authored room specs to unrelated problem plates', () => {
    for (const identity of [
      {
        itemId: 'trees-recursion-subtree',
        label: 'Recursion on trees: a subtree is a smaller tree',
      },
      {
        itemId: 'trees-recursion-subtree',
        label: 'Recursion on trees: a subtree is a smaller tree',
        courseId: 'trees',
      },
      {
        itemId: 'dp-longest-increasing-subsequence',
        label: 'Longest increasing subsequence',
      },
      {
        itemId: 'dp-longest-increasing-subsequence',
        label: 'Longest increasing subsequence',
        courseId: 'dynamic-programming',
      },
      {
        itemId: 'design-constant-time-state',
        label: 'Designing an O(1) LRU cache',
        courseId: 'design',
      },
      {
        itemId: 'arrays-two-pointer-sorted',
        label: 'Two pointers on sorted data',
        courseId: 'arrays',
      },
    ]) {
      expect(rawProblemMemoryRoomsFromPublicArt(identity), identity.itemId).toEqual([]);
      expect(hasPublicProblemMemoryRoom(identity), identity.itemId).toBe(false);
    }
  });

  it('requires a server-owned payload before learner rooms are constructed', () => {
    const selection = PROBLEM_ROOM_SELECTION_POLICY.selections.find(
      (candidate) => !TWO_POINTER_MEMORY_BY_ID.has(candidate.itemId),
    )!;
    const payload = {
      itemId: selection.itemId,
      summary: { turn: 'Server-owned turn.' },
    } as MemoryRoomPayload;
    const rooms = problemMemoryRoomsForPayload(payload, {
      itemId: selection.itemId,
      label: selection.title,
      courseId: selection.courseId,
    });
    expect(rooms).toHaveLength(selection.publishedRooms.length);
    expect(rooms.every((room) => room.blurb === 'Server-owned turn.')).toBe(true);
  });

  it('resolves reverse-linked-list public art rooms', () => {
    const rooms = problemMemoryRoomsFromPublicArt({
      itemId: 'reverse-linked-list',
      label: 'Reverse linked list',
      courseId: 'linked-lists',
    });
    expect(rooms).toHaveLength(
      PROBLEM_ROOM_SELECTION_POLICY.selections.find(
        (selection) => selection.itemId === 'reverse-linked-list',
      )!.publishedRooms.length,
    );
  });

  it('fails closed for an unknown item instead of guessing a public plate', () => {
    expect(
      rawProblemMemoryRoomsFromPublicArt({
        itemId: 'not-a-real-room',
        label: 'Not a real room',
        courseId: 'unknown',
      }),
    ).toEqual([]);
  });

  it('treats an unpublished gallery as having no visible public room', () => {
    const identity = {
      itemId: 'reverse-linked-list',
      label: 'Reverse linked list',
      courseId: 'linked-lists',
    };
    const rooms = rawProblemMemoryRoomsFromPublicArt(identity);
    expect(rooms.length).toBeGreaterThan(0);
    resetMemoryRoomOverridesForTests(
      rooms.map((room) => ({
        itemId: identity.itemId,
        roomId: room.id,
        hidden: true,
        isDefault: false,
        sortOrder: null,
        publishStatus: 'unpublished' as const,
      })),
    );
    expect(hasPublicProblemMemoryRoom(identity)).toBe(true);
    expect(hasVisiblePublicProblemMemoryRoom(identity)).toBe(false);
  });

  it('bounds repeated catalog identity revisions without losing plate resolution', () => {
    const identity = {
      itemId: 'reverse-linked-list',
      label: 'Reverse linked list',
      courseId: 'linked-lists',
    };
    expect(hasPublicProblemMemoryRoom(identity, testRuntime)).toBe(true);
    for (let revision = 0; revision < 1200; revision += 1) {
      expect(
        hasPublicProblemMemoryRoom(
          { ...identity, label: `${identity.label} ${revision}` },
          testRuntime,
        ),
      ).toBe(true);
    }
    expect(hasPublicProblemMemoryRoom(identity, testRuntime)).toBe(true);
    expect(resetPublicProblemPlateIndexForTests(testRuntime)).toBeLessThanOrEqual(1024);
  });
});
