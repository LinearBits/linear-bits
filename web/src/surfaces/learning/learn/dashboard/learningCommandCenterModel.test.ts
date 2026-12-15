import { describe, expect, it, vi } from 'vitest';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import {
  buildRunQueueLegs,
  buildRunQueueSteps,
  censusLine,
  coachBriefText,
  featuredCourseJourneys,
  firstOpenMission,
  primaryCtaLabel,
  recommendationEvent,
  visibleMissions,
  type RunQueueInput,
} from './learningCommandCenterModel';
import type { LearningMission, TopicJourney } from './learningInsights';

const item = (id: string, extra: Partial<Item> = {}) =>
  ({ id, title: `Title ${id}`, skillIds: ['s'], contentVersion: 'v1', ...extra }) as Item;

const items = new Map(['a', 'b', 'c'].map((id) => [id, item(id)]));
const catalog = {
  getItem: (id: string) => items.get(id),
  courses: [],
} as unknown as Catalog;

const mission = (id: LearningMission['id'], itemId?: string): LearningMission =>
  ({
    id,
    eyebrow: id,
    title: `Mission ${id}`,
    detail: `Detail ${id}`,
    minutes: 10,
    ...(itemId ? { itemId } : {}),
  }) as LearningMission;

describe('visibleMissions', () => {
  const missions = [mission('review', 'a'), mission('repair', 'b')];

  it('vacates the review slot when review is locked', () => {
    expect(visibleMissions(missions, catalog, null, false).map((m) => m.id)).toEqual(['repair']);
  });

  it('turns the review slot into the active run', () => {
    const [review, repair] = visibleMissions(
      missions,
      catalog,
      { total: 3, done: 2, currentId: 'c' } as never,
      true,
    );
    expect(review).toMatchObject({
      title: 'Continue review · 1 card left',
      detail: 'Next up: Title c',
      itemId: 'c',
    });
    expect(repair).toBe(missions[1]);
  });
});

describe('censusLine', () => {
  it('drops empty clauses', () => {
    expect(censusLine(['', 'Level 2', '', '3 notes'])).toBe('Level 2 · 3 notes');
  });
});

describe('primaryCtaLabel', () => {
  const base = {
    lockHold: null,
    locked: false,
    recommended: false,
    variant: 'control',
    continuesReview: false,
  } as const;

  it('puts the billing hold ahead of everything else', () => {
    expect(primaryCtaLabel({ ...base, lockHold: 'pending', locked: true })).toBe(
      'Checking your plan…',
    );
    expect(primaryCtaLabel({ ...base, lockHold: 'unconfirmed' })).toBe(
      'Plan could not be confirmed',
    );
  });

  it('names a locked target, then the experiment copy, then the mission', () => {
    expect(primaryCtaLabel({ ...base, locked: true, recommended: true })).toBe('Unlock to start');
    expect(primaryCtaLabel({ ...base, recommended: true, variant: 'focused' })).toBe(
      'Start focused practice',
    );
    expect(primaryCtaLabel({ ...base, recommended: true })).toBe('Start recommended');
    expect(primaryCtaLabel({ ...base, continuesReview: true })).toBe('Continue review');
    expect(primaryCtaLabel(base)).toBe('Start today’s focus');
  });
});

describe('firstOpenMission', () => {
  it('prefers an open item, then an itemless mission, then the first', () => {
    const missions = [mission('review', 'a'), mission('repair'), mission('advance', 'b')];
    expect(firstOpenMission(missions, (id) => id === 'a')?.id).toBe('advance');
    expect(firstOpenMission(missions, () => true)?.id).toBe('repair');
    expect(firstOpenMission([mission('review', 'a')], () => true)?.id).toBe('review');
  });
});

describe('coachBriefText', () => {
  it('numbers the agenda and lists the missions', () => {
    const text = coachBriefText(
      {
        scopeLabel: 'Core',
        phase: { id: 'explore', label: 'Explore', guidance: '' },
        coachBrief: 'Brief',
        coachAgenda: ['one', 'two'],
      },
      [mission('repair', 'b')],
    );
    expect(text).toBe(
      'My Learning 1:1 brief\nPath: Core\nPhase: Explore\n\nBrief\n\nAgenda\n1. one\n2. two\n\nToday\n- Mission repair (10 min)',
    );
  });
});

describe('featuredCourseJourneys', () => {
  it('counts only non-reference items of micro-coding courses', () => {
    const courseCatalog = {
      courses: [
        {
          id: 'golang-tiny',
          title: 'Go',
          topics: [
            { items: [item('a'), item('b', { curriculumRole: 'reference' })] },
            { items: [item('c')] },
          ],
        },
      ],
    } as unknown as Catalog;
    expect(featuredCourseJourneys(courseCatalog, (entry) => entry.id === 'a')).toEqual([
      { id: 'golang-tiny', title: 'Go', completed: 1, total: 2, nextItemId: 'c' },
    ]);
  });

  it('leaves out courses that are not micro-coding courses', () => {
    const courseCatalog = {
      courses: [
        {
          id: 'not-a-micro-course',
          title: 'Other',
          topics: [{ items: [item('a')] }],
        },
      ],
    } as unknown as Catalog;
    expect(featuredCourseJourneys(courseCatalog, () => false)).toEqual([]);
  });
});

