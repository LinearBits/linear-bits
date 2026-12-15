import { GENERATED_DIFFICULTY_LEVELS } from './_generated/difficultyLevels';
import type { Difficulty } from './types';

const DIFFICULTY_KEY: Readonly<Record<string, Difficulty>> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};
const DIFFICULTY_BY_ID = new Map(Object.entries(GENERATED_DIFFICULTY_LEVELS));

export function normalizeDifficulty(value: string | undefined): Difficulty | null {
  const key = DIFFICULTY_KEY[(value ?? '').trim().toLowerCase()];
  return key ?? null;
}

export function canonicalProblemDifficulty(
  item: { id: string; pluginId?: string | undefined },
  fallback: string | undefined,
): Difficulty | undefined {
  return (
    (item.pluginId ? DIFFICULTY_BY_ID.get(item.pluginId) : undefined) ??
    DIFFICULTY_BY_ID.get(item.id) ??
    normalizeDifficulty(fallback) ??
    undefined
  );
}
