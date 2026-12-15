import { describe, expect, it } from 'vitest';
import type { BrowseCategory, BrowseTrack } from '@/content/taxonomy';
import type { Course, Item } from '@/content/types';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import {
  assignHomeTracks,
  buildCourseShelves,
  filterShelves,
  formatMinutes,
  pickContinueCourse,
  primaryStep,
  summarizeCourse,
  summarizeTrack,
  type CourseSummary,
} from './coursesDashboardModel';

function item(id: string, kind: Item['kind'], extra: Partial<Item> = {}): Item {
  return {
    id,
    kind,
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'c',
    topicId: 't1',
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
    ...extra,
  };
}

function course(id: string, items: Item[], title = id): Course {
  return {
    id,
    title,
    summary: `${title} summary`,
    topics: [
      {
        id: 't1',
        title: 'Basics',
        courseId: id,
        items: items.map((i) => ({ ...i, courseId: id })),
      },
    ],
  };
}

function inputs(done: string[] = [], extra: Partial<GraphInputs> = {}): GraphInputs {
  const set = new Set(done);
  return {
    isComplete: (id) => set.has(id),
    isMastered: () => false,
    attempted: (id) => set.has(id),
    reviewDue: () => false,
    proficiency: () => 0,
    unlocked: () => true,
    lockVerdict: () => ({ locked: false }),
    ...extra,
  };
}

describe('summarizeCourse', () => {
  const arrays = course('arrays', [
    item('a-read', 'reading', { estimatedMinutes: 6 }),
    item('a-p1', 'problem', { estimatedMinutes: 15 }),
    item('a-p2', 'problem', { curriculumRole: 'practice', requiredForCompletion: false }),
    item('a-quiz', 'quiz', { estimatedMinutes: 8 }),
  ]);

  it('tallies material by Learn, Practice and Check and points at the next step', () => {
    const summary = summarizeCourse(arrays, inputs(['a-read']));
    expect(summary.materials).toEqual({
      learn: { total: 1, done: 1 },
      practice: { total: 2, done: 0 },
      check: { total: 1, done: 0 },
    });
    expect(summary.requiredTotal).toBe(3);
    expect(summary.requiredDone).toBe(1);
    expect(summary.state).toBe('in-progress');
    expect(summary.minutesLeft).toBe(23);
    expect(summary.next).toMatchObject({ id: 'a-p1', kind: 'problem', sectionTitle: 'Basics' });
    expect(summary.format).toBe('practice');
  });

  it('marks a course complete only when every required step is done', () => {
    expect(summarizeCourse(arrays, inputs(['a-read', 'a-p1', 'a-quiz'])).state).toBe('completed');
    expect(summarizeCourse(arrays, inputs()).state).toBe('not-started');
  });

  it('puts review work ahead of completion and points Review at the due item', () => {
    const due = inputs(['a-read', 'a-p1', 'a-quiz'], { reviewDue: (id) => id === 'a-p1' });
    const summary = summarizeCourse(arrays, due);
    expect(summary.state).toBe('review-due');
    expect(summary.reviewDue).toBe(1);
    expect(summary.next).toBeNull();
    expect(summary.review).toMatchObject({ id: 'a-p1' });
    expect(primaryStep(summary)?.id).toBe('a-p1');
  });

  it('takes the latest lesson read or checkpoint pass as last activity', () => {
    const summary = summarizeCourse(arrays, {
      ...inputs(),
      lastActivity: (id) => ({ 'a-read': 40, 'a-quiz': 90 })[id],
    });
    expect(summary.lastActivity).toBe(90);
  });

  it('calls a lesson-led course guided', () => {
    const go = course('go', [item('g1', 'reading'), item('g2', 'reading'), item('g3', 'quiz')]);
    expect(summarizeCourse(go, inputs()).format).toBe('guided');
  });
});

