import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { Item } from '@/content/types';
import type { Palace } from '@linearbits/rooms-3d/rooms';
import {
  describeRoom,
  findLocus,
  loadRoomPalaces,
  cachedRoomPalaces,
  practiceProblemFor,
  problemRoomPreset,
  quizOptions,
  resetRoomPalacesForTests,
  roomHref,
  roomQuizIntent,
  sceneForProblem,
  wantsPalaceData,
} from './ideaRoomNode';
import type { IdeaNote } from './ideaBoardDocument';

vi.mock('@linearbits/rooms-3d/rooms', () => ({
  PALACES: [{ id: 'lazy', name: 'Lazy', rooms: [] }],
}));

function room(id: string, title: string, order: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    title,
    order,
    room: `Room ${order}`,
    floor: 'Ground floor',
    anchor: `${title} anchor`,
    recallCue: `${title} cue`,
    ...extra,
  };
}

const PALACES = [
  {
    id: 'algorithms-house',
    name: 'Algorithms House',
    rooms: [
      room('two-pointers', 'Two Pointers', 1),
      room('sliding-window', 'Sliding Window', 2),
      room('prefix-sum', 'Prefix Sum', 3),
    ],
  },
  {
    id: 'big-o-city',
    name: 'Big O City',
    rooms: [room('city-kids-pd', 'Two Pointers', 1), room('city-clock-tower', 'Clock Tower', 2)],
  },
  {
    id: 'algorithms-quest',
    name: 'Algorithms Quest',
    rooms: [
      room('q-sliding-window', 'Sliding Window', 1, { scene: { sourceId: 'sliding-window' } }),
    ],
  },
] as unknown as readonly Palace[];

function note(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'room-1',
    title: 'Room',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'mint',
    kind: 'room',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'me',
    createdAt: 0,
    ...overrides,
  };
}

function problem(id: string, overrides: Partial<Item> = {}): Item {
  return {
    id,
    kind: 'problem',
    title: id,
    tags: [],
    courseId: 'none',
    topicId: 'none',
    ...overrides,
  } as Item;
}

afterEach(() => resetRoomPalacesForTests());

describe('sceneForProblem / problemRoomPreset', () => {
  it('maps a problem to its section, course, then a technique tag before a structure tag', () => {
    expect(
      sceneForProblem({ topicId: 'sliding-window', courseId: 'arrays', tags: ['array'] }),
    ).toBe('sliding-window');
    expect(sceneForProblem({ topicId: 'x', courseId: 'prep-binary-search', tags: [] })).toBe(
      'binary-search',
    );
    expect(sceneForProblem({ topicId: 'x', courseId: 'y', tags: ['array', 'Two Pointers'] })).toBe(
      'two-pointers',
    );
    expect(sceneForProblem({ topicId: 'x', courseId: 'y', tags: ['array', 'misc'] })).toBe('array');
    expect(sceneForProblem({ topicId: 'x', courseId: 'y', tags: ['misc'] })).toBeNull();
  });

  it('prefers the approved problem painting, else the pattern hall in its palace', () => {
    expect(problemRoomPreset('two-sum-sorted', undefined, 'Two Sum II')).toEqual({
      kind: 'room',
      title: 'Two Sum II room',
      referenceId: 'two-sum-sorted',
      color: 'mint',
    });
    expect(problemRoomPreset('p', problem('p', { tags: ['hash-map'] }), 'P')).toEqual({
      kind: 'room',
      title: 'Hash Map Cloakroom',
      referenceId: 'hash-map',
      palaceId: 'algorithms-house',
      color: 'mint',
    });
    expect(problemRoomPreset('p', problem('p'), 'P')).toBeNull();
    expect(problemRoomPreset('', undefined, 'P')).toBeNull();
  });
});

