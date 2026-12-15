/**
 * Catalog lint: the problem catalog's naming, placement, and difficulty
 * contract. Every allow-list below may only shrink — an entry that no longer
 * matches a real violation fails, so a fixed problem cannot stay excused.
 *
 * Review a failure with `npm run catalog:export-csv` (all title sources side by
 * side) and `npm run catalog:check-difficulty`.
 */
import { describe, expect, it } from 'vitest';
import {
  authoringCatalog as catalog,
  learnerCatalog,
} from '@/plugins/authoringCatalog.testSupport';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import { GENERATED_PROBLEM_MEMORY_INDEX } from '@/content/_generated/problemMemoryIndex';
import { rawProblemMemoryRoomsFromPublicArt } from '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms';
import {
  localAuthorBeastDepthRoomSummaries,
  localCourseDepthRoomSummaries,
  localDesignDepthRoomSummaries,
  localPracticeDepthRoomSummaries,
} from '@/surfaces/learning/learn/memory-room/localAuthorBeastDepthRooms';
import { categoryIdForItem, getItemsForCategory } from './browse';
import { SORTING_ALGORITHMS_TOPIC } from './foundationCourses';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { PROBLEM_REFERENCE } from './problemReference';
import { PREP_REFERENCE_REHOMES } from './prepReferenceRehoming';
import { publicProblemSlug } from './publicProblemSlugs';
import {
  algorithmMemoryDistrictMatchFor,
  algorithmMemoryFamilyFor,
} from '@/surfaces/learning/learn/memory-scenes/memoryHubRegistry';
import {
  RESERVED_TITLE_SEPARATORS,
  duplicateTitleKey,
  titleCaseViolations,
} from './problemTitleRules';

/** The published problems. A retired same-problem twin is an alias of its primary, not a problem. */
const problems = learnerCatalog.items.filter((item) => item.kind === 'problem');

/** Titles whose canonical public spelling keeps a lower-case word (function notation). */
const CASING_EXCEPTIONS = new Set(['Pow(x, n)']);

/**
 * Item-id groups that share a title key: different problems whose public
 * (public reference) names collide. The same problem published twice is not listed —
 * it merges into one id with an alias and a 301 (catalogTwins.ts, migration
 * 375), so the retired twin is no published problem.
 */
const DUPLICATE_TITLE_GROUPS: ReadonlyArray<{
  ids: readonly string[];
  status: 'distinct';
}> = [
  {
    // LC 314 and LC 987, different problems with near-identical names.
    ids: [
      'prep-trees-binary-tree-vertical-order-traversal',
      'prep-trees-vertical-order-traversal-of-a-binary-tree',
    ],
    status: 'distinct',
  },
];

/**
 * Problems whose public URL slug does not read as their title. A bad id is
 * fixed with a clean slug in `publicProblemSlugs.ts` (the id, which keys
 * learner records, stays), so this list is empty; it stays as the ratchet.
 */
const SLUG_EXCEPTIONS = new Set<string>([]);

/** Memory-room ids shown outside the catalog. Owner: hide them from Memory House (audit Phase 1). */
const UNPUBLISHED_ROOM_EXCEPTIONS = new Set([
  'lc-4-median-of-two-sorted-arrays',
  'lc-410-split-array-largest-sum',
  'lc-862-shortest-subarray-with-sum-at-least-k',
  'lc-327-count-of-range-sum',
]);

const MIN_PROBLEMS_PER_TOPIC = 5;

/** Wings allowed below five problems (see prepReferenceRehoming.ts). Shrink-only. */
const THIN_TOPIC_EXCEPTIONS = new Set<string>([]);

/**
 * Reference problems published under two ids whose titles differ, so the title
 * key above cannot pair them. Both stay live until the pair is verified as one
 * problem and merged through the item alias layer (catalogTwins.ts, a new
 * item_aliases migration). Shrink-only.
 */
