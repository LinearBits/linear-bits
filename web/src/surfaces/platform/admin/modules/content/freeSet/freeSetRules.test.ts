import { describe, expect, it } from 'vitest';
import type { ApiContentCourse } from '@linearbits/shared/api/types';
import {
  buildCourseRuleRows,
  countFreedByRules,
  EMPTY_RULES,
  hasCategoryRules,
  hasRuleValue,
  orphanRuleCourseIds,
  withRuleDefaults,
} from './freeSetRules';
import type { FreeSetRules, FreeSetSettings } from './freeSetApi';

const catalog: ApiContentCourse[] = [
  {
    id: 'arrays',
    title: 'Arrays',
    group: 'algorithms',
    family: 'Algorithms',
    problemCount: 2,
    topics: [
      {
        id: 'arrays-topic',
        title: 'Arrays',
        items: [
          { id: 'easy', title: 'Easy', kind: 'problem', difficulty: 'Easy' },
          { id: 'unrated', title: 'Unrated', kind: 'problem' },
          { id: 'draft', title: 'Draft', kind: 'problem', difficulty: 'Hard', published: false },
          { id: 'read', title: 'Reading', kind: 'reading' },
        ],
      },
    ],
  },
  {
    id: 'go',
    title: 'Go',
    group: 'languages',
    family: 'Languages',
    problemCount: 0,
    topics: [
      { id: 'go-topic', title: 'Go', items: [{ id: 'lesson', title: 'Lesson', kind: 'reading' }] },
    ],
  },
  {
    id: 'retired',
    title: 'Retired',
    group: 'algorithms',
    family: 'Algorithms',
    problemCount: 1,
    archived: true,
    topics: [],
  },
];

const rules = (over: Partial<FreeSetRules> = {}): FreeSetRules => ({ ...EMPTY_RULES, ...over });

describe('free set read helpers', () => {
  it('normalizes omitted Go rule fields while preserving the stored starter setting', () => {
    const normalized = withRuleDefaults({
      enabled: true,
      guestTasteCount: 10,
      templateId: 'free-practice',
      keepStarterProblems: false,
    } as FreeSetSettings);
    expect(normalized.rules).toEqual(EMPTY_RULES);
    expect(normalized.keepStarterProblems).toBe(false);
  });

  it('counts only live problem placements and identifies lesson-only courses', () => {
    const rows = buildCourseRuleRows(catalog);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      problems: 2,
      unrated: 1,
      counts: { Easy: 1, Medium: 0, Hard: 0 },
    });
    expect(rows[1]).toMatchObject({ lessonsOnly: true, problems: 0 });
  });

  it('counts overlapping rules once and handles unrated problems only through whole courses', () => {
    const rows = buildCourseRuleRows(catalog);
    expect(countFreedByRules(rows, rules({ difficulties: ['easy'] }))).toBe(1);
    expect(countFreedByRules(rows, rules({ difficulties: ['Easy'], courseIds: ['arrays'] }))).toBe(
      2,
    );
    expect(hasRuleValue([' Easy '], 'easy')).toBe(true);
  });

  it('reports stale rule references only after catalog rows exist', () => {
    const rows = buildCourseRuleRows(catalog);
    expect(orphanRuleCourseIds(rows, rules({ courseIds: ['arrays', 'retired'] }))).toEqual([
      'retired',
    ]);
  });
  it('matches a course × difficulty cell case-insensitively, as the server does', () => {
    const rows = buildCourseRuleRows(catalog);
    expect(countFreedByRules(rows, rules({ courseDifficulties: { Arrays: ['easy'] } }))).toBe(1);
  });

  it('does not count signed-out access alone as a category rule', () => {
    expect(hasCategoryRules(rules({ guestPreview: true }))).toBe(false);
    expect(hasCategoryRules(rules({ courseDifficulties: { arrays: [] } }))).toBe(false);
    expect(hasCategoryRules(rules({ difficulties: ['Easy'] }))).toBe(true);
  });
});