describe('palace loci', () => {
  it('loads the Rooms Studio palaces once, on demand', async () => {
    const runtime = createTestRuntime();
    expect(cachedRoomPalaces(runtime)).toBeNull();
    await loadRoomPalaces(runtime);
    expect(cachedRoomPalaces(runtime)?.[0]?.id).toBe('lazy');
  });

  it('only wants palace data for palace rooms and pattern scenes', () => {
    expect(wantsPalaceData(note({ referenceId: 'two-pointers' }))).toBe(true);
    expect(wantsPalaceData(note({ referenceId: 'city-kids-pd', palaceId: 'big-o-city' }))).toBe(
      true,
    );
    expect(wantsPalaceData(note({ referenceId: 'two-sum-sorted' }))).toBe(false);
    expect(wantsPalaceData(note({ referenceId: 'some-problem' }))).toBe(false);
  });

  it('finds the locus by palace room id, by scene id, and maps sibling palaces to a scene', () => {
    const house = findLocus(
      PALACES,
      note({ referenceId: 'prefix-sum', palaceId: 'algorithms-house' }),
    );
    expect(house).toMatchObject({
      palaceName: 'Algorithms House',
      index: 3,
      total: 3,
      sceneId: 'prefix-sum',
    });
    expect(findLocus(PALACES, note({ referenceId: 'two-pointers' }))?.palaceId).toBe(
      'algorithms-house',
    );
    expect(
      findLocus(PALACES, note({ referenceId: 'city-kids-pd', palaceId: 'big-o-city' }))?.sceneId,
    ).toBe('two-pointers');
    expect(
      findLocus(PALACES, note({ referenceId: 'city-clock-tower', palaceId: 'big-o-city' }))
        ?.sceneId,
    ).toBeNull();
    expect(
      findLocus(PALACES, note({ referenceId: 'q-sliding-window', palaceId: 'algorithms-quest' }))
        ?.sceneId,
    ).toBe('sliding-window');
    expect(
      findLocus(PALACES, note({ referenceId: 'nowhere', palaceId: 'algorithms-house' })),
    ).toBeNull();
    expect(findLocus(null, note({ referenceId: 'two-pointers' }))).toBeNull();
  });
});

describe('describeRoom', () => {
  it('describes an approved problem room with its own art and cue', () => {
    const view = describeRoom(note({ referenceId: 'two-sum-sorted' }), null, undefined);
    expect(view).toMatchObject({
      source: 'problem',
      palaceName: 'Problem room',
      cue: 'sum too big, right steps in',
      problemId: 'two-sum-sorted',
    });
    expect(view.art).toContain('two-sum-sorted');
  });

  it('describes a palace locus with real place, stop and cue', () => {
    const ref = note({ referenceId: 'two-pointers', palaceId: 'algorithms-house' });
    const view = describeRoom(ref, findLocus(PALACES, ref), undefined);
    expect(view).toMatchObject({
      source: 'locus',
      sceneId: 'two-pointers',
      palaceName: 'Algorithms House',
      where: 'Room 1 · Ground floor',
      stop: 'Locus 1 of 3',
      cue: 'Two Pointers cue',
      anchor: 'Two Pointers anchor',
    });
    expect(view.art).toContain('two-pointers');
  });

  it('falls back to the scene registry before the palaces load, and never invents a cue', () => {
    const view = describeRoom(note({ referenceId: 'stack' }), null, undefined);
    expect(view).toMatchObject({
      source: 'scene',
      sceneId: 'stack',
      palaceName: 'Data Structures Cabin',
    });
    expect(view.cue).toBeNull();
    expect(view.blurb).toBeTruthy();
    expect(describeRoom(note({ referenceId: 'mystery' }), null, undefined)).toMatchObject({
      source: 'none',
      art: null,
      cue: null,
    });
  });

  it('treats a non-approved catalog problem as a room on its pattern hall', () => {
    const view = describeRoom(note({ referenceId: 'p1' }), null, () =>
      problem('p1', { topicId: 'sliding-window' }),
    );
    // A palace room is never read as a catalog problem.
    const getItem = vi.fn(() => problem('p1'));
    describeRoom(note({ referenceId: 'city-kids-pd', palaceId: 'big-o-city' }), null, getItem);
    expect(getItem).not.toHaveBeenCalled();
    expect(view).toMatchObject({ source: 'problem', sceneId: 'sliding-window', problemId: 'p1' });
  });
});