describe('recommendationEvent', () => {
  it('builds the queue payload for a hero action', () => {
    expect(recommendationEvent(item('a'), { id: 'r1', policyVersion: 'p1' }, 'started')).toEqual({
      itemId: 'a',
      skillIds: ['s'],
      source: 'recommendation',
      contentVersion: 'v1',
      correct: false,
      recommendationId: 'r1',
      recommendationAction: 'started',
      policyVersion: 'p1',
    });
  });
});

describe('buildRunQueueSteps', () => {
  const input = (overrides: Partial<RunQueueInput> = {}): RunQueueInput => ({
    catalog,
    lastItem: undefined,
    daily: { itemId: undefined, streak: 0, completedToday: false },
    dailyItem: undefined,
    withheldDailyItem: undefined,
    missions: [],
    dueCount: 0,
    activeReview: null,
    reviewAllowed: true,
    lockHold: null,
    isPracticeBlocked: () => false,
    isCompleted: () => false,
    guideFor: () => undefined,
    onOpenProblem: vi.fn(),
    onOpenDaily: vi.fn(),
    onStartMission: vi.fn(),
    onRefreshPlan: vi.fn(),
    ...overrides,
  });

  it('always deals the daily step, locked when there is nothing to open', () => {
    const [daily] = buildRunQueueSteps(input());
    expect(daily).toMatchObject({
      id: 'daily',
      title: 'No challenge available yet',
      locked: true,
      cta: null,
    });
  });

  it('skips a paywalled resume item', () => {
    const steps = buildRunQueueSteps(
      input({ lastItem: item('a'), isPracticeBlocked: (id) => id === 'a' }),
    );
    expect(steps.map((step) => step.id)).toEqual(['daily']);
  });

  it('opens a dealt daily challenge through the daily handler', () => {
    const onOpenDaily = vi.fn();
    const [daily] = buildRunQueueSteps(
      input({
        daily: { itemId: 'b', streak: 2, completedToday: true },
        dailyItem: item('b'),
        onOpenDaily,
      }),
    );
    expect(daily).toMatchObject({ detail: '2 days in a row.', done: true });
    expect(daily?.locked).toBeUndefined();
    daily?.cta?.onClick();
    expect(onOpenDaily).toHaveBeenCalledWith('b');
  });

  it('offers a withheld challenge as an unlock, or a re-check while the plan is unread', () => {
    const onOpenProblem = vi.fn();
    const [unlock] = buildRunQueueSteps(input({ withheldDailyItem: item('c'), onOpenProblem }));
    expect(unlock).toMatchObject({ itemId: 'c', title: 'Title c', locked: true });
    unlock?.cta?.onClick();
    expect(onOpenProblem).toHaveBeenCalledWith('c');

    const onRefreshPlan = vi.fn();
    const [recheck] = buildRunQueueSteps(
      input({ withheldDailyItem: item('c'), lockHold: 'unconfirmed', onRefreshPlan }),
    );
    expect(recheck?.cta?.label).toBe('Check again');
    expect(recheck?.detail).toBe('We could not confirm your plan just now. Nothing was charged.');
    recheck?.cta?.onClick();
    expect(onRefreshPlan).toHaveBeenCalledTimes(1);
  });

  it('marks review done on an empty queue, but a stand-in by its item', () => {
    const [, review] = buildRunQueueSteps(input({ missions: [mission('review')] }));
    expect(review).toMatchObject({ id: 'mission-review', done: true, locked: true, cta: null });

    const [, standIn] = buildRunQueueSteps(input({ missions: [mission('review', 'a')] }));
    expect(standIn?.done).toBeUndefined();
  });
});

describe('buildRunQueueLegs', () => {
  const topic = (id: string, completed: number, nextItemId: string | null = null) =>
    ({ id, title: id, total: 2, completed, nextItemId, nextItemTitle: null }) as TopicJourney;

  it('takes the first unfinished topic and a different unfinished course', () => {
    const legs = buildRunQueueLegs({
      topicJourneys: [topic('done', 2), topic('t1', 1, 'a')],
      courses: [
        { id: 't1', title: 't1', completed: 0, total: 2 },
        { id: 'c1', title: 'c1', completed: 0, total: 2, nextItemId: 'b' },
      ],
      isPracticeBlocked: (id) => id === 'b',
      onOpenProblem: vi.fn(),
      onEnterMap: vi.fn(),
    });
    expect(legs.map((leg) => [leg.id, leg.kind, Boolean(leg.onContinue)])).toEqual([
      ['t1', 'topic', true],
      ['c1', 'course', false],
    ]);
  });
});
