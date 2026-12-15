/**
 * Every sentence the review surface can say about *itself*.
 *
 * Kept apart from the component so the honesty rules are reviewable in one
 * place: the estimate is always named as an estimate, a refusal always says
 * what stopped it, and no string here implies a measurement, a guarantee, or a
 * ranking against other learners.
 */
import type { ApproachKind, EstimateBlocker } from '@/lib/codeanalysis';

export const REVIEW_TITLE = 'Solution review';

export const REVIEW_SUBTITLE =
  'Read from the shape of your solution code — loop nesting, the structures you declared, and which helpers call which. It is an estimate from structure, not a measurement of your run.';

export const CONFIDENCE_NOTE: Record<'low' | 'moderate', string> = {
  moderate: 'Structural estimate — check it against your own reasoning.',
  low: 'Low confidence: part of this solution has a shape the reader could not fully account for.',
};

export const BLOCKER_NOTE: Record<EstimateBlocker, string> = {
  'no-code': 'No solution in the editor to read yet.',
  'unknown-language':
    'No time estimate: this reader only understands Go, Python and Java well enough to be trusted.',
  recursion:
    'No time estimate: this solution recurses, and unfolding a recurrence from structure alone would be guesswork.',
  'amortized-inner-loop':
    'No time estimate: an inner loop here drains a stack or queue, or walks an adjacency list. Those run a bounded number of times overall, so counting the nesting would overstate the real cost.',
};

export const NO_OBSERVATIONS =
  'Nothing specific stood out in the structure. That is a real result, not a placeholder — this review only speaks when it can point at a line.';

export const UNVERIFIED_RUN_NOTE =
  'This reads structure only. Run the full test suite to confirm the solution is actually correct.';

export const APPROACH_COMPARISON: Record<ApproachKind, string> = {
  'brute-force': 'you compared every pair directly',
  'hash-lookup': 'you traded memory for constant-time lookups',
  'two-pointer': 'you walked the input from both ends',
  'binary-search': 'you halved the search range each step',
  sorting: 'you ordered the data first',
  heap: 'you kept the extreme element cheap to reach',
  stack: 'you deferred work on a stack',
  traversal: 'you explored the structure edge by edge',
  memoized: 'you cached sub-results across recursive calls',
  'single-pass': 'you did the work in one pass',
  unclassified: '',
};
