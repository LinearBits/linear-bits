export type InterviewTint = 'emerald' | 'sky' | 'violet' | 'amber' | 'coral';

export type InterviewRoundId = 'coding' | 'system-design' | 'debug' | 'behavioral';

export interface InterviewRubricLine {
  readonly label: string;
  readonly score: number;
}

export interface InterviewNote {
  readonly text: string;
  readonly good: boolean;
}

export interface InterviewRound {
  readonly id: InterviewRoundId;
  readonly label: string;
  readonly minutes: number;
  readonly tint: InterviewTint;
  readonly prompt: string;
  readonly rubric: readonly InterviewRubricLine[];
  readonly notes: readonly InterviewNote[];
  readonly signal: string;
}

export const RUBRIC_MAX = 4;

export const INTERVIEW_ROUNDS: readonly InterviewRound[] = [
  {
    id: 'coding',
    label: 'Coding',
    minutes: 45,
    tint: 'emerald',
    prompt: 'Merge every overlapping interval and return the result sorted by start time.',
    rubric: [
      { label: 'Problem solving', score: 3.5 },
      { label: 'Code quality', score: 3 },
      { label: 'Communication', score: 4 },
      { label: 'Testing', score: 2.5 },
    ],
    notes: [
      { text: 'Clarified constraints before writing code', good: true },
      { text: 'Named the sort-then-sweep invariant out loud', good: true },
      { text: 'Missed the empty-input edge case', good: false },
    ],
    signal: 'Hire',
  },
  {
    id: 'system-design',
    label: 'System design',
    minutes: 60,
    tint: 'sky',
    prompt: 'Design a rate limiter for a public API that serves 50,000 requests per second.',
    rubric: [
      { label: 'Requirements', score: 3.5 },
      { label: 'Architecture', score: 3.5 },
      { label: 'Trade-offs', score: 3 },
      { label: 'Scaling', score: 3 },
    ],
    notes: [
      { text: 'Compared token bucket with sliding window', good: true },
      { text: 'Kept counters in a shared cache tier', good: true },
      { text: 'Skipped clock skew across regions', good: false },
    ],
    signal: 'Strong hire',
  },
  {
    id: 'debug',
    label: 'Full-stack debug',
    minutes: 60,
    tint: 'amber',
    prompt: 'Checkout double-charges customers on slow networks. Find the bug and fix it.',
    rubric: [
      { label: 'Diagnosis', score: 4 },
      { label: 'Root cause', score: 3.5 },
      { label: 'Fix quality', score: 3 },
      { label: 'Verification', score: 3 },
    ],
    notes: [
      { text: 'Reproduced it with network throttling first', good: true },
      { text: 'Added an idempotency key to the charge request', good: true },
      { text: 'No regression test for the retry path', good: false },
    ],
    signal: 'Hire',
  },
  {
    id: 'behavioral',
    label: 'Behavioral',
    minutes: 45,
    tint: 'violet',
    prompt: 'Tell me about a time you disagreed with a technical decision.',
    rubric: [
      { label: 'Structure (STAR)', score: 4 },
      { label: 'Ownership', score: 3.5 },
      { label: 'Impact', score: 3 },
      { label: 'Reflection', score: 3.5 },
    ],
    notes: [
      { text: 'Set up the situation and stakes in 30 seconds', good: true },
      { text: 'Quantified the result', good: true },
      { text: 'Said what they would do differently next time', good: true },
    ],
    signal: 'Strong hire',
  },
];

/** Beats per round: prompt, rubric fill, one per note, then the hiring signal. */
export function finalBeatFor(round: InterviewRound): number {
  return round.notes.length + 2;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
