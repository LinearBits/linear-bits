import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  browseTopicId,
  categoryIdFromBrowseTopic,
  getAllCategories,
  getCategoriesForTrack,
  getCategoryById,
  getCategoryPrerequisites,
  getContentTracks,
  getTrackById,
  getTracks,
  getUnmetPrerequisites,
  isBrowseTopicId,
  isItemUnlocked,
  buildProblemUnlockGraph,
  CATEGORY_UNLOCK_EDGES,
} from './taxonomy';
import { setLiveTaxonomy } from './taxonomyLive';
import { MIND_MAP_TOPIC_COUNT } from './mindMapTopicCount';
import { ALG_IDS, DESIGN_IDS, DS_IDS } from './taxonomy.data';

const MICRO_CODING_CATEGORY_COUNTS = {
  'golang-tiny': 13,
  'java-micro-coding': 13,
  'python-micro-coding': 14,
} as const;
const MICRO_CODING_TRACK_IDS = Object.keys(MICRO_CODING_CATEGORY_COUNTS) as Array<
  keyof typeof MICRO_CODING_CATEGORY_COUNTS
>;

describe('content/taxonomy', () => {
  it('defines the top-level tracks', () => {
    expect(getTracks().map((t) => t.id)).toEqual([
      'data-structures',
      'algorithms',
      'design',
      'golang-tiny',
      'java-micro-coding',
      'ext-math-calculus',
      'python-micro-coding',
      'interview-prep',
    ]);
    expect(getContentTracks().map((track) => track.id)).toEqual([
      'data-structures',
      'algorithms',
      'design',
      'golang-tiny',
      'java-micro-coding',
      'ext-math-calculus',
      'python-micro-coding',
    ]);
  });

  it('lists Pattern chapters under Algorithms and resolves old browse links', () => {
    expect(getTrackById('algorithm-patterns')?.id).toBe('algorithms');
    const ids = getCategoriesForTrack('algorithms').map(({ id }) => id);
    expect(ids).toEqual([
      ...ALG_IDS,
      'patterns-scanning',
      'patterns-search-order',
      'patterns-links-bits',
      'patterns-graph-traversal',
      'patterns-graph-connectivity',
      'patterns-choices',
      'pointer-memory-class',
    ]);
    expect(getCategoriesForTrack('algorithm-patterns').map(({ id }) => id)).toEqual(ids);
  });

  it('folds an older API taxonomy into one Algorithms track', () => {
    const runtime = createTestRuntime();
    const algorithms = getTrackById('algorithms', runtime)!;
    try {
      setLiveTaxonomy(
        {
          tracks: [
            { ...algorithms, categoryIds: ['graphs', 'patterns-choices'] },
            {
              ...algorithms,
              id: 'algorithm-patterns',
              categoryIds: ['patterns-choices', 'pointer-memory-class'],
            },
          ],
          categories: getAllCategories(runtime),
        },
        runtime,
      );
      expect(getContentTracks(runtime).map(({ id }) => id)).toEqual(['algorithms']);
      expect(getTrackById('algorithms', runtime)?.categoryIds).toEqual([
        'graphs',
        'patterns-choices',
        'pointer-memory-class',
      ]);
    } finally {
      setLiveTaxonomy(null, runtime);
    }
  });

  it('maps browse topic ids', () => {
    expect(browseTopicId('arrays')).toBe('browse-arrays');
    expect(isBrowseTopicId('browse-arrays')).toBe(true);
    expect(categoryIdFromBrowseTopic('browse-arrays')).toBe('arrays');
    expect(categoryIdFromBrowseTopic('arrays')).toBeUndefined();
  });

  it('returns categories per track', () => {
    const ds = getCategoriesForTrack('data-structures');
    expect(ds.some((c) => c.id === 'arrays')).toBe(true);
    expect(getCategoryById('arrays')?.title).toBe('Arrays');

    expect(getCategoriesForTrack('mathematics')).toEqual([]);
  });

  it('defines the Micro Coding lesson categories as curriculum-only browse sources', () => {
    for (const courseId of MICRO_CODING_TRACK_IDS) {
      const categories = getCategoriesForTrack(courseId);
      expect(categories, courseId).toHaveLength(MICRO_CODING_CATEGORY_COUNTS[courseId]);
      expect(
        categories.every((category) => category.itemMode === 'curriculum'),
        courseId,
      ).toBe(true);
      expect(
        categories.every((category) => category.curriculumContract === 'lesson-only'),
        courseId,
      ).toBe(true);
      expect(
        categories.every(
          (category) =>
            category.sources.length === 1 &&
            category.sources[0]?.courseId === courseId &&
            category.sources[0]?.topicIds?.[0] === category.id,
        ),
        courseId,
      ).toBe(true);
    }
  });

  it('uses lesson metadata from the live taxonomy', () => {
    const runtime = createTestRuntime();
    try {
      setLiveTaxonomy(
        {
          tracks: [
            {
              id: 'golang-tiny',
              title: 'Go (Micro)',
              summary: 'Go lessons',
              icon: 'Braces',
              categoryIds: ['go-values-types'],
            },
          ],
          categories: [
            {
              id: 'go-values-types',
              title: 'Values & Types',
              itemMode: 'curriculum',
              curriculumContract: 'lesson-only',
              sources: [{ courseId: 'golang-tiny', topicIds: ['go-values-types'] }],
            },
          ],
        },
        runtime,
      );
      expect(getCategoryById('go-values-types', runtime)).toMatchObject({
        itemMode: 'curriculum',
        curriculumContract: 'lesson-only',
      });
    } finally {
      setLiveTaxonomy(null, runtime);
    }
  });

  it('re-indexes categories and tracks when the live taxonomy is swapped', () => {
    const runtime = createTestRuntime();
    expect(getCategoryById('arrays', runtime)?.title).toBe('Arrays');
    expect(getTrackById('data-structures', runtime)?.categoryIds).toContain('arrays');
    try {
      setLiveTaxonomy(
        {
          tracks: [
            {
              id: 'data-structures',
              title: 'Live DS',
              summary: 'Live summary',
              icon: 'ListTree',
              categoryIds: ['live-only'],
            },
          ],
          categories: [{ id: 'live-only', title: 'Live Only', sources: [{ courseId: 'arrays' }] }],
        },
        runtime,
      );
      expect(getCategoryById('arrays', runtime)).toBeUndefined();
      expect(getCategoryById('live-only', runtime)?.title).toBe('Live Only');
      expect(getTrackById('data-structures', runtime)?.title).toBe('Live DS');
      expect(getCategoriesForTrack('data-structures', runtime).map((c) => c.id)).toEqual([
        'live-only',
      ]);
    } finally {
      setLiveTaxonomy(null, runtime);
    }
    expect(getCategoryById('live-only', runtime)).toBeUndefined();
    expect(getCategoryById('arrays', runtime)?.title).toBe('Arrays');
  });

  it('keeps deleted authored entries absent from a successful taxonomy response', () => {
    const runtime = createTestRuntime();
    try {
      setLiveTaxonomy(
        {
          tracks: [
            {
              id: 'data-structures',
              title: 'Data Structures from API',
              summary: 'Live summary',
              icon: 'ListTree',
              categoryIds: ['arrays'],
            },
          ],
          categories: [
            {
              id: 'arrays',
              title: 'Arrays from API',
              sources: [{ courseId: 'arrays' }],
            },
          ],
        },
        runtime,
      );
      expect(getTracks(runtime).map((track) => track.id)).toEqual(['data-structures']);
      expect(getCategoryById('go-values-types', runtime)).toBeUndefined();
      setLiveTaxonomy({ tracks: [], categories: [] }, runtime);
      expect(getTracks(runtime)).toEqual([]);
      expect(getAllCategories(runtime)).toEqual([]);
    } finally {
      setLiveTaxonomy(null, runtime);
    }
  });

  it('getAllCategories includes unique ids', () => {
    const ids = getAllCategories().map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every course category complete learner-facing framing', () => {
    for (const category of getAllCategories()) {
      expect(category.title.trim().length, `${category.id}: title`).toBeGreaterThan(2);
      expect(category.summary?.trim().length, `${category.id}: summary`).toBeGreaterThan(20);
      expect(category.description?.trim().length, `${category.id}: description`).toBeGreaterThan(
        80,
      );
      expect(category.icon?.trim().length, `${category.id}: icon`).toBeGreaterThan(1);
      expect(category.sources.length, `${category.id}: sources`).toBeGreaterThan(0);
    }
  });

  it('interview-prep track aggregates categories from other tracks', () => {
    const prep = getTrackById('interview-prep');
    expect(prep?.categoryIds.length).toBeGreaterThan(
      getCategoriesForTrack('data-structures').length,
    );
  });

  it('exposes category unlock edges and problem graph helpers', () => {
    expect(CATEGORY_UNLOCK_EDGES.length).toBeGreaterThan(0);
    const graph = buildProblemUnlockGraph([
      { id: 'a', prereqs: [] },
      { id: 'b', prereqs: ['a'] },
    ]);
    expect(isItemUnlocked('a', graph, () => true)).toBe(true);
    expect(isItemUnlocked('b', graph, () => false)).toBe(false);
    expect(getUnmetPrerequisites('b', graph, () => false)).toEqual(['a']);
    expect(getCategoryPrerequisites('strings')).toContain('arrays');
  });

  it('keeps only prerequisites that resolve to a known item, spelled as the catalog does', () => {
    const graph = buildProblemUnlockGraph([
      { id: 'Alpha', prereqs: [] },
      { id: 'beta', prereqs: ['ALPHA', ' alpha ', 'beta', 'missing', ''] },
    ]);
    expect(graph.get('beta')).toEqual(['Alpha']);
    expect(isItemUnlocked('BETA', graph, (id) => id === 'Alpha')).toBe(true);

    const aliased = buildProblemUnlockGraph(
      [
        { id: 'canonical', prereqs: [] },
        { id: 'dependent', prereqs: ['legacy-twin', 'unknown'] },
      ],
      (id) => (id === 'legacy-twin' ? 'canonical' : undefined),
    );
    expect(aliased.get('dependent')).toEqual(['canonical']);
  });

  // mindMapTopicCount.ts deliberately hardcodes the number so the landing chunk
  // never imports taxonomy.data; this is the only guard keeping the copy honest.
  it('keeps the landing mind-map topic count in sync with the taxonomy', () => {
    expect(MIND_MAP_TOPIC_COUNT).toBe(DS_IDS.length + ALG_IDS.length + DESIGN_IDS.length);
  });
});
