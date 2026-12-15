import { describe, expect, it, vi } from 'vitest';
import { buildCatalog } from '@/content/catalog';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog as catalog } from '@/content/staticCatalog';
import type { Item } from '@/content/types';
import { itemUnlocked } from '@/content/unlock';
import { COMPANY_PLAN_TEMPLATES } from '@/surfaces/learning/learn/plans/data/companyPlanTemplates';
import {
  buildLearningInsights,
  daysUntilInterview,
  normalizeLearningProfile,
  preparationPhase,
} from './learningInsights';

// The interview date is a calendar day, so the countdown counts calendar days.
// The day the clocks go back is 25 hours long: two local midnights a week apart
// are 169 hours apart, and rounding that up read an eighth day.
describe('interview countdown across a daylight-saving change', () => {
  const useZone = (zone: string) => {
    vi.stubEnv('TZ', zone);
    // Without the zone taking hold these would pass vacuously on UTC.
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
  };

  /** Noon on a calendar day in the current zone: well away from any midnight edge. */
  const noon = (isoDay: string) => {
    const [year = 0, month = 1, day = 1] = isoDay.split('-').map(Number);
    return new Date(year, month - 1, day, 12);
  };

  it.each([
    ['America/New_York', '2026-10-28', '2026-11-04', 'clocks go back on 2026-11-01'],
    ['Europe/London', '2026-10-21', '2026-10-28', 'clocks go back on 2026-10-25'],
    ['Australia/Sydney', '2026-04-01', '2026-04-08', 'clocks go back on 2026-04-05'],
    ['America/New_York', '2026-03-04', '2026-03-11', 'clocks go forward on 2026-03-08'],
    ['UTC', '2026-10-28', '2026-11-04', 'no change at all'],
  ])('in %s, %s to %s is 7 days (%s)', (zone, today, interview) => {
    useZone(zone);
    expect(daysUntilInterview(interview, noon(today))).toBe(7);
  });

  it('starts the interview sprint a week out, whichever way the clocks moved', () => {
    useZone('America/New_York');
    expect(preparationPhase('2026-11-04', noon('2026-10-28')).id).toBe('sprint');
    expect(preparationPhase('2026-11-04', noon('2026-10-27')).id).toBe('rehearsal');
  });

  it('is 0 on the day itself at any hour and negative the day after', () => {
    useZone('America/New_York');
    expect(daysUntilInterview('2026-11-01', new Date(2026, 10, 1, 0, 30))).toBe(0);
    expect(daysUntilInterview('2026-11-01', new Date(2026, 10, 1, 23, 59))).toBe(0);
    expect(daysUntilInterview('2026-11-01', new Date(2026, 10, 2, 0, 5))).toBe(-1);
  });

  it('still reads an impossible month as no date', () => {
    expect(daysUntilInterview('2026-13-01', noon('2026-10-28'))).toBeNull();
    expect(daysUntilInterview('2026-00-10', noon('2026-10-28'))).toBeNull();
  });
});

// Practice that counts toward a course: coverage and accuracy skip optional and
// reference problems, and the catalog does not promise to list one first.
const counted = catalog.items.filter(
  (item) => item.pluginId && item.requiredForCompletion && item.curriculumRole !== 'reference',
);

