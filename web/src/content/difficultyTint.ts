import { hasOwn } from '@/lib/runtime/hasOwn';
import type { Difficulty } from './types';

/** Canonical difficulty order, shared wherever difficulties are enumerated. */
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const satisfies readonly Difficulty[];

/** Difficulty → accent color (CSS var), shared by browse rails and mobile card tints. */
export const DIFFICULTY_TINT: Readonly<Record<Difficulty, string>> = {
  Easy: 'var(--good)',
  Medium: 'var(--warn)',
  Hard: 'var(--bad)',
};

const DIFFICULTY_KEY: Readonly<Record<string, Difficulty>> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

/** Resolve a difficulty's tint color, falling back to `fallback` for unrated/unknown. */
export function difficultyTint(difficulty: string | undefined, fallback: string): string {
  const normalized = (difficulty ?? '').trim().toLowerCase();
  const key = hasOwn(DIFFICULTY_KEY, normalized) ? DIFFICULTY_KEY[normalized] : undefined;
  return key ? DIFFICULTY_TINT[key] : fallback.trim() || 'var(--text-3)';
}
