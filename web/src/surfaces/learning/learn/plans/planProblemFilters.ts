import type { Difficulty } from '@/content/types';

export type PlanStatusFilter = 'all' | 'todo' | 'done';

export interface PlanProblemFilters {
  status: PlanStatusFilter;
  difficulties: ReadonlySet<Difficulty>;
  query: string;
}

export interface PlanProblemRow {
  id: string;
  /** Position in the plan, kept so a filtered table still reads "#7". */
  position: number;
  title: string;
  difficulty?: Difficulty | undefined;
  done: boolean;
}

export const EMPTY_PLAN_PROBLEM_FILTERS: PlanProblemFilters = {
  status: 'all',
  difficulties: new Set(),
  query: '',
};

const PLAN_DIFFICULTY_ORDER: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];

function normalize(text: string): string {
  return text
    .toLocaleLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim();
}

export function planFiltersActive(filters: PlanProblemFilters): boolean {
  return (
    filters.status !== 'all' || filters.difficulties.size > 0 || normalize(filters.query) !== ''
  );
}

/** Rows that pass every active filter, in plan order. */
export function filterPlanProblemRows<T extends PlanProblemRow>(
  rows: readonly T[],
  filters: PlanProblemFilters,
): T[] {
  const terms = normalize(filters.query).split(' ').filter(Boolean);
  return rows.filter((row) => {
    if (filters.status === 'todo' && row.done) return false;
    if (filters.status === 'done' && !row.done) return false;
    if (filters.difficulties.size > 0) {
      if (!row.difficulty || !filters.difficulties.has(row.difficulty)) return false;
    }
    if (!terms.length) return true;
    const text = normalize(`${row.title} ${row.id}`);
    return terms.every((term) =>
      /^#\d+$/.test(term) ? Number(term.slice(1)) === row.position + 1 : text.includes(term),
    );
  });
}

/** Counts behind the status tabs; difficulty and search narrow them too. */
export function planStatusCounts(
  rows: readonly PlanProblemRow[],
  filters: PlanProblemFilters,
): Record<PlanStatusFilter, number> {
  const scoped = filterPlanProblemRows(rows, { ...filters, status: 'all' });
  const done = scoped.filter((row) => row.done).length;
  return { all: scoped.length, todo: scoped.length - done, done };
}

/** Difficulties present in the plan, in Easy → Hard order. */
export function planDifficulties(rows: readonly PlanProblemRow[]): Difficulty[] {
  const present = new Set(rows.map((row) => row.difficulty).filter(Boolean));
  return PLAN_DIFFICULTY_ORDER.filter((difficulty) => present.has(difficulty));
}

/** Short label for a filtered practice scope, e.g. "To do · Hard · “graph”". */
export function planFilterSummary(filters: PlanProblemFilters): string {
  const parts: string[] = [];
  if (filters.status === 'todo') parts.push('To do');
  if (filters.status === 'done') parts.push('Done');
  const difficulties = PLAN_DIFFICULTY_ORDER.filter((d) => filters.difficulties.has(d));
  if (difficulties.length > 0) parts.push(difficulties.join(' + '));
  const query = filters.query.trim();
  if (normalize(query)) parts.push(`“${query}”`);
  return parts.join(' · ');
}