describe('learning insights', () => {
  it('creates a usable ordered mission from due recall, feedback, and unexplored material', () => {
    const [first, second] = counted as [Item, Item];
    const insights = buildLearningInsights({
      catalog,
      progress: {
        stats: {
          [first.id]: { attempts: 4, correct: 2, streak: 0, bestStreak: 2, mastered: false },
        },
        mistakes: [
          {
            id: 'm1',
            problemId: first.id,
            problemTitle: first.title,
            prompt: 'Explain the invariant',
            picked: 'x',
            answer: 'y',
          },
        ],
      },
      readings: { readings: {} },
      assessments: { results: {} },
      srs: { cards: { [second.id]: { problemId: second.id, due: 1, intervalDays: 1, reps: 1 } } },
      weekDone: 2,
      weeklyGoal: 5,
      now: 10,
    });
    expect(insights.missions.map((mission) => mission.itemId).slice(0, 2)).toEqual([
      second.id,
      first.id,
    ]);
    expect(new Set(insights.missions.map((mission) => mission.itemId)).size).toBe(
      insights.missions.length,
    );
    expect(insights.todayMinutes).toBeLessThanOrEqual(30);
    expect(insights.dueCount).toBe(1);
    expect(insights.accuracy).toBe(0.5);
    expect(insights.topicJourneys.some((topic) => topic.nextItemId)).toBe(true);
  });

  it('keeps learner profile data bounded and calculates interview windows by calendar day', () => {
    expect(
      normalizeLearningProfile({
        targetRole: 'Engineer',
        interviewDate: '2026-08-01',
        dailyMinutes: 7,
      }),
    ).toEqual({
      targetRole: 'Engineer',
      targetCompanyId: '',
      interviewDate: '2026-08-01',
      dailyMinutes: 10,
      roleFocus: 'general',
      experienceLevel: 'mid',
      goal: '',
      prepWindow: '',
      guideId: 'buffer',
      guideVoice: 'coach',
      learnerName: '',
      guideChips: true,
    });
    expect(normalizeLearningProfile({ targetCompanyId: 'facebook' }).targetCompanyId).toBe('meta');
    expect(normalizeLearningProfile({ targetCompanyId: 'acme' }).targetCompanyId).toBe('');
    expect(daysUntilInterview('2026-08-01', new Date('2026-07-31T18:00:00'))).toBe(1);
    expect(daysUntilInterview('not-a-date')).toBeNull();
  });

  it('keeps the onboarding answers only when they are known buckets', () => {
    const kept = normalizeLearningProfile({ goal: 'loop', prepWindow: 'sprint' });
    expect(kept.goal).toBe('loop');
    expect(kept.prepWindow).toBe('sprint');
    const dropped = normalizeLearningProfile({ goal: 'yolo', prepWindow: 42 });
    expect(dropped.goal).toBe('');
    expect(dropped.prepWindow).toBe('');
  });

  it("counts a focused learner's course whole, its lesson and checkpoint included", () => {
    const courseCatalog = buildCatalog([
      {
        id: 'strings',
        title: 'Strings',
        topics: [
          {
            id: 'strings-foundation',
            title: 'Foundation',
            items: [
              {
                id: 'strings-two-pointer-invariant',
                kind: 'reading',
                title: 'Two-pointer invariant',
                curriculumRole: 'core',
                requiredForCompletion: true,
              },
              {
                id: 'valid-palindrome-core',
                kind: 'problem',
                pluginId: 'prep-strings-is-palindrome',
                title: 'Valid palindrome',
                curriculumRole: 'practice',
                requiredForCompletion: true,
              },
            ],
          },
          {
            id: 'strings-assessment',
            title: 'Checkpoint',
            items: [
              {
                id: 'strings-checkpoint',
                kind: 'quiz',
                title: 'Strings checkpoint',
                curriculumRole: 'assessment',
                requiredForCompletion: true,
              },
            ],
          },
        ],
      },
      {
        id: 'dynamic-programming',
        title: 'Dynamic programming',
        topics: [
          {
            id: 'dp-core',
            title: 'Core',
            items: [
              {
                id: 'climbing-stairs-core',
                kind: 'problem',
                pluginId: 'prep-dp-climbing-stairs',
                title: 'Climbing stairs',
                curriculumRole: 'practice',
                requiredForCompletion: true,
              },
            ],
          },
        ],
      },
    ]);
    const solvedPalindrome = {
      attempts: 1,
      correct: 1,
      streak: 1,
      bestStreak: 1,
      mastered: false,
      runPassed: true,
      runPassedVersion: courseCatalog.getItem('valid-palindrome-core')!.contentVersion,
    };
    const common = {
      catalog: courseCatalog,
      progress: { stats: { 'valid-palindrome-core': solvedPalindrome }, mistakes: [] },
      readings: { readings: {} },
      assessments: { results: {} },
      srs: { cards: {} },
      weekDone: 0,
      weeklyGoal: 5,
    };
    const general = buildLearningInsights(common);
    const frontend = buildLearningInsights({
      ...common,
      profile: { roleFocus: 'frontend', experienceLevel: 'mid' },
    });
    const journey = (insights: typeof general, id: string) =>
      insights.topicJourneys.find((entry) => entry.id === id);

    // Lessons and checkpoints have no browse category; the course still owns
    // them, so solving its one problem is not finishing it.
    expect(journey(general, 'strings')).toMatchObject({ total: 3, completed: 1 });
    expect(journey(frontend, 'strings')).toMatchObject({ total: 3, completed: 1 });
    // A course with no problem in the blueprint stays out.
    expect(journey(general, 'dynamic-programming')).toBeDefined();
    expect(journey(frontend, 'dynamic-programming')).toBeUndefined();
  });

  it("begins a focused learner's day with the journey's next lesson, not an unrelated problem", () => {
    const courseCatalog = buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays',
        topics: [
          {
            id: 'searching',
            title: 'Searching',
            items: [
              {
                id: 'binary-search-core',
                kind: 'problem',
                pluginId: 'prep-arrays-binary-search',
                title: 'Binary search',
                curriculumRole: 'practice',
                requiredForCompletion: true,
              },
            ],
          },
        ],
      },
      {
        id: 'strings',
        title: 'Strings',
        topics: [
          {
            id: 'strings-foundation',
            title: 'Foundation',
            items: [
              {
                id: 'strings-two-pointer-invariant',
                kind: 'reading',
                title: 'Two-pointer invariant',
                curriculumRole: 'core',
                requiredForCompletion: true,
              },
              {
                id: 'strings-normalization',
                kind: 'reading',
                title: 'Normalizing characters',
                curriculumRole: 'core',
                requiredForCompletion: true,
                prereqs: ['strings-two-pointer-invariant'],
              },
              {
                id: 'valid-palindrome-core',
                kind: 'problem',
                pluginId: 'prep-strings-is-palindrome',
                title: 'Valid palindrome',
                curriculumRole: 'practice',
                requiredForCompletion: true,
                prereqs: ['strings-normalization'],
              },
            ],
          },
        ],
      },
    ]);
    const insights = buildLearningInsights({
      catalog: courseCatalog,
      progress: { stats: {}, mistakes: [] },
      readings: { readings: { 'strings-two-pointer-invariant': Date.now() } },
      assessments: { results: {} },
      srs: { cards: {} },
      weekDone: 0,
      weeklyGoal: 5,
      profile: { roleFocus: 'frontend', experienceLevel: 'mid', dailyMinutes: 240 },
    });

    // Strings is under way, so it leads, and its next step is a lesson that
    // per-item scoping cannot see.
    expect(insights.topicJourneys[0]).toMatchObject({
      id: 'strings',
      nextItemId: 'strings-normalization',
    });
    const review = insights.missions.find((mission) => mission.id === 'review');
    expect(review?.itemId).toBe('strings-normalization');
    expect(review?.title).toBe('Begin with Normalizing characters');
  });

  it('scopes readiness to the interview blueprint and changes the preparation phase over time', () => {
    const common = {
      catalog,
      progress: { stats: {}, mistakes: [] },
      readings: { readings: {} },
      assessments: { results: {} },
      srs: { cards: {} },
      weekDone: 0,
      weeklyGoal: 5,
      now: new Date('2026-07-15T12:00:00').getTime(),
    };
    const general = buildLearningInsights(common);
    const data = buildLearningInsights({
      ...common,
      profile: {
        targetRole: 'Data engineer',
        interviewDate: '2026-07-20',
        dailyMinutes: 10,
        roleFocus: 'data',
        experienceLevel: 'mid',
      },
    });

    expect(data.totalCount).toBeLessThan(general.totalCount);
    expect(data.scopeLabel).toContain('Data and ML engineering');
    expect(data.phase.id).toBe('sprint');
    expect(data.todayMinutes).toBeLessThanOrEqual(10);
    expect(preparationPhase('2026-09-15', new Date('2026-07-15')).id).toBe('foundation');
  });

  it('keeps completion coverage separate from delayed-review mastery', () => {
    const item = counted[0]!;
    const insights = buildLearningInsights({
      catalog,
      progress: {
        stats: {
          [item.id]: {
            attempts: 1,
            correct: 1,
            streak: 1,
            bestStreak: 1,
            mastered: false,
            runPassed: true,
            runPassedVersion: item.contentVersion,
          },
        },
        mistakes: [],
      },
      readings: { readings: {} },
      assessments: { results: {} },
      srs: { cards: {} },
      weekDone: 0,
      weeklyGoal: 5,
    });

    expect(insights.coverage).toBeGreaterThan(0);
    expect(insights.masteredCount).toBe(0);
  });

  // The public offline catalog ships the Free 24 without their lessons, so every
  // authored prerequisite there is unknown. A learner starting cold still needs
  // a first step and a journey step per topic, not "consolidate your completed set".
  it('offers a first step to a fresh learner even when prerequisites are not in the catalog', () => {
    setLiveCatalog(catalog, 'static');
    const insights = buildLearningInsights({
      catalog,
      progress: { stats: {}, mistakes: [] },
      readings: { readings: {} },
      assessments: { results: {} },
      srs: { cards: {} },
      weekDone: 0,
      weeklyGoal: 5,
      // Wide enough that budget fitting keeps all three missions.
      profile: { dailyMinutes: 240 },
    });

    expect(insights.missions.map((mission) => mission.id)).toEqual(['review', 'repair', 'advance']);
    expect(insights.missions[0]?.title).toMatch(/^Begin with /);
    expect(insights.missions[2]?.title).toMatch(/^Advance with /);
    for (const mission of insights.missions) {
      expect(mission.itemId).toBeTruthy();
      expect(itemUnlocked(mission.itemId!, () => false)).toBe(true);
    }
    expect(insights.topicJourneys.every((journey) => journey.nextItemId != null)).toBe(true);
  });

  it('spends the daily budget on work the viewer is given when review is withheld', () => {
    setLiveCatalog(catalog, 'static');
    const due = catalog.items.filter((item) => item.pluginId).slice(0, 3);
    const common = {
      catalog,
      progress: { stats: {}, mistakes: [] },
      readings: { readings: {} },
      assessments: { results: {} },
      srs: {
        cards: Object.fromEntries(
          due.map((item) => [item.id, { problemId: item.id, due: 1, intervalDays: 1, reps: 1 }]),
        ),
      },
      weekDone: 0,
      weeklyGoal: 5,
      now: 10,
      profile: { dailyMinutes: 10 },
    };

    expect(buildLearningInsights(common).missions.map((mission) => mission.id)).toEqual(['review']);
    const withheld = buildLearningInsights({ ...common, reviewAllowed: false });
    expect(withheld.missions.length).toBeGreaterThan(0);
    expect(withheld.missions.some((mission) => mission.id === 'review')).toBe(false);
    expect(withheld.missions.every((mission) => mission.itemId)).toBe(true);
  });

  it('advances along the chosen company practice list and names that company', () => {
    const google = COMPANY_PLAN_TEMPLATES.find((template) => template.companyId === 'google');
    expect(google).toBeTruthy();
    const first = google!.itemIds[0]!;
    const second = google!.itemIds[1]!;
    const firstItem = catalog.getItem(first) ?? { contentVersion: '1' };
    const insights = buildLearningInsights({
      catalog,
      progress: {
        stats: {
          [first]: {
            attempts: 1,
            correct: 1,
            streak: 1,
            bestStreak: 1,
            mastered: false,
            runPassed: true,
            runPassedVersion: firstItem.contentVersion,
          },
        },
        mistakes: [],
      },
      readings: { readings: {} },
      assessments: { results: {} },
      srs: { cards: {} },
      weekDone: 0,
      weeklyGoal: 5,
      profile: { targetCompanyId: 'google', dailyMinutes: 240 },
    });

    expect(insights.scopeLabel).toContain('Google');
    const advanceId = insights.missions.find((mission) => mission.id === 'advance')?.itemId;
    expect(google!.itemIds).toContain(advanceId);
    expect(advanceId).toBe(catalog.getItem(first) ? second : first);
  });
});

describe('the confidence anchor', () => {
  it('is withheld when the only attempted area is also the weakest', () => {
    // With one attempted area, the same topic was named "the clearest
    // intervention point" and "the most reliable strength" in one sentence, and
    // the board's Signal list showed it as both a weak spot and the Anchor.
    const only = counted[0]!;
    const insights = buildLearningInsights({
      catalog,
      progress: {
        stats: {
          [only.id]: { attempts: 4, correct: 2, streak: 0, bestStreak: 1, mastered: false },
        },
        mistakes: [],
      },
      readings: { readings: {} },
      assessments: { results: {} },
      srs: { cards: {} },
      weekDone: 1,
      weeklyGoal: 5,
      now: 10,
    });

    expect(insights.focusAreas.length).toBe(1);
    expect(insights.strongest).toBeNull();
    expect(insights.coachBrief).not.toMatch(/confidence anchor/);
  });
});
