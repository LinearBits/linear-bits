import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { Course, Item } from '@/content/types';
import { articleAdapter } from './articleAdapter';
import { courseAdapter } from './courseAdapter';
import { dojoAdapter } from './dojoAdapter';
import { gameAdapter } from './gameAdapter';
import { glossaryAdapter, glossaryId } from './glossaryAdapter';
import { lessonAdapter } from './lessonAdapter';
import { planAdapter } from './planAdapter';
import { sceneAdapter } from './sceneAdapter';
import { resetSkillCacheForTests, skillAdapter } from './skillAdapter';

const { ITEMS, COURSES, api } = vi.hoisted(() => {
  const item = (id: string, overrides: Record<string, unknown> = {}) =>
    ({
      id,
      kind: 'problem',
      title: id,
      tags: [],
      status: 'todo',
      prereqs: [],
      courseId: 'arrays',
      topicId: 'searching',
      curriculumRole: 'core',
      requiredForCompletion: false,
      skillIds: [],
      learningObjectives: [],
      contentVersion: '1',
      ...overrides,
    }) as unknown as Item;
  const ITEMS: Record<string, Item> = {
    'two-sum': item('two-sum', { title: 'Two Sum', difficulty: 'Easy', tags: ['hash-table'] }),
    'arrays-intro': item('arrays-intro', {
      kind: 'reading',
      title: 'Arrays: an introduction',
      summary: 'Contiguous memory and O(1) indexing.',
      estimatedMinutes: 12,
      learningObjectives: ['Index', 'Slice'],
    }),
    'arrays-quiz': item('arrays-quiz', { kind: 'quiz', title: 'Arrays check', passPct: 80 }),
  };
  const COURSES: Record<string, Course> = {
    arrays: {
      id: 'arrays',
      title: 'Arrays',
      summary: 'Where every interview starts.',
      topics: [
        {
          id: 'searching',
          title: 'Searching',
          courseId: 'arrays',
          items: [ITEMS['two-sum']!, ITEMS['arrays-intro']!],
        },
      ],
    },
  };
  return {
    ITEMS,
    COURSES,
    api: {
      pullTechSkills: vi.fn(),
      getPrepPlan: vi.fn(),
    },
  };
});

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = {
    items: Object.values(ITEMS),
    courses: Object.values(COURSES),
    getItem: (id: string) => ITEMS[id],
    getTopic: (id: string) => COURSES.arrays!.topics.find((topic) => topic.id === id),
    getCourse: (id: string) => COURSES[id],
  };
  return { ...actual, getLiveCatalog: () => catalog };
});

vi.mock('@/surfaces/learning/article-studio/catalog', () => {
  const article = {
    slug: 'loci-method',
    seriesId: 'memory-101',
    part: 2,
    title: 'The method of loci',
    dek: 'Rooms remember what lists forget.',
    bigIdea: 'Place beats repetition.',
    cover: { src: '/covers/loci.webp' },
    highlight: { src: '' },
    readingMinutes: 7,
    sceneCount: 3,
    category: 'Method',
    tags: ['memory'],
    video: null,
  };
  return {
    ALL_ARTICLES: [article],
    articleFor: (slug: string) => (slug === article.slug ? article : null),
    seriesFor: () => ({ title: 'Memory 101' }),
  };
});

vi.mock('@/surfaces/learning/learn/scenes/sceneBookIndex', () => ({
  SCENE_BOOK_PROBLEM_INDEX: ['two-sum'],
  SCENE_BOOK_TOPIC_BY_PROBLEM: { 'two-sum': 'hashing' },
  resolveSceneBookProblemId: (id: string) => (id === 'two-sum' ? 'two-sum' : undefined),
}));
vi.mock('@/surfaces/learning/learn/scenes/sceneBookTopicMeta', () => ({
  SCENE_BOOK_TOPIC_META: [{ id: 'hashing', title: 'Hashing', blurb: 'One picture per trigger.' }],
}));
vi.mock('@/content/dojo/dojoRegistry', () => {
  const game = {
    id: 'pointer-dash',
    title: 'Pointer Dash',
    concept: 'Two pointers',
    tagline: 'Squeeze the window.',
    levelCount: 12,
    mobileSupport: 'full',
    c1: '#f60',
  };
  return {
    DOJO_GAMES: [game],
    getDojoGame: (id: string) => (id === game.id ? game : undefined),
  };
});
vi.mock('@/platform/api/contentApi', () => ({ pullTechSkills: api.pullTechSkills }));
vi.mock('@/platform/api/prepPlansApi', () => ({
  getPrepPlan: api.getPrepPlan,
  listPrepPlans: vi.fn(),
}));