describe('course shelves', () => {
  const courses = [
    course('arrays', [item('a1', 'problem')]),
    course('trees', [item('t1', 'problem')], 'Trees'),
    course('graphs', [item('g1', 'problem')]),
    course('golang-tiny', [item('go1', 'reading')]),
    course('pointer-class', [item('pc1', 'reading')]),
  ];
  const categories: BrowseCategory[] = [
    { id: 'arrays', title: 'Arrays', sources: [{ courseId: 'arrays' }] },
    { id: 'trees', title: 'Trees', sources: [{ courseId: 'trees' }] },
    { id: 'graphs', title: 'Graphs', sources: [{ courseId: 'graphs' }] },
    // An Algorithms category that borrows a section of the Arrays course.
    { id: 'sliding-window', title: 'Sliding', sources: [{ courseId: 'arrays', topicIds: ['t1'] }] },
    { id: 'go-basics', title: 'Go basics', sources: [{ courseId: 'golang-tiny' }] },
  ];
  const tracks: BrowseTrack[] = [
    {
      id: 'algorithms',
      title: 'Algorithms',
      summary: '',
      icon: 'Network',
      categoryIds: ['sliding-window', 'graphs'],
    },
    {
      id: 'data-structures',
      title: 'Data Structures',
      summary: '',
      icon: 'ListTree',
      categoryIds: ['arrays', 'trees'],
    },
    {
      id: 'golang-tiny',
      title: 'Go (Micro)',
      summary: '',
      icon: 'Braces',
      categoryIds: ['go-basics'],
    },
  ];

  it('homes a course in the track whose category is named after it', () => {
    const home = assignHomeTracks(courses, tracks, categories);
    expect(home.get('arrays')).toBe('data-structures');
    expect(home.get('graphs')).toBe('algorithms');
    expect(home.get('golang-tiny')).toBe('golang-tiny');
    expect(home.has('pointer-class')).toBe(false);
  });

  it('makes each track a course of topics, grouped by sidebar section', () => {
    const summaries = courses.map((c) => summarizeCourse(c, inputs()));
    const shelves = buildCourseShelves(
      summaries,
      tracks,
      categories,
      courses,
      new Map([['golang-tiny', 'Programming languages']]),
    );
    expect(shelves.map((s) => s.label)).toEqual([
      'Interview prep',
      'Programming languages',
      'More courses',
    ]);
    const prep = shelves[0]?.courses ?? [];
    expect(prep.map((c) => [c.id, c.topics?.map((t) => t.id), c.openId])).toEqual([
      // A one-topic course opens straight into its topic.
      ['algorithms', ['graphs'], 'graphs'],
      ['data-structures', ['arrays', 'trees'], 'data-structures'],
    ]);
    expect(prep[1]?.sections).toBe(2);
    // A catalog course no track claims stands as its own course.
    expect(shelves[2]?.courses.map((c) => [c.id, c.topics])).toEqual([
      ['pointer-class', undefined],
    ]);
  });

  it('filters courses by text (including topic titles), state and format', () => {
    const summaries = courses.map((c) => summarizeCourse(c, inputs(['g1'])));
    const shelves = buildCourseShelves(summaries, tracks, categories, courses);
    const ids = (q: Parameters<typeof filterShelves>[1]) =>
      filterShelves(shelves, q, 'path').flatMap((s) => s.courses.map((c) => c.id));
    expect(ids({ text: 'GRAPH', state: 'all', format: 'all' })).toEqual(['algorithms']);
    expect(ids({ text: 'trees', state: 'all', format: 'all' })).toEqual(['data-structures']);
    expect(ids({ text: '', state: 'completed', format: 'all' })).toEqual(['algorithms']);
    expect(ids({ text: '', state: 'all', format: 'guided' })).toEqual([
      'golang-tiny',
      'pointer-class',
    ]);
    expect(
      filterShelves(shelves, { text: 'nothing', state: 'all', format: 'all' }, 'path'),
    ).toEqual([]);
  });
});

