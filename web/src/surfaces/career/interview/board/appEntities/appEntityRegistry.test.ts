/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import type { Course, Item } from '@/content/types';
import {
  appEntityRef,
  entityRefFromUrl,
  presetForEntityRef,
  presetFromAppUrl,
  searchAppEntities,
} from './appEntityRegistry';

const { ITEMS, COURSES } = vi.hoisted(() => {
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
  return {
    ITEMS: {
      'two-sum': item('two-sum', { title: 'Two Sum', difficulty: 'Easy', tags: ['hash-table'] }),
      'arrays-intro': item('arrays-intro', { kind: 'reading', title: 'Arrays: an introduction' }),
    } as Record<string, Item>,
    COURSES: { arrays: { id: 'arrays', title: 'Arrays', topics: [] } } as Record<string, Course>,
  };
});

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = {
    items: Object.values(ITEMS),
    courses: Object.values(COURSES),
    getItem: (id: string) => ITEMS[id],
    getTopic: () => undefined,
    getCourse: (id: string) => COURSES[id],
  };
  return { ...actual, getLiveCatalog: () => catalog };
});

vi.mock('@/surfaces/learning/article-studio/catalog', () => ({
  articleFor: () => null,
  seriesFor: () => null,
  ALL_ARTICLES: [
    {
      slug: 'loci-method',
      title: 'The method of loci',
      dek: 'Rooms remember.',
      tags: ['memory'],
      category: 'Method',
      readingMinutes: 7,
    },
  ],
}));
vi.mock('@/content/dojo/dojoRegistry', () => ({
  DOJO_GAMES: [{ id: 'pointer-dash', title: 'Pointer Dash', concept: 'Two pointers', tagline: '' }],
  getDojoGame: () => undefined,
}));
vi.mock('@/platform/api/contentApi', () => ({
  pullTechSkills: async () => ({ ok: false, status: 503, error: 'down' }),
}));
vi.mock('@/platform/api/prepPlansApi', () => ({
  listPrepPlans: async () => ({ ok: false, status: 401, error: 'auth' }),
  getPrepPlan: async () => ({ ok: false, status: 401, error: 'auth' }),
}));
vi.mock('@linearbits/rooms-3d/rooms', () => ({
  PALACES: [
    {
      id: 'algorithms-house',
      name: 'Algorithms House',
      rooms: [{ id: 'two-pointers', title: 'Two Pointers Hall' }],
    },
  ],
}));

const origin = () => window.location.origin;