const LEETCODE_DUPLICATE_EXCEPTIONS: ReadonlyArray<readonly string[]> = [
  // LC 138: "Copy List With Random Pointer" (interweave) and "Deep Copy Random Pointers" (map).
  [
    'prep-linked-lists-copy-list-with-random-pointer',
    'prep-linked-lists-deep-copy-random-pointers',
  ],
];

/** The wing a prep import id was filed under (`prep-design-…` → `design`). */
const PREP_SOURCE_WING =
  /^prep-(arrays|strings|hash-maps|linked-lists|stacks-queues|trees|tries|matrices|database|intervals|prefix-sum|sliding-window|sorting|math|streams-io|design)-/;

const SLUG_PREFIX =
  /^(?:prep-(?:arrays|strings|hash-maps|linked-lists|stacks-queues|trees|tries|matrices|database|intervals|prefix-sum|sliding-window|sorting|math|streams-io|design)-|imp-\d+(?:-\d+)?-)/;
const SLUG_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'in',
  'on',
  'to',
  'by',
  'for',
  'and',
  'with',
  'from',
  'is',
  'find',
  'get',
  'all',
  'core',
]);

function stem(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

function titleWords(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map(stem);
}

/** Why `id` is a poor slug for `title`, or null when it reads as the title. */
function slugProblem(id: string, title: string): string | null {
  if (id.endsWith('-')) return 'trailing hyphen';
  const segments = id.replace(SLUG_PREFIX, '').split('-').filter(Boolean);
  const words = titleWords(title);
  const last = segments.at(-1) ?? '';
  const cut = words.some((word) => word !== last && word.startsWith(last));
  if (cut && !words.includes(stem(last)) && (last.length <= 5 || id.length >= 50)) {
    return `truncated at "${last}"`;
  }
  const significant = segments.filter((word) => !SLUG_STOP_WORDS.has(word)).map(stem);
  if (significant.length === 0) return null;
  const shared = significant.filter((word) =>
    words.some(
      (titleWord) =>
        titleWord === word ||
        (Math.min(word.length, titleWord.length) >= 4 &&
          (titleWord.startsWith(word) || word.startsWith(titleWord))),
    ),
  ).length;
  return shared / significant.length < 0.5 ? `shares ${shared}/${significant.length} words` : null;
}

describe('catalog lint', () => {
  it('lists 373 problems', () => {
    expect(problems.length).toBeGreaterThanOrEqual(373);
  });

  it('titles every problem in Title Case', () => {
    const violations = problems
      .filter((item) => !CASING_EXCEPTIONS.has(item.title))
      .flatMap((item) => {
        const words = titleCaseViolations(item.title);
        return words.length ? [`${item.id}: "${item.title}" (${words.join(', ')})`] : [];
      });
    expect(violations).toEqual([]);
    for (const title of CASING_EXCEPTIONS) {
      expect(
        problems.some((item) => item.title === title),
        title,
      ).toBe(true);
    }
  });

  it('keeps page-title separators out of problem titles', () => {
    const offenders = problems.filter((item) =>
      RESERVED_TITLE_SEPARATORS.some((separator) => item.title.includes(separator)),
    );
    expect(offenders.map((item) => `${item.id}: ${item.title}`)).toEqual([]);
  });

  it('separates title clauses with a hyphen, as the public problem names do, never a dash', () => {
    const dashed = problems.filter((item) => /[–—]/.test(item.title));
    expect(dashed.map((item) => `${item.id}: ${item.title}`)).toEqual([]);
  });

  it('derives every problem title from its problem content title', () => {
    const drift = problems.flatMap((item) => {
      const meta = getPluginMeta(item.pluginId ?? item.id);
      return meta && meta.title !== item.title
        ? [`${item.id}: "${item.title}" vs "${meta.title}"`]
        : [];
    });
    expect(drift).toEqual([]);
  });

  it('has no duplicate titles outside the documented groups', () => {
    const byKey = new Map<string, string[]>();
    for (const item of problems) {
      const key = duplicateTitleKey(item.title);
      byKey.set(key, [...(byKey.get(key) ?? []), item.id]);
    }
    const collisions = [...byKey.values()]
      .filter((ids) => ids.length > 1)
      .map((ids) => [...ids].sort().join(' + '))
      .sort();
    const documented = DUPLICATE_TITLE_GROUPS.map((group) =>
      [...group.ids].sort().join(' + '),
    ).sort();
    expect(collisions).toEqual(documented);
  });

  it('gives every problem a slug that reads as its title', () => {
    const problemsBySlug = problems.flatMap((item) => {
      const reason = slugProblem(publicProblemSlug(item.id), item.title);
      return reason ? [`${item.id}: ${reason} — "${item.title}"`] : [];
    });
    const unexpected = problemsBySlug.filter((line) => !SLUG_EXCEPTIONS.has(line.split(':')[0]!));
    expect(unexpected).toEqual([]);
    const flagged = new Set(problemsBySlug.map((line) => line.split(':')[0]));
    expect([...SLUG_EXCEPTIONS].filter((id) => !flagged.has(id))).toEqual([]);
  });

  it('places at least five problems in every wing and browse topic', () => {
    const byCourse = new Map<string, number>();
    const byCategory = new Map<string, number>();
    for (const item of problems) {
      byCourse.set(item.courseId, (byCourse.get(item.courseId) ?? 0) + 1);
      const category = categoryIdForItem(item.id, learnerCatalog);
      if (category) byCategory.set(category, (byCategory.get(category) ?? 0) + 1);
    }
    const thin = new Set(
      [...byCourse, ...byCategory]
        .filter(([, count]) => count < MIN_PROBLEMS_PER_TOPIC)
        .map(([id]) => id),
    );
    expect([...thin].filter((id) => !THIN_TOPIC_EXCEPTIONS.has(id))).toEqual([]);
    expect([...THIN_TOPIC_EXCEPTIONS].filter((id) => !thin.has(id))).toEqual([]);
    expect(byCourse.size).toBe(22);
  });

  it('rehomes reference problems into the wing their technique names', () => {
    for (const [id, wing] of Object.entries(PREP_REFERENCE_REHOMES)) {
      const item = catalog.getItem(id);
      expect(item?.courseId, id).toBe(wing);
      expect(item?.topicId, id).toBe(`prep-${wing}-all`);
    }
  });

  it('keeps each rehomed problem’s room art and gives it a memory card in its new wing', () => {
    for (const [id, wing] of Object.entries(PREP_REFERENCE_REHOMES)) {
      const item = catalog.getItem(id)!;
      const sourceWing = PREP_SOURCE_WING.exec(id)?.[1];
      expect(sourceWing, id).toBeTruthy();
      const roomsIn = (courseId: string | undefined) =>
        rawProblemMemoryRoomsFromPublicArt({
          itemId: item.id,
          label: item.title,
          pluginId: item.pluginId,
          courseId,
        }).map((room) => room.imageAssetKey ?? room.id);
      expect(roomsIn(wing), id).toEqual(roomsIn(sourceWing));

      // Array and DP cards are keyed by problem, not wing; hub and family cards follow the wing.
      const memory = GENERATED_PROBLEM_MEMORY_INDEX[id];
      expect(memory, id).toBeDefined();
      if (memory?.source === 'data-structure') expect(memory.hubId, id).toBe(`memory-hub-${wing}`);
      if (memory?.source === 'algorithm') expect(memory.familyId, id).toBe(wing);
    }
  });

  it('keeps the sorting algorithms moved out of Arrays on their art and in the Sorting hub', () => {
    const sortingFamily = algorithmMemoryFamilyFor('sorting')!;
    const sortingHub = new Set(getItemsForCategory('sorting', catalog).map((item) => item.id));
    const moved = SORTING_ALGORITHMS_TOPIC.items.filter((item) => item.kind === 'problem');
    expect(moved.map((item) => item.id)).toEqual([
      'bubble-sort',
      'selection-sort',
      'insertion-sort',
      'merge-sort',
      'quick-sort',
      'heap-sort',
    ]);
    for (const { id } of moved) {
      const item = catalog.getItem(id)!;
      expect(item.courseId, id).toBe('sorting');
      expect(item.topicId, id).toBe('sorting');
      const roomsIn = (courseId: string) =>
        rawProblemMemoryRoomsFromPublicArt({
          itemId: item.id,
          label: item.title,
          pluginId: item.pluginId,
          courseId,
        }).map((room) => room.imageAssetKey ?? room.id);
      expect(roomsIn('sorting'), id).toEqual(roomsIn('arrays'));
      expect(roomsIn('sorting').length, id).toBeGreaterThan(0);
      // The Arrays memory card is keyed by problem and stays; the Sorting hub
      // files the same problem in a named district, not the fallback.
      expect(GENERATED_PROBLEM_MEMORY_INDEX[id], id).toEqual({ source: 'array', sourceId: id });
      expect(sortingHub.has(id), id).toBe(true);
      expect(algorithmMemoryDistrictMatchFor(item, sortingFamily).matched, id).toBe(true);
    }
  });

  it('matches the reference difficulty of every mapped problem', () => {
    const mismatches = problems.flatMap((item) => {
      const reference = PROBLEM_REFERENCE[item.pluginId ?? item.id] ?? PROBLEM_REFERENCE[item.id];
      return reference && reference.difficulty !== item.difficulty
        ? [`${item.id}: ${item.difficulty} vs LC ${reference.number} ${reference.difficulty}`]
        : [];
    });
    expect(mismatches).toEqual([]);
    const known = new Set(problems.map((item) => item.pluginId ?? item.id));
    expect(Object.keys(PROBLEM_REFERENCE).filter((id) => !known.has(id))).toEqual([]);
  });

  it('maps each reference problem to one catalog problem or a documented duplicate', () => {
    const referenceFor = (id: string) =>
      PROBLEM_REFERENCE[catalog.getItem(id)?.pluginId ?? id] ?? PROBLEM_REFERENCE[id];
    const byNumber = new Map<number, string[]>();
    for (const item of problems) {
      const reference = referenceFor(item.id);
      if (reference) {
        byNumber.set(reference.number, [...(byNumber.get(reference.number) ?? []), item.id]);
      }
    }
    const documented = [
      ...DUPLICATE_TITLE_GROUPS.map((group) => group.ids),
      ...LEETCODE_DUPLICATE_EXCEPTIONS,
    ];
    const undocumented = [...byNumber]
      .filter(([, ids]) => ids.length > 1)
      .filter(([, ids]) => !documented.some((group) => ids.every((id) => group.includes(id))))
      .map(([number, ids]) => `LC ${number}: ${ids.join(' + ')}`);
    expect(undocumented).toEqual([]);
    const stale = LEETCODE_DUPLICATE_EXCEPTIONS.filter(
      (group) => new Set(group.map((id) => referenceFor(id)?.number)).size !== 1,
    );
    expect(stale).toEqual([]);
  });

  it('shows only catalog problems in Memory House', () => {
    const published = new Set(problems.map((item) => item.id));
    const rooms = [
      ...localAuthorBeastDepthRoomSummaries(),
      ...localCourseDepthRoomSummaries(),
      ...localDesignDepthRoomSummaries(),
      ...localPracticeDepthRoomSummaries(),
    ].map((room) => room.itemId);
    const outside = [...new Set(rooms)].filter(
      (id) => !published.has(id) && !published.has(canonicalItemId(id)),
    );
    expect(outside.filter((id) => !UNPUBLISHED_ROOM_EXCEPTIONS.has(id))).toEqual([]);
    expect([...UNPUBLISHED_ROOM_EXCEPTIONS].filter((id) => !outside.includes(id))).toEqual([]);
  });
});