describe('summarizeTrack', () => {
  const arrays = course(
    'arrays',
    [item('a1', 'reading', { estimatedMinutes: 5 }), item('a2', 'problem')],
    'Arrays',
  );
  const trees = course('trees', [item('t1', 'reading'), item('t2', 'quiz')], 'Trees');

  it('sums its topics and resumes the topic studied most recently', () => {
    const track = summarizeTrack(
      { id: 'data-structures', title: 'Data Structures', summary: 'Core structures.' },
      [
        summarizeCourse(arrays, {
          ...inputs(['a1']),
          lastActivity: (id) => (id === 'a1' ? 10 : undefined),
        }),
        summarizeCourse(trees, {
          ...inputs(['t1']),
          lastActivity: (id) => (id === 't1' ? 20 : undefined),
        }),
      ],
    );
    expect(track.state).toBe('in-progress');
    expect(track.requiredDone).toBe(2);
    expect(track.requiredTotal).toBe(4);
    expect(track.materials.learn).toEqual({ total: 2, done: 2 });
    expect(track.sections).toBe(2);
    expect(track.lastActivity).toBe(20);
    expect(track.next).toMatchObject({
      id: 't2',
      courseId: 'trees',
      sectionTitle: 'Trees · Basics',
    });
    expect(track.openId).toBe('data-structures');
  });

  it('does not let an extra-practice topic hold a finished course at In progress', () => {
    const extras = course('extras', [
      item('x1', 'problem', { curriculumRole: 'practice', requiredForCompletion: false }),
    ]);
    const done = inputs(['a1', 'a2', 'x1']);
    const track = summarizeTrack({ id: 'ds', title: 'DS' }, [
      summarizeCourse(arrays, done),
      summarizeCourse(extras, done),
    ]);
    expect(track.progress).toBe(1);
    expect(track.state).toBe('completed');
  });

  it('is complete only when every topic is, and surfaces any due review', () => {
    const done = inputs(['a1', 'a2', 't1', 't2']);
    const allDone = summarizeTrack({ id: 'ds', title: 'DS' }, [
      summarizeCourse(arrays, done),
      summarizeCourse(trees, done),
    ]);
    expect(allDone.state).toBe('completed');
    const due = { ...done, reviewDue: (id: string) => id === 't2' };
    const review = summarizeTrack({ id: 'ds', title: 'DS' }, [
      summarizeCourse(arrays, due),
      summarizeCourse(trees, due),
    ]);
    expect(review.state).toBe('review-due');
    expect(primaryStep(review)).toMatchObject({ id: 't2', courseId: 'trees' });
  });
});

describe('pickContinueCourse', () => {
  const summary = (id: string, extra: Partial<CourseSummary>): CourseSummary => ({
    id,
    title: id,
    summary: '',
    state: 'not-started',
    format: 'practice',
    progress: 0,
    requiredDone: 0,
    requiredTotal: 2,
    materials: {
      learn: { total: 0, done: 0 },
      practice: { total: 2, done: 0 },
      check: { total: 0, done: 0 },
    },
    sections: 1,
    minutesLeft: 0,
    reviewDue: 0,
    next: { id: `${id}-next`, title: 'Next', kind: 'problem', courseId: id, sectionTitle: '' },
    review: null,
    lastActivity: 0,
    openId: id,
    ...extra,
  });

  it('resumes the most recently studied open course', () => {
    const list = [
      summary('a', { state: 'in-progress', lastActivity: 10 }),
      summary('b', { state: 'in-progress', lastActivity: 30 }),
      summary('c', { state: 'completed', lastActivity: 99, next: null }),
    ];
    expect(pickContinueCourse(list, null, [])?.id).toBe('b');
  });

  it('falls back to the course holding the global next step', () => {
    const list = [summary('a', {}), summary('b', {})];
    const owner = course('b', [item('x', 'problem')]);
    expect(pickContinueCourse(list, 'x', [owner])?.id).toBe('b');
    expect(pickContinueCourse(list, null, [])?.id).toBe('a');
  });

  it('resumes a finished course whose only open work is a due review', () => {
    const review = {
      id: 'r1',
      title: 'Due',
      kind: 'problem' as const,
      courseId: 'a',
      sectionTitle: '',
    };
    const list = [summary('a', { state: 'review-due', next: null, review, lastActivity: 5 })];
    expect(pickContinueCourse(list, null, [])?.id).toBe('a');
  });

  it('returns nothing when every course is done', () => {
    expect(
      pickContinueCourse([summary('a', { state: 'completed', next: null })], null, []),
    ).toBeNull();
  });
});

describe('formatMinutes', () => {
  it('rounds authored estimates to readable durations', () => {
    expect(formatMinutes(3)).toBe('5 min');
    expect(formatMinutes(44)).toBe('45 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(152)).toBe('2 h 30 min');
  });
});
