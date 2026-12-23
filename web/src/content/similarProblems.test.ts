import { beforeAll, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { PLUGIN_META } from '@/plugins/_generated/pluginMeta';
import { GENERATED_SIMILAR_PROBLEMS } from './_generated/similarProblems';
import { GENERATED_SIMILAR_KIN_IDS } from './_generated/similarKin';
import { patternsForTags } from './patterns';
import { SIMILAR_PROBLEMS_COVERAGE_ALLOWLIST } from './allowlists/similarProblemsCoverage';
import { setLiveCatalog } from './catalogStore';
import { staticCatalog } from './staticCatalog';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import type { Item } from './types';
import { similarDialogNeighbours } from '@/surfaces/learning/learn/similar/useSimilarDialogNeighbours';
import {
  ensureSimilarProblemsIndex,
  hasGeneratedSimilarKin,
  SIMILAR_RELATIONS,
  similarProblemsFor,
  similarRelationLabel,
} from './similarProblems';

const similarRuntime = createTestRuntime();

beforeAll(async () => {
  setLiveCatalog(staticCatalog, 'static', similarRuntime);
  await ensureSimilarProblemsIndex(similarRuntime);
});

describe('similarProblems index', () => {
  // This measures the READ path — the post-fallback list over staticCatalog's
  // handful of problems, where `similarProblemsFor` substitutes the curriculum
  // pager for a problem with no generated entry. It is not a coverage gate; the
  // generated index is measured against the allowlist below.
  it('covers every public catalog problem with at least one resolved neighbour', () => {
    const problems = staticCatalog.items.filter((item) => item.pluginId);
    const covered = problems.filter(
      (item) => similarProblemsFor(item, 4, similarRuntime).length > 0,
    );
    expect(covered).toHaveLength(problems.length);
  });

  it('lists exactly the problems with a non-curriculum neighbour as having kin', () => {
    const expected = Object.entries(GENERATED_SIMILAR_PROBLEMS)
      .filter(([, list]) => list.some((neighbour) => neighbour.relation !== 'curriculum'))
      .map(([id]) => id)
      .sort();
    expect([...GENERATED_SIMILAR_KIN_IDS]).toEqual(expected);
    expect(hasGeneratedSimilarKin({ id: 'prep-design-lru-cache' })).toBe(false);
  });

  // The generator raises the same drift, but only when it is rerun; this keeps
  // the hole measured on every test run, and fails on a stale exemption too so
  // the allowlist shrinks as tags land instead of quietly outliving them.
  it('generates a neighbour list for every plugin except the allowlisted problems', () => {
    const coveredIds = new Set(Object.keys(GENERATED_SIMILAR_PROBLEMS));
    const uncovered = PLUGIN_META.map((meta) => meta.id)
      .filter((id) => !coveredIds.has(id))
      .sort();
    expect(uncovered).toEqual(Object.keys(SIMILAR_PROBLEMS_COVERAGE_ALLOWLIST).sort());
  });

  // Length alone only proves someone typed; these hold the shape the allowlist
  // header promises. Each reason must classify itself as one of the two audited
  // kinds and carry its own measured evidence, no two entries may share a
  // reason (the copy-paste failure), and `candidateTags: []` must mean the
  // structural kind — an empty list on a tagging gap would read as "no tag can
  // help" when the truth is that nobody measured one.
  it('gives every coverage exemption a specific, classified reason', () => {
    const seenReasons = new Map<string, string>();
    for (const [id, exemption] of Object.entries(SIMILAR_PROBLEMS_COVERAGE_ALLOWLIST)) {
      expect(`${id}: ${exemption.reason}`.length).toBeGreaterThan(id.length + 80);
      const structural = exemption.reason.startsWith('Structural, not a tagging gap: ');
      expect(
        structural || exemption.reason.startsWith('Missing a technique tag: '),
        `${id}: reason must open with "Missing a technique tag: " or "Structural, not a tagging gap: "`,
      ).toBe(true);
      // Evidence, not assertion: either the problem's literal tag vector or a
      // measured number (a candidate score, a topic size, a corpus count).
      expect(
        /\d/.test(exemption.reason) || exemption.reason.includes('tagged only ["'),
        `${id}: reason cites neither a measured number nor the problem's tag vector`,
      ).toBe(true);
      expect(seenReasons.get(exemption.reason), `${id} repeats the reason of`).toBeUndefined();
      seenReasons.set(exemption.reason, id);
      expect(exemption.candidateTags.length === 0, `${id}: empty candidateTags`).toBe(structural);
      expect(exemption.candidateTags).toEqual([...new Set(exemption.candidateTags)]);
    }
  });

  // `candidateTags` is a menu a content author is invited to copy from, and an
  // added tag renders as a pattern card, a cheat sheet and a hint. A typo
  // resolves to no card at all, so it would silently promise a lift it cannot
  // deliver; `patternsForTags` is the same resolver the generator scores with,
  // so it accepts a card id or any alias in `PATTERN_TAG_ALIASES` and nothing else.
  it('offers only candidate tags the pattern registry resolves', () => {
    for (const [id, exemption] of Object.entries(SIMILAR_PROBLEMS_COVERAGE_ALLOWLIST)) {
      for (const tag of exemption.candidateTags) {
        expect(
          patternsForTags([tag]).map((card) => card.id),
          `${id}: ${tag}`,
        ).not.toHaveLength(0);
      }
    }
  });

  it('never lists a problem as its own neighbour and never repeats one', () => {
    for (const [id, list] of Object.entries(GENERATED_SIMILAR_PROBLEMS)) {
      const ids = list.map((entry) => entry.id);
      expect(ids).not.toContain(id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('emits only known relations and descending scores', () => {
    for (const list of Object.values(GENERATED_SIMILAR_PROBLEMS)) {
      for (const entry of list) expect(SIMILAR_RELATIONS).toContain(entry.relation);
      const scores = list.map((entry) => entry.score);
      expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    }
  });

  it('excludes reviewed category and raw-shape collisions', () => {
    const forbiddenPairs = [
      ['prep-arrays-task-scheduler', 'heap-sort'],
      ['prep-arrays-task-scheduler', 'prep-math-is-strobogrammatic-number'],
      ['prep-arrays-task-scheduler', 'prep-math-random-number-not-in-array'],
      ['prep-design-random-pick-index', 'prep-design-rle-iterator'],
      ['prep-design-range-module', 'prep-design-dot-product-of-two-sparse-vectors'],
      ['prep-design-range-module', 'prep-design-sequentially-ordinal-rank-tracker'],
      ['prep-design-sequentially-ordinal-rank-tracker', 'prep-design-random-pick-with-weight'],
      ['prep-design-my-calendar-i', 'prep-design-dot-product-of-two-sparse-vectors'],
      ['prep-design-random-pick-index', 'prep-design-guess-the-word'],
      [
        'prep-design-random-pick-index',
        'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
      ],
      ['prep-design-random-pick-index', 'prep-design-dot-product-of-two-sparse-vectors'],
      ['prep-design-random-pick-index', 'prep-design-load-balancer'],
      ['prep-design-my-calendar-i', 'prep-design-guess-the-word'],
      ['prep-design-dot-product-of-two-sparse-vectors', 'prep-design-load-balancer'],
      ['prep-design-range-module', 'prep-design-design-in-memory-file-system'],
      ['heap-operations', 'prep-trees-find-distance-of-two-nodes'],
      ['heap-operations', 'prep-trees-is-complete'],
      ['heap-operations', 'prep-trees-is-bst'],
      ['heap-operations', 'prep-trees-convert-binary-tree-to-doubly'],
      ['prep-matrices-search-in-sorted-matrix', 'prep-matrices-battleships-in-a-board'],
      [
        'prep-matrices-search-in-sorted-matrix',
        'prep-matrices-check-if-word-can-be-placed-in-crossword',
      ],
      ['prep-matrices-search-in-sorted-matrix', 'prep-matrices-print-matrix-in-spiral-order'],
      ['prep-matrices-search-in-sorted-matrix', 'prep-matrices-word-search-on-board'],
      ['prep-intervals-distance-of-nearest-stores', 'prep-intervals-is-overlapped'],
      ['prep-intervals-distance-of-nearest-stores', 'prep-intervals-draw-skyline'],
      ['prep-intervals-distance-of-nearest-stores', 'prep-intervals-insert-interval'],
      ['prep-intervals-distance-of-nearest-stores', 'prep-intervals-count-intervals-range'],
    ] as const;
    for (const [left, right] of forbiddenPairs) {
      expect(GENERATED_SIMILAR_PROBLEMS[left]?.map((entry) => entry.id) ?? []).not.toContain(right);
      expect(GENERATED_SIMILAR_PROBLEMS[right]?.map((entry) => entry.id) ?? []).not.toContain(left);
    }
    expect(
      GENERATED_SIMILAR_PROBLEMS['prep-intervals-distance-of-nearest-stores']?.find(
        (entry) => entry.id === 'prep-intervals-is-square',
      )?.relation,
    ).toBe('technique');
    expect(
      GENERATED_SIMILAR_PROBLEMS['prep-intervals-distance-of-nearest-stores']
        ?.filter((entry) => entry.id.startsWith('prep-intervals-'))
        .map((entry) => entry.id),
    ).toEqual(['prep-intervals-is-square']);
    for (const [left, right] of [
      ['prep-arrays-two-sum', 'prep-prefix-sum-subarray-sum-equals-k'],
      ['prep-prefix-sum-subarray-sum-equals-k', 'prep-arrays-two-sum'],
      ['prep-design-sequentially-ordinal-rank-tracker', 'prep-design-find-median-from-data-stream'],
      ['prep-design-sequentially-ordinal-rank-tracker', 'prep-design-meeting-rooms-iii'],
      ['prep-design-range-module', 'prep-design-snapshot-array'],
      ['imp-6-find-shortest-path-with-dijkstra-s', 'heap-operations'],
    ] as const) {
      expect(GENERATED_SIMILAR_PROBLEMS[left]?.find((entry) => entry.id === right)?.relation).toBe(
        'technique',
      );
    }
    for (const target of ['prep-math-count-set-bits-in-number', 'prep-math-power-two'] as const) {
      expect(
        GENERATED_SIMILAR_PROBLEMS['prep-math-powx-n']?.find((entry) => entry.id === target)
          ?.relation,
      ).toBe('technique');
    }
    for (const [source, target, relation] of [
      [
        'imp-0-08-topological-sort-with-dfs',
        'prep-linked-lists-flatten-doubly-linked-list',
        'technique',
      ],
      [
        'prep-hash-maps-get-all-element-counts',
        'prep-strings-find-first-unique-character',
        'pattern',
      ],
      ['prep-prefix-sum-subarray-sum-equals-k', 'prep-trees-path-sum-to-k', 'technique'],
      ['prep-strings-is-palindrome', 'prep-arrays-trap-most-water', 'pattern'],
    ] as const) {
      expect(
        GENERATED_SIMILAR_PROBLEMS[source]?.find((entry) => entry.id === target)?.relation,
      ).toBe(relation);
    }
    // Its one visible neighbour is the staircase-search twin; the matrix
    // traversals beside it in the topic stay pager neighbours.
    expect(
      GENERATED_SIMILAR_PROBLEMS['prep-matrices-search-in-sorted-matrix']
        ?.filter((entry) => entry.relation !== 'curriculum')
        .map((entry) => entry.id),
    ).toEqual(['prep-matrices-search-a-2d-matrix-ii']);
  });

  it('keeps specific two-problem methods visible in both directions', () => {
    const pairs = [
      ['imp-3-remove-invalid-parentheses', 'imp-10-word-ladder'],
      ['prep-math-powx-n', 'prep-math-power-x-of-y'],
      ['imp-47-maximum-length-of-ribbon-cut', 'prep-hash-maps-find-x-to-make-array-sum-to-k'],
      ['prep-arrays-find-duplicate-number', 'prep-linked-lists-detect-loop'],
      ['prep-hash-maps-get-all-element-counts', 'prep-strings-find-first-unique-character'],
      ['prep-arrays-max-rectangle-in-histogram', 'prep-sorting-max-chunks-to-make-sorted-ii'],
      ['prep-design-find-median-from-data-stream', 'prep-design-meeting-rooms-iii'],
    ] as const;
    for (const [left, right] of pairs) {
      for (const [source, target] of [
        [left, right],
        [right, left],
      ] as const) {
        expect(
          GENERATED_SIMILAR_PROBLEMS[source]?.find((entry) => entry.id === target)?.relation,
          `${source} → ${target}`,
        ).toBe('pattern');
      }
    }
  });

  it('labels reviewed shared mechanics as the same technique in both directions', () => {
    const pairs = [
      ['imp-5-swim-in-rising-water', 'imp-6-find-shortest-path-with-dijkstra-s'],
      ['imp-2-alien-dictionary', 'imp-20-course-schedule'],
      ['prep-prefix-sum-continuous-subarray-sum', 'prep-prefix-sum-subarray-sum-equals-k'],
      ['imp-70-maximal-rectangle', 'prep-arrays-max-rectangle-in-histogram'],
      ['imp-0-01-bfs-shortest-reach', 'imp-0-03-find-shortest-path-with-bfs'],
    ] as const;
    for (const [left, right] of pairs) {
      for (const [source, target] of [
        [left, right],
        [right, left],
      ] as const) {
        expect(
          GENERATED_SIMILAR_PROBLEMS[source]?.find((entry) => entry.id === target)?.relation,
          `${source} → ${target}`,
        ).toBe('technique');
      }
    }
  });

  it('offers sorted Two Sum from 3Sum because its inner scan uses opposing pointers', () => {
    expect(PLUGIN_META.find((meta) => meta.id === 'prep-sorting-3sum')?.tags).toContain(
      'two-pointers',
    );
    expect(
      GENERATED_SIMILAR_PROBLEMS['prep-sorting-3sum']?.find(
        (entry) => entry.id === 'two-sum-sorted',
      )?.relation,
    ).toBe('technique');
    const threeSum = authoringCatalog.getItem('three-sum-core')!;
    setLiveCatalog(authoringCatalog, 'static', similarRuntime);
    try {
      expect(
        similarDialogNeighbours(
          authoringCatalog.items,
          threeSum,
          similarProblemsFor(threeSum, 8, similarRuntime),
        ).map((neighbour) => neighbour.itemId),
      ).toContain('two-sum-sorted');
    } finally {
      setLiveCatalog(staticCatalog, 'static', similarRuntime);
    }
  });

  it('shows the reviewed two-pointer group before incidental code echoes', () => {
    const sorted = {
      id: 'two-sum-sorted',
      kind: 'problem',
      pluginId: 'two-sum-sorted',
      title: 'Sorted Two Sum',
      tags: ['array', 'two-pointers'],
      skillIds: ['array', 'two-pointers'],
      courseId: 'algorithms',
      topicId: 'arrays',
      difficulty: 'Easy',
    } as Item;
    const items = Array.from({ length: 8 }, (_, index) => ({
      ...sorted,
      id: `pointer-${index}`,
      pluginId: `pointer-${index}`,
      title: `Pointer ${index}`,
    }));
    const neighbours = similarDialogNeighbours(items, sorted, [
      {
        itemId: 'incidental-echo',
        title: 'Incidental echo',
        relation: 'echo',
        relationLabel: 'Same code shape',
      },
    ]);
    expect(neighbours.map((neighbour) => neighbour.itemId)).toEqual(items.map((item) => item.id));
    expect(neighbours.every((neighbour) => neighbour.relation === 'technique')).toBe(true);
  });
});

describe('similarProblemsFor', () => {
  beforeAll(() => setLiveCatalog(authoringCatalog, 'static', similarRuntime));

  it('resolves neighbours to catalog items with a reason label', () => {
    const neighbours = similarProblemsFor(
      { id: 'two-sum-sorted', pluginId: 'two-sum-sorted' },
      4,
      similarRuntime,
    );
    expect(neighbours.length).toBeGreaterThan(0);
    for (const neighbour of neighbours) {
      expect(authoringCatalog.getItem(neighbour.itemId)).toBeDefined();
      expect(neighbour.title.length).toBeGreaterThan(0);
      expect(neighbour.relationLabel).toBe(similarRelationLabel(neighbour.relation));
    }
  });

  it('honours the limit and never returns the problem itself', () => {
    const neighbours = similarProblemsFor(
      { id: 'binary-search', pluginId: 'binary-search' },
      2,
      similarRuntime,
    );
    expect(neighbours).toHaveLength(2);
    expect(neighbours.map((n) => n.itemId)).not.toContain('binary-search');
  });

  it('falls back to the item id when no pluginId is carried', () => {
    expect(similarProblemsFor({ id: 'two-sum-sorted' }, 4, similarRuntime).length).toBeGreaterThan(
      0,
    );
  });

  it('returns an empty list for an unknown problem rather than throwing', () => {
    expect(similarProblemsFor({ id: 'not-a-real-problem' }, 4, similarRuntime)).toEqual([]);
  });

  it('is not fooled by an id that collides with an Object prototype member', () => {
    expect(similarProblemsFor({ id: 'constructor' }, 4, similarRuntime)).toEqual([]);
    expect(similarProblemsFor({ id: 'toString' }, 4, similarRuntime)).toEqual([]);
  });
});
