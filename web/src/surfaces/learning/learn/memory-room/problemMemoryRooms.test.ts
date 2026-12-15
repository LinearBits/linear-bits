import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogAssetUrl } from '@linearbits/shared/assets';
import { problemRoomSelection } from '@linearbits/shared/assets/problem-room-selections';
import { GENERATED_PROBLEM_MEMORY_ROOMS } from '@/content/_generated/problemMemoryRoomIndex';
import { DESIGN_PROBLEMS } from '@/content/designProblems';
import { resetMemoryRoomOverridesForTests } from '@/lib/memory/memoryRoomOverrides';
import { sceneBookMemoryRoomsFor } from '@/content/memoryRooms/sceneBookMemoryRoomVariants';

/**
 * Two lessons are pinned to the hall shape so the paging/fallback cases below
 * keep a subject: which lessons still lack a painting of their own changes
 * every time lesson art is published, and that inventory is asserted directly
 * by `a lesson shows its own painting once one is published`.
 */
vi.mock('@/content/_generated/problemMemoryRoomIndex', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/content/_generated/problemMemoryRoomIndex')>();
  return {
    ...actual,
    GENERATED_PROBLEM_MEMORY_ROOMS: {
      ...actual.GENERATED_PROBLEM_MEMORY_ROOMS,
      'pattern-dp': { scenes: ['dynamic-programming', 'matrix', 'algorithms'] },
      'pattern-two-pointers': { scenes: ['two-pointers', 'array', 'algorithms'] },
    },
  };
});
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { staticCatalog } from '@/content/staticCatalog';
import {
  hasProblemMemoryRooms,
  problemMemoryRooms,
  resolveProblemMemoryRoom,
} from './problemMemoryRooms';

const ROOM_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;

const problems = authoringCatalog.courses.flatMap((course) =>
  course.topics.flatMap((topic) => topic.items.filter((item) => item.kind === 'problem')),
);