describe('links and practice', () => {
  it('builds the room link: studio chamber, pattern palace, or the problem room page', () => {
    const studio = roomHref(
      note({ referenceId: 'city-kids-pd', palaceId: 'big-o-city' }),
      describeRoom(note({ referenceId: 'city-kids-pd', palaceId: 'big-o-city' }), null, undefined),
    );
    expect(studio).toContain('/learn/memory/worlds/big-o-city');
    expect(studio).toContain('chamber=city-kids-pd');
    const scene = note({ referenceId: 'two-pointers' });
    expect(roomHref(scene, describeRoom(scene, null, undefined))).toBe(
      '/learn/memory/worlds/algorithms-house?chamber=two-pointers',
    );
    const own = note({ referenceId: 'two-sum-sorted' });
    expect(roomHref(own, describeRoom(own, null, undefined))).toContain('two-sum-sorted');
    const none = note({ referenceId: 'mystery' });
    expect(roomHref(none, describeRoom(none, null, undefined))).toBeNull();
  });

  it('leaves only the problem room page once the Rooms Studio is off', () => {
    const palace = note({ referenceId: 'city-kids-pd', palaceId: 'big-o-city' });
    expect(roomHref(palace, describeRoom(palace, null, undefined), false)).toBeNull();
    const scene = note({ referenceId: 'two-pointers' });
    expect(roomHref(scene, describeRoom(scene, null, undefined), false)).toBeNull();
    const own = note({ referenceId: 'two-sum-sorted' });
    expect(roomHref(own, describeRoom(own, null, undefined), false)).toContain('two-sum-sorted');
  });

  it('finds a practice problem: the room’s own problem, a same-id item, then the free set', () => {
    const items: Record<string, Item> = {
      'two-sum-sorted': problem('two-sum-sorted', { topicId: 'searching', tags: ['two-pointers'] }),
      'binary-search': problem('binary-search'),
    };
    const catalog = {
      getItem: (id: string) => items[id],
      getTopic: () => undefined,
      getCourse: () => undefined,
    };
    const own = describeRoom(note({ referenceId: 'two-sum-sorted' }), null, undefined);
    expect(practiceProblemFor(own, catalog)?.id).toBe('two-sum-sorted');
    const same = describeRoom(note({ referenceId: 'binary-search' }), null, undefined);
    expect(practiceProblemFor(same, catalog)?.id).toBe('binary-search');
    const pattern = describeRoom(note({ referenceId: 'two-pointers' }), null, undefined);
    expect(practiceProblemFor(pattern, catalog)?.id).toBe('two-sum-sorted');
    const none = describeRoom(note({ referenceId: 'heap' }), null, undefined);
    expect(practiceProblemFor(none, catalog)).toBeNull();
  });
});

describe('room quiz', () => {
  it('keeps the right answer among unique, clipped, stable options', () => {
    const options = quizOptions('Right', ['A', 'B', 'B', 'C', 'D', 'Right', 'x'.repeat(80)], 11);
    expect(options).toHaveLength(4);
    expect(options).toContain('Right');
    expect(new Set(options).size).toBe(4);
    expect(options.every((option) => option.length <= 60)).toBe(true);
    expect(quizOptions('Right', ['A', 'B', 'C', 'D'], 11)).toEqual(
      quizOptions('Right', ['A', 'B', 'C', 'D'], 11),
    );
    expect(quizOptions('Only', [], 3)).toEqual(['Only']);
  });

  it('asks which room holds a real cue, which pattern a problem cue recalls, or for confidence', () => {
    const ref = note({ id: 'card', referenceId: 'sliding-window', palaceId: 'algorithms-house' });
    const locus = findLocus(PALACES, ref);
    const fromLocus = roomQuizIntent(ref, describeRoom(ref, locus, undefined), locus);
    expect(fromLocus).toMatchObject({ type: 'poll', kind: 'custom' });
    expect(fromLocus.type === 'poll' && fromLocus.question).toContain('Sliding Window cue');
    expect(fromLocus.type === 'poll' && fromLocus.options).toContain('Sliding Window');

    const own = note({ referenceId: 'two-sum-sorted' });
    const fromProblem = roomQuizIntent(own, describeRoom(own, null, undefined), null);
    expect(fromProblem.type === 'poll' && fromProblem.options).toContain('Opposing two pointers');

    const unknown = note({ referenceId: 'mystery', title: 'Attic' });
    expect(roomQuizIntent(unknown, describeRoom(unknown, null, undefined), null)).toEqual({
      type: 'poll',
      kind: 'confidence',
      question: 'How well can you walk Attic from memory?',
    });
  });
});