beforeEach(() => {
  resetSkillCacheForTests();
  api.pullTechSkills.mockReset();
  api.getPrepPlan.mockReset();
});

describe('dojo adapter', () => {
  it('does not link a mapped game when its problem is absent from the live catalog', () => {
    expect(dojoAdapter.href('prep-design-lru-cache')).toBeNull();
  });
});

describe('lesson adapter', () => {
  it('shows a lesson’s course, minutes and summary under the catalog gate', async () => {
    const loaded = await lessonAdapter.load('arrays-intro');
    expect(loaded?.view).toMatchObject({
      title: 'Arrays: an introduction',
      subtitle: 'Lesson · Arrays',
      blurb: 'Contiguous memory and O(1) indexing.',
    });
    expect(loaded?.view.facts).toEqual(['12 min', 'Searching', '2 objectives']);
    expect(loaded?.gate).toEqual({ type: 'catalog', itemId: 'arrays-intro' });
    expect((await lessonAdapter.load('arrays-quiz'))?.view.facts).toContain('Pass 80%');
  });

  it('refuses problems (they have their own kind) and unknown ids', async () => {
    expect(await lessonAdapter.load('two-sum')).toBeNull();
    expect(await lessonAdapter.load('gone')).toBeNull();
    expect(lessonAdapter.href('arrays-intro')).toContain('item=arrays-intro');
  });
});

describe('course adapter', () => {
  it('counts problems and lessons across sections', async () => {
    const loaded = await courseAdapter.load('arrays');
    expect(loaded?.view).toMatchObject({
      title: 'Arrays',
      subtitle: 'Course · 1 section',
      blurb: 'Where every interview starts.',
    });
    expect(loaded?.view.facts).toEqual(
      expect.arrayContaining(['1 problem', '1 lesson', 'Starts: Searching']),
    );
    expect(courseAdapter.href('arrays')).toMatch(/\/learn\/map\/arrays$/);
    expect(await courseAdapter.load('nope')).toBeNull();
  });
});

describe('article adapter', () => {
  it('shows the series, part, dek and cover', async () => {
    const loaded = await articleAdapter.load('loci-method');
    expect(loaded?.view).toMatchObject({
      title: 'The method of loci',
      subtitle: 'Memory 101 · Part 2',
      blurb: 'Rooms remember what lists forget.',
      thumb: '/covers/loci.webp',
    });
    expect(loaded?.view.facts).toEqual(['7 min read', '3 scenes', 'Method']);
    expect(loaded?.gate).toEqual({ type: 'admin' });
    expect(await articleAdapter.load('missing')).toBeNull();
  });
});

describe('scene adapter', () => {
  it('names the spread by its problem and follows the problem’s gate', async () => {
    const loaded = await sceneAdapter.load('two-sum');
    expect(loaded?.view).toMatchObject({
      title: 'Two Sum',
      subtitle: 'Scene Book · Hashing',
      blurb: 'One picture per trigger.',
    });
    expect(loaded?.gate).toEqual({ type: 'catalog', itemId: 'two-sum' });
    expect(sceneAdapter.href('two-sum')).toMatch(/\/learn\/memory\/rooms#p\/two-sum$/);
    expect(await sceneAdapter.load('not-in-book')).toBeNull();
  });
});

describe('skill adapter', () => {
  it('loads the KB once and shows the summary and counts', async () => {
    const runtime = createTestRuntime();
    api.pullTechSkills.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        categories: [{ id: 'infra', title: 'Infrastructure' }],
        skills: [
          {
            id: 'kubernetes',
            name: 'Kubernetes',
            kind: 'platform',
            categoryIds: ['infra'],
            summary: 'Schedules containers.',
            pitfalls: [{ title: 'a' }, { title: 'b' }],
          },
        ],
      },
    });
    const loaded = await skillAdapter.load('kubernetes', runtime);
    expect(loaded?.view).toMatchObject({
      title: 'Kubernetes',
      subtitle: 'Tech · Infrastructure',
      blurb: 'Schedules containers.',
      facts: ['platform', '2 pitfalls'],
    });
    expect(await skillAdapter.load('nomad', runtime)).toBeNull();
    expect(api.pullTechSkills).toHaveBeenCalledTimes(1);
  });

  it('turns a failed pull into an error the next ask retries', async () => {
    const runtime = createTestRuntime();
    api.pullTechSkills.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    await expect(skillAdapter.load('kubernetes', runtime)).rejects.toThrow();
    api.pullTechSkills.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { categories: [], skills: [] },
    });
    expect(await skillAdapter.load('kubernetes', runtime)).toBeNull();
  });
});

