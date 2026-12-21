import { pagePath } from '@/lib/navigation/appRoute';
import type { PrepLevelFilter } from './prepQuestions';

export const PREP_LENGTHS: readonly number[] = [5, 10, 20];
export const DEFAULT_PREP_LENGTH = 10;

/** A review of everything due, or a practice set over chosen topics. */
export type PrepRun =
  | { readonly kind: 'due' }
  | {
      readonly kind: 'set';
      readonly skillIds: readonly string[];
      readonly length: number;
      readonly level: PrepLevelFilter;
    };

const MAX_TOPICS = 20;

export function prepHomeHref(skillIds: readonly string[] = []): string {
  const skills = skillIds.slice(0, MAX_TOPICS).map(encodeURIComponent).join(',');
  return `${pagePath('tech')}?mode=prep${skills ? `&skills=${skills}` : ''}`;
}

export function prepRunHref(run: PrepRun): string {
  if (run.kind === 'due') return `${pagePath('tech')}?mode=prep&run=due`;
  const level = run.level === 'all' ? '' : `&level=${run.level}`;
  return `${prepHomeHref(run.skillIds)}&run=set&n=${run.length}${level}`;
}

export function readPrepRun(search: string): PrepRun | null {
  const params = new URLSearchParams(search);
  if (params.get('mode') !== 'prep') return null;
  if (params.get('run') === 'due') return { kind: 'due' };
  if (params.get('run') !== 'set') return null;
  const skillIds = (params.get('skills') ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, MAX_TOPICS);
  if (skillIds.length === 0) return null;
  const length = Number(params.get('n'));
  const level = params.get('level');
  return {
    kind: 'set',
    skillIds,
    length: PREP_LENGTHS.includes(length) ? length : DEFAULT_PREP_LENGTH,
    level: level === 'core' || level === 'production' || level === 'staff' ? level : 'all',
  };
}
