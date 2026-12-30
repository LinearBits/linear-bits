import { describe, expect, it } from 'vitest';
import {
  EMPTY_PLAN_PROBLEM_FILTERS,
  filterPlanProblemRows,
  planDifficulties,
  planFilterSummary,
  planFiltersActive,
  planStatusCounts,
  type PlanProblemRow,
} from './planProblemFilters';

const rows: PlanProblemRow[] = [
  { id: 'two-sum', position: 0, title: 'Two Sum', difficulty: 'Easy', done: true },
  {
    id: 'course-schedule',
    position: 1,
    title: 'Course Schedule',
    difficulty: 'Medium',
    done: false,
  },
  {
    id: 'alien-dictionary',
    position: 2,
    title: 'Alien Dictionary',
    difficulty: 'Hard',
    done: false,
  },
  { id: 'word-ladder', position: 3, title: 'Word Ladder', difficulty: 'Hard', done: true },
];

describe('planProblemFilters', () => {
  it('passes every row through when nothing is filtered', () => {
    expect(planFiltersActive(EMPTY_PLAN_PROBLEM_FILTERS)).toBe(false);
    expect(filterPlanProblemRows(rows, EMPTY_PLAN_PROBLEM_FILTERS)).toEqual(rows);
  });

  it('treats a search containing only separators as empty', () => {
    const filters = { ...EMPTY_PLAN_PROBLEM_FILTERS, query: ' _- ' };
    expect(filterPlanProblemRows(rows, filters)).toEqual(rows);
    expect(planFiltersActive(filters)).toBe(false);
    expect(planFilterSummary(filters)).toBe('');
  });

  it('combines status, difficulty and search, keeping plan positions', () => {
    const filters = {
      status: 'todo' as const,
      difficulties: new Set(['Hard' as const]),
      query: '',
    };
    expect(planFiltersActive(filters)).toBe(true);
    expect(filterPlanProblemRows(rows, filters).map((row) => [row.id, row.position])).toEqual([
      ['alien-dictionary', 2],
    ]);
  });

  it('matches search on title or id, ignoring case and separators', () => {
    const byTitle = { ...EMPTY_PLAN_PROBLEM_FILTERS, query: 'WORD lad' };
    expect(filterPlanProblemRows(rows, byTitle).map((row) => row.id)).toEqual(['word-ladder']);
    const byId = { ...EMPTY_PLAN_PROBLEM_FILTERS, query: 'course_schedule' };
    expect(filterPlanProblemRows(rows, byId).map((row) => row.id)).toEqual(['course-schedule']);
  });

  it('matches unordered words and exact one-based positions together', () => {
    const search = (query: string) =>
      filterPlanProblemRows(rows, { ...EMPTY_PLAN_PROBLEM_FILTERS, query });
    expect(search('dictionary #3 alien')).toEqual([rows[2]]);
    expect(search('#30')).toEqual([]);
    expect(search('word #3')).toEqual([]);
  });

  it('counts status tabs inside the other filters', () => {
    const hard = { ...EMPTY_PLAN_PROBLEM_FILTERS, difficulties: new Set(['Hard' as const]) };
    expect(planStatusCounts(rows, hard)).toEqual({ all: 2, todo: 1, done: 1 });
    expect(planStatusCounts(rows, EMPTY_PLAN_PROBLEM_FILTERS)).toEqual({
      all: 4,
      todo: 2,
      done: 2,
    });
  });

  it('lists the difficulties a plan holds in Easy → Hard order', () => {
    expect(planDifficulties([...rows].reverse())).toEqual(['Easy', 'Medium', 'Hard']);
    expect(planDifficulties(rows.slice(2))).toEqual(['Hard']);
  });

  it('summarises a filtered scope for the pager label', () => {
    expect(
      planFilterSummary({
        status: 'todo',
        difficulties: new Set(['Hard', 'Easy'] as const),
        query: ' graph ',
      }),
    ).toBe('To do · Easy + Hard · “graph”');
    expect(planFilterSummary(EMPTY_PLAN_PROBLEM_FILTERS)).toBe('');
  });
});