describe('game adapter', () => {
  it('shows the concept, tagline and level count', async () => {
    const loaded = await gameAdapter.load('pointer-dash');
    expect(loaded?.view).toMatchObject({
      title: 'Pointer Dash',
      subtitle: 'Dojo · Two pointers',
      blurb: 'Squeeze the window.',
      facts: ['12 levels', 'Plays on phones'],
    });
    expect(gameAdapter.href('pointer-dash')).toMatch(/\/learn\/dojo#g\/pointer-dash$/);
  });
});

describe('plan adapter', () => {
  it('shows live progress for the owner', async () => {
    api.getPrepPlan.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'p1',
        title: 'Two weeks to onsite',
        notes: '',
        origin: 'generated',
        generationParams: { budgetMinutes: 90 },
        items: [
          { itemId: 'a', position: 0, completed: true },
          { itemId: 'b', position: 1, completed: false },
          { itemId: 'c', position: 2, completed: true },
          { itemId: 'd', position: 3, completed: false },
        ],
      },
    });
    const loaded = await planAdapter.load('p1');
    expect(loaded?.view).toMatchObject({
      title: 'Two weeks to onsite',
      subtitle: 'Plan · generated session',
      facts: ['2 / 4 done', '50%', '90 min'],
    });
    expect(loaded?.gate).toEqual({ type: 'fixed', reason: 'sign-in' });
  });

  it('asks a guest to sign in and tells everyone else the plan is private', async () => {
    api.getPrepPlan.mockResolvedValueOnce({ ok: false, status: 401, error: 'auth' });
    const guest = await planAdapter.load('p1');
    expect(guest?.gate).toEqual({ type: 'fixed', reason: 'sign-in' });
    // The guest card never carries the plan's own title or items.
    expect(guest?.view.title).toBe('Study plan');
    api.getPrepPlan.mockResolvedValueOnce({ ok: false, status: 404, error: 'gone' });
    expect(await planAdapter.load('p1')).toBeNull();
    expect(planAdapter.missingLine).toMatch(/private/);
    api.getPrepPlan.mockResolvedValueOnce({ ok: false, status: 500, error: 'boom' });
    await expect(planAdapter.load('p1')).rejects.toThrow();
  });
});

describe('glossary adapter', () => {
  it('is the definition itself, with no page to open', async () => {
    const id = glossaryId('Amortized cost');
    expect(id).toBe('amortized-cost');
    const loaded = await glossaryAdapter.load(id);
    expect(loaded?.view.title).toBe('Amortized cost');
    expect(loaded?.view.blurb).toMatch(/Average cost per operation/);
    expect(glossaryAdapter.href(id)).toBeNull();
    const hits = await glossaryAdapter.search('in-degree', 3);
    expect(hits[0]).toMatchObject({ id: 'in-degree', title: 'In-degree' });
  });
});

describe('adapter links', () => {
  it('every page an adapter links to reads back as the same entity', () => {
    const cases = [
      [articleAdapter, 'loci-method'],
      [courseAdapter, 'arrays'],
      [lessonAdapter, 'arrays-intro'],
      [sceneAdapter, 'two-sum'],
      [gameAdapter, 'pointer-dash'],
      [planAdapter, 'p1'],
      [skillAdapter, 'react'],
    ] as const;
    for (const [adapter, id] of cases) {
      const href = adapter.href(id);
      expect(href, adapter.type).toBeTruthy();
      expect(href!.startsWith('/'), `${adapter.type} links in-app: ${href}`).toBe(true);
      expect(adapter.parseUrl(new URL(href!, 'https://app.test')), adapter.type).toBe(id);
    }
  });
});