describe('problemMemoryRooms', () => {
  it('opens the approved Design painting unless a published Scene Book room takes precedence', () => {
    for (const problem of DESIGN_PROBLEMS) {
      const artId = problem.id === 'prep-design-lru-cache' ? 'lru-cache-core' : problem.id;
      const selection = problemRoomSelection(artId);
      const rooms = problemMemoryRooms(problem.id, problem.title, problem.id, 'design');
      expect(selection, problem.id).toBeDefined();
      expect(selection?.selectedRoomId, problem.id).toBe('problem-visual-cue');
      const defaultRoom = resolveProblemMemoryRoom(rooms, undefined);
      const sceneBook = sceneBookMemoryRoomsFor([problem.id], problem.title, 'published');
      if (sceneBook.length) {
        expect(defaultRoom?.id, problem.id).toBe(sceneBook[0]?.id);
        continue;
      }
      expect(defaultRoom?.id, problem.id).toBe(selection?.selectedRoomId);
      const approvedRoom = rooms.find((room) => room.id === selection?.selectedRoomId);
      expect(approvedRoom?.imageLogicalPath, problem.id).toBe(selection?.selectedLogicalPath);
      expect(approvedRoom?.imageUrl, problem.id).toBe(
        catalogAssetUrl(selection!.selectedLogicalPath),
      );
    }
  });

  it('opens a problem in the room selected by the publication policy', () => {
    const rooms = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');
    const own = resolveProblemMemoryRoom(rooms, undefined)!;
    const selection = problemRoomSelection('n-queens')!;
    expect(own.id).toBe(selection.selectedRoomId);
    expect(own.kind).toBe('problem');
    expect(own.name).toBe('N-Queens');
    expect(own.imageLogicalPath).toBe(selection.selectedLogicalPath);
    expect(own.imageUrl).toBe(catalogAssetUrl(selection.selectedLogicalPath));
    expect(rooms.map((room) => room.id)).toEqual(
      selection.publishedRooms.map((room) => room.roomId),
    );
  });

  it('shows only the problem’s own rooms — never a shared hall — once it has art', () => {
    for (const itemId of [
      'two-sum-sorted',
      'n-queens',
      'prep-stacks-queues-implement-stack-with-min',
      'prep-trees-binary-search-tree-iterator',
      'prep-design-tiny-url',
      'lru-cache-core',
    ]) {
      const rooms = problemMemoryRooms(itemId, itemId);
      expect(
        rooms.every((room) => room.kind === 'problem'),
        itemId,
      ).toBe(true);
      expect(
        rooms.every((room) => room.sceneId === 'problem'),
        itemId,
      ).toBe(true);
    }
  });

  it('does not attach paid authored prose before a server payload exists', () => {
    const rooms = problemMemoryRooms('n-queens', 'N-Queens');
    expect(rooms.length).toBeGreaterThan(0);
    expect(rooms.every((room) => room.blurb === 'Memory room for N-Queens.')).toBe(true);
  });

  it('shows no room at all for an item with no painting of its own', () => {
    // Every catalog problem is painted now, so the rule is pinned on unknown
    // ids: a shared hall that belongs to no problem in particular is worse
    // than showing nothing.
    for (const itemId of ['a-problem-that-does-not-exist', '__proto__']) {
      expect(problemMemoryRooms(itemId, itemId), itemId).toEqual([]);
      expect(hasProblemMemoryRooms(itemId), itemId).toBe(false);
    }
  });

  it('does not reconstruct shared authored hall navigation from public assets', () => {
    const rooms = problemMemoryRooms('pattern-dp', 'Dynamic programming');
    expect(rooms.every((room) => room.kind === 'problem')).toBe(true);
    expect(rooms.some((room) => room.sceneId === 'matrix')).toBe(false);
  });

  it('never derives technique or structure doors for pattern lessons in the public bundle', () => {
    const lessons = staticCatalog.courses
      .filter((course) => course.id === 'algorithm-patterns')
      .flatMap((course) =>
        course.topics.flatMap((topic) => topic.items.filter((item) => item.kind === 'reading')),
      );
    expect(lessons).toEqual([]);

    for (const lesson of lessons) {
      const rooms = problemMemoryRooms(lesson.id, lesson.title ?? lesson.id);
      expect(
        rooms.every((room) => room.kind === 'problem'),
        lesson.id,
      ).toBe(true);
    }
  });

  it('a lesson shows its own painting once one is published, never a hall too', () => {
    const painted = Object.entries(GENERATED_PROBLEM_MEMORY_ROOMS).filter(
      ([id, entry]) => id.startsWith('pattern-') && entry.hero?.startsWith('patterns/'),
    );
    // The Algorithm Patterns lessons that have been painted so far.
    expect(painted.length).toBeGreaterThan(0);
    for (const [id, entry] of painted) {
      expect(entry.hero, id).toBe(`patterns/${id}`);
      const rooms = problemMemoryRooms(id, id);
      expect(rooms.length, id).toBe(1);
      expect(rooms[0]?.kind, id).toBe('problem');
      expect(rooms[0]?.imageUrl, id).toBe(
        catalogAssetUrl(`memory-scenes/problems/${entry.hero}.webp`),
      );
    }
  });

  it('resolves the learner’s pick and falls back when it no longer exists', () => {
    const rooms = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');
    expect(resolveProblemMemoryRoom(rooms, 'problem')?.id).toBe('problem');
    expect(resolveProblemMemoryRoom(rooms, undefined)?.id).toBe('problem-extended');
    expect(resolveProblemMemoryRoom(rooms, 'a-room-that-was-unpublished')?.id).toBe(
      'problem-extended',
    );
    expect(resolveProblemMemoryRoom([], 'two-pointers')).toBeUndefined();
  });

  it('keeps existing published rooms while the new SQL practice awaits authored art', () => {
    let withOwn = 0;
    for (const item of problems) {
      const rooms = problemMemoryRooms(
        item.id,
        item.title ?? item.id,
        item.pluginId,
        item.courseId,
      );
      const selection = problemRoomSelection(item.id);
      if (item.id.startsWith('prep-database-')) {
        expect(selection, item.id).toBeNull();
        expect(rooms, item.id).toEqual([]);
        continue;
      }
      const publishedSceneBookRooms = sceneBookMemoryRoomsFor(
        [item.id, item.pluginId],
        item.title ?? item.id,
        'published',
      );
      if (publishedSceneBookRooms.length) {
        expect(
          rooms.map((room) => room.id),
          item.id,
        ).toEqual(publishedSceneBookRooms.map((room) => room.id));
        expect(rooms[0]?.isDefault, item.id).toBe(true);
        withOwn += 1;
        continue;
      }
      expect(selection, item.id).toBeTruthy();
      const catalogRooms = rooms.filter((room) => !room.id.startsWith('scene-book-memory-'));
      expect(catalogRooms, item.id).toHaveLength(selection?.publishedRooms.length ?? 0);
      // A roomless problem (Coin Change II) selects nothing and opens nothing.
      expect(resolveProblemMemoryRoom(rooms, undefined)?.id ?? null, item.id).toBe(
        rooms.find((room) => room.isDefault)?.id ?? rooms[0]?.id ?? null,
      );
      if (selection?.selectedRoomId) {
        expect(
          catalogRooms.some((room) => room.id === selection.selectedRoomId),
          item.id,
        ).toBe(true);
      }
      expect(catalogRooms.map((room) => room.id).sort(), item.id).toEqual(
        selection?.publishedRooms.map((room) => room.roomId).sort(),
      );
      // Whatever a problem shows is its own; nothing shared ever leaks in.
      expect(
        rooms.every((room) => room.kind === 'problem'),
        item.id,
      ).toBe(true);
      withOwn += 1;
    }
    expect(withOwn).toBe(381);
  });

  it('ships catalog or Scene Book art with slug-safe ids', () => {
    for (const item of problems) {
      for (const room of problemMemoryRooms(
        item.id,
        item.title ?? item.id,
        item.pluginId,
        item.courseId,
      )) {
        expect(room.imageUrl, `${item.id} ${room.id}`).toMatch(
          room.imageLogicalPath?.startsWith('assets/')
            ? /^\/assets\/.*\.webp$/
            : /\/catalog\/.*\.webp$/,
        );
        expect(ROOM_ID.test(room.id), `${item.id} ${room.id}`).toBe(true);
        expect(room.name.length, `${item.id} ${room.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('resolves through the plugin id and rejects unknown keys', () => {
    expect(hasProblemMemoryRooms('two-sum-sorted')).toBe(true);
    expect(hasProblemMemoryRooms('not-a-problem')).toBe(false);
    expect(hasProblemMemoryRooms('__proto__')).toBe(false);
    expect(problemMemoryRooms('__proto__', 'Unsafe')).toEqual([]);

    const withPlugin = problems.find((item) => item.pluginId && item.pluginId !== item.id)!;
    expect(
      hasProblemMemoryRooms(
        'unknown-item-id',
        withPlugin.pluginId,
        withPlugin.title ?? withPlugin.id,
        withPlugin.courseId,
      ),
    ).toBe(true);
  });

  it('indexes exactly the problems that have art, keyed by item and plugin id', () => {
    const indexed = problems.filter((item) =>
      Object.prototype.hasOwnProperty.call(GENERATED_PROBLEM_MEMORY_ROOMS, item.id),
    );
    expect(indexed).toHaveLength(380);
    const roomless = problems.filter((item) => !indexed.includes(item)).map((item) => item.id);
    expect(roomless).toHaveLength(11);
    expect(roomless.filter((id) => id.startsWith('prep-database-'))).toHaveLength(10);
    expect(roomless).toContain('imp-60-coin-change-ii');
    for (const item of indexed) {
      const entry = GENERATED_PROBLEM_MEMORY_ROOMS[item.id]!;
      expect(entry.hero, item.id).toBeTruthy();
      if (item.pluginId && item.pluginId !== item.id) {
        expect(GENERATED_PROBLEM_MEMORY_ROOMS[item.pluginId], item.pluginId).toEqual(entry);
      }
    }
  });

  describe('admin overrides', () => {
    afterEach(() => {
      resetMemoryRoomOverridesForTests();
    });

    it('excludes a room hidden by an admin override', () => {
      const before = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');
      expect(before.some((room) => room.id === 'problem')).toBe(true);

      resetMemoryRoomOverridesForTests([
        {
          itemId: 'n-queens',
          roomId: 'problem',
          hidden: true,
          isDefault: false,
          sortOrder: null,
        },
      ]);

      const after = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');
      expect(after.some((room) => room.id === 'problem')).toBe(false);
      expect(after.length).toBe(before.length - 1);
    });

    it('reorders two rooms by an explicit sortOrder override', () => {
      const before = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');
      expect(before[0]?.id).toBe('problem');

      resetMemoryRoomOverridesForTests([
        {
          itemId: 'n-queens',
          roomId: 'problem-extended',
          hidden: false,
          isDefault: false,
          sortOrder: 0,
        },
        {
          itemId: 'n-queens',
          roomId: 'problem',
          hidden: false,
          isDefault: false,
          sortOrder: 1,
        },
      ]);

      const rooms = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');
      expect(rooms[0]?.id).toBe('problem-extended');
      expect(rooms[1]?.id).toBe('problem');
    });

    it('keeps pager order when a non-first room becomes the admin-set default', () => {
      const before = problemMemoryRooms(
        'number-of-islands',
        'Number of Islands',
        undefined,
        'graphs',
      );
      expect(before.at(-1)?.id).toBe('problem-alternate-v2');

      resetMemoryRoomOverridesForTests([
        {
          itemId: 'number-of-islands',
          roomId: 'problem-alternate-v2',
          hidden: false,
          isDefault: true,
          sortOrder: null,
        },
      ]);

      const rooms = problemMemoryRooms(
        'number-of-islands',
        'Number of Islands',
        undefined,
        'graphs',
      );
      expect(rooms.map((room) => room.id)).toEqual(before.map((room) => room.id));
      expect(rooms.find((room) => room.isDefault)?.id).toBe('problem-alternate-v2');
      expect(resolveProblemMemoryRoom(rooms, undefined)?.id).toBe('problem-alternate-v2');
      expect(resolveProblemMemoryRoom(rooms, 'missing-room')?.id).toBe('problem-alternate-v2');
      expect(resolveProblemMemoryRoom(rooms, 'problem')?.id).toBe('problem');
    });

    it('opens the site default while preserving an explicit learner choice', () => {
      resetMemoryRoomOverridesForTests([
        {
          itemId: 'n-queens',
          roomId: 'problem',
          hidden: false,
          isDefault: true,
          sortOrder: null,
        },
      ]);

      const rooms = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');
      expect(resolveProblemMemoryRoom(rooms, undefined)?.id).toBe('problem');
      expect(resolveProblemMemoryRoom(rooms, 'problem-extended')?.id).toBe('problem-extended');
    });

    it('leaves order untouched when two rooms both claim the default', () => {
      const before = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');

      resetMemoryRoomOverridesForTests([
        {
          itemId: 'n-queens',
          roomId: 'problem',
          hidden: false,
          isDefault: true,
          sortOrder: null,
        },
        {
          itemId: 'n-queens',
          roomId: 'problem-extended',
          hidden: false,
          isDefault: true,
          sortOrder: null,
        },
      ]);

      const rooms = problemMemoryRooms('n-queens', 'N-Queens', undefined, 'backtracking');
      expect(rooms.map((room) => room.id)).toEqual(before.map((room) => room.id));
    });
  });
});