describe('in-app URL → native card', () => {
  it('routes problem links to the problem kind and lesson links to an app card', () => {
    expect(entityRefFromUrl('/learn/studio?item=two-sum&mode=learn')).toEqual({
      kind: 'problem',
      id: 'two-sum',
    });
    expect(entityRefFromUrl(`${origin()}/learn/studio?item=arrays-intro`)).toEqual({
      kind: 'app',
      type: 'lesson',
      id: 'arrays-intro',
    });
  });

  it('routes a Studio link with its replay open to the animation kind', () => {
    expect(entityRefFromUrl('/learn/studio?item=two-sum&mode=learn&anim=two-sum')).toEqual({
      kind: 'animation',
      id: 'two-sum',
    });
    expect(
      entityRefFromUrl('/learn/studio?item=two-sum&anim=two-sum&animv=two-sum-sorted'),
    ).toEqual({ kind: 'animation', id: 'two-sum', animationId: 'two-sum-sorted' });
    // Another problem's replay param does not turn this problem into an animation.
    expect(entityRefFromUrl('/learn/studio?item=two-sum&anim=other')).toEqual({
      kind: 'problem',
      id: 'two-sum',
    });
    expect(presetForEntityRef({ kind: 'animation', id: 'two-sum' })).toMatchObject({
      kind: 'animation',
      referenceId: 'two-sum',
      title: 'Two Sum · replay',
      color: 'lavender',
    });
  });

  it('routes Rooms Studio links to the room kind', () => {
    expect(
      entityRefFromUrl('/learn/rooms-studio?palace=algorithms-house&chamber=two-pointers'),
    ).toEqual({ kind: 'room', id: 'two-pointers', palaceId: 'algorithms-house' });
  });

  it('reads each entity page’s own URL shape', () => {
    expect(entityRefFromUrl('/learn/map/arrays')).toEqual({
      kind: 'app',
      type: 'course',
      id: 'arrays',
    });
    expect(entityRefFromUrl('/learn/articles/loci-method')).toEqual({
      kind: 'app',
      type: 'article',
      id: 'loci-method',
    });
    expect(entityRefFromUrl('/learn/scenes#p/two-sum')).toEqual({
      kind: 'app',
      type: 'scene',
      id: 'two-sum',
    });
    expect(entityRefFromUrl('/learn/tech/kubernetes')).toEqual({
      kind: 'app',
      type: 'skill',
      id: 'kubernetes',
    });
    expect(entityRefFromUrl('/learn/dojo#g/pointer-dash/level-2')).toEqual({
      kind: 'app',
      type: 'game',
      id: 'pointer-dash',
    });
    expect(entityRefFromUrl('/learn/plans#plan/plan-42')).toEqual({
      kind: 'app',
      type: 'plan',
      id: 'plan-42',
    });
  });

  it('leaves foreign links, list pages, unknown ids and prose alone', () => {
    expect(entityRefFromUrl('https://example.com/learn/articles/loci-method')).toBeNull();
    // Protocol-relative links look like paths but name another site.
    expect(entityRefFromUrl('//example.com/learn/articles/loci-method')).toBeNull();
    expect(entityRefFromUrl('/\\example.com/learn/articles/loci-method')).toBeNull();
    expect(entityRefFromUrl('/learn/articles')).toBeNull();
    expect(entityRefFromUrl('/learn/map/not-a-course')).toBeNull();
    expect(entityRefFromUrl('/learn/studio?item=nope')).toBeNull();
    expect(entityRefFromUrl('Look at /learn/tech/kubernetes later')).toBeNull();
    expect(entityRefFromUrl('')).toBeNull();
  });

  it('builds the card preset: problems keep their title, app cards name themselves on load', () => {
    expect(presetFromAppUrl('/learn/studio?item=two-sum')).toEqual({
      kind: 'problem',
      title: 'Two Sum',
      referenceId: 'two-sum',
      color: 'sky',
    });
    const preset = presetFromAppUrl('/learn/tech/kubernetes');
    expect(preset).toMatchObject({
      kind: 'app',
      title: 'Kubernetes',
      referenceId: 'kubernetes',
      meta: { entity: 'skill', autoTitle: true },
    });
    expect(appEntityRef({ meta: preset!.meta!, referenceId: 'kubernetes' })?.adapter.type).toBe(
      'skill',
    );
  });

  it('keeps a given title and rejects refs with unsafe ids or unknown types', () => {
    expect(
      presetForEntityRef({ kind: 'app', type: 'article', id: 'loci-method', title: 'Loci' }),
    ).toMatchObject({ title: 'Loci', meta: { entity: 'article' } });
    expect(presetForEntityRef({ kind: 'app', type: 'video', id: 'x' })).toBeNull();
    expect(presetForEntityRef({ kind: 'problem', id: '<script>' })).toBeNull();
    expect(appEntityRef({ meta: { entity: 'video' }, referenceId: 'x' })).toBeNull();
  });
});

describe('From the app search', () => {
  it('interleaves problems, rooms and app entities and survives a failing source', async () => {
    const hits = await searchAppEntities('two');
    const labels = hits.map((hit) => `${hit.label}:${hit.title}`);
    expect(labels).toContain('Problem:Two Sum');
    expect(labels).toContain('Memory room:Two Pointers Hall');
    expect(labels).toContain('Dojo game:Pointer Dash');
    // The tech-skills pull is down and plans need sign-in: neither throws.
    expect(hits.find((hit) => hit.label === 'Tech skill')).toBeUndefined();
    const room = hits.find((hit) => hit.label === 'Memory room')!;
    expect(presetForEntityRef(room.ref)).toMatchObject({
      kind: 'room',
      referenceId: 'two-pointers',
      palaceId: 'algorithms-house',
    });
  });

  it('finds articles and courses by title words', async () => {
    expect((await searchAppEntities('loci')).some((hit) => hit.label === 'Article')).toBe(false);
    const hits = await searchAppEntities('loci', 16, { includeArticles: true });
    expect(hits[0]).toMatchObject({ label: 'Article', id: 'loci-method' });
    const courses = await searchAppEntities('arr');
    expect(courses.map((hit) => hit.label)).toEqual(expect.arrayContaining(['Course', 'Lesson']));
  });
});
