/**
 * Weak-Key coach data — reads the global per-character miss tally to find the
 * learner's fumble-prone keys, and maps each to a blame-free finger cue for the
 * end-of-run coach card. Pure/stateless; the tally itself lives in typeAlongStats.
 */
import { loadCharMissTotals, worstKeys } from '@/store/typealong/typeAlongStats';

/** The learner's `n` worst keys overall, most-missed first (may be empty). */
export function topWeakKeys(n: number): string[] {
  return worstKeys(loadCharMissTotals(), n);
}

/** Where a tricky glyph lives on a standard keyboard — a gentle finger cue. */
const FINGER_HINT: Record<string, string> = {
  ';': 'right pinky, home row',
  ':': 'right pinky + shift',
  '(': 'right pinky + shift-9',
  ')': 'right pinky + shift-0',
  '{': 'right pinky + shift-[',
  '}': 'right pinky + shift-]',
  '[': 'right pinky',
  ']': 'right pinky',
  '=': 'right pinky, top row',
  '+': 'right pinky + shift-=',
  '-': 'right pinky, top row',
  _: 'right pinky + shift--',
  '/': 'right pinky, bottom row',
  '\\': 'right pinky, above enter',
  '|': 'right pinky + shift-\\',
  '*': 'right pinky + shift-8',
  '&': 'right index + shift-7',
  '^': 'left index + shift-6',
  '%': 'left index + shift-5',
  $: 'left middle + shift-4',
  '#': 'left middle + shift-3',
  '@': 'left ring + shift-2',
  '!': 'left pinky + shift-1',
  '<': 'right middle + shift-,',
  '>': 'right ring + shift-.',
  '"': "right pinky + shift-'",
  "'": 'right pinky, home row',
  '`': 'left pinky, top-left',
  '~': 'left pinky + shift-`',
  '?': 'right pinky + shift-/',
  ',': 'right middle, bottom row',
  '.': 'right ring, bottom row',
};

/** A short, encouraging cue for a weak key. */
export function fingerHintFor(ch: string): string {
  if (ch === ' ') return 'thumb — take it easy on the spacebar';
  return FINGER_HINT[ch] ?? 'ease off the speed and place it deliberately';
}

/** Human-readable label for a raw key (spaces need a glyph to be visible). */
export function keyLabel(ch: string): string {
  return ch === ' ' ? '␣' : ch;
}
