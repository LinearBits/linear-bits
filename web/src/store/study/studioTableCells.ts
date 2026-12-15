import type { LearningStateStatus } from '@/domain/learn/completion';

/** Placeholder for "this record has no value here" — one glyph, every column. */
export const EMPTY_CELL = '—';

/**
 * Age in the widest form a dense numeric column can afford: `now`, `12m`,
 * `5h`, `3d`, `2y`. The library's tables put this next to a count, so it has
 * to stay two or three characters wide at every age.
 */
export function shortAgo(at: number | undefined, now: number): string {
  if (at === undefined || !Number.isFinite(at)) return EMPTY_CELL;
  const secs = Math.max(0, Math.round((now - at) / 1000));
  if (secs < 60) return 'now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 365) return `${days}d`;
  return `${Math.floor(days / 365)}y`;
}

/**
 * Time until a scheduled review. Anything already due reads `due` rather than
 * a negative age — an overdue card is a call to action, not a measurement.
 */
export function shortDue(due: number | undefined, now: number): string {
  if (due === undefined || !Number.isFinite(due)) return EMPTY_CELL;
  if (due <= now) return 'due';
  const mins = Math.round((due - now) / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 365) return `${days}d`;
  return `${Math.floor(days / 365)}y`;
}

/** Correct-over-attempts, or nothing at all when the learner has never tried. */
export function triesCell(attempts: number, correct: number): string {
  if (attempts <= 0) return EMPTY_CELL;
  return `${correct}/${attempts}`;
}

const STATUS_LABEL: Readonly<Record<LearningStateStatus, string>> = {
  'not-started': 'New',
  'in-progress': 'Started',
  completed: 'Done',
  mastered: 'Mastered',
};

/**
 * The full four-state status, not the card's mastered-or-nothing boolean.
 * A dense table is where "started but not finished" earns its own word.
 */
export function statusLabel(status: LearningStateStatus): string {
  return STATUS_LABEL[status] ?? STATUS_LABEL['not-started'];
}

const STATUS_TONE: Readonly<Record<LearningStateStatus, string>> = {
  'not-started': 'text-ink3',
  'in-progress': 'text-accent',
  completed: 'text-ink2',
  mastered: 'text-good',
};

export function statusTone(status: LearningStateStatus): string {
  return STATUS_TONE[status] ?? STATUS_TONE['not-started'];
}

const KIND_LABEL: Readonly<Record<string, string>> = {
  problem: 'Problem',
  reading: 'Lesson',
  quiz: 'Quiz',
};

export function kindLabel(kind: string): string {
  return KIND_LABEL[kind] ?? kind;
}
