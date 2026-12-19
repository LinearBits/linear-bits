/** Pure helpers behind the Ideas-board problem card (difficulty, timing, neighbours, spread). */
import { getProblemCompanyEvidence } from '@/content/companyInterviews';
import type { InterviewCompany } from '@/content/interviewCompanies';
import type { ProblemBriefPointKind } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
import { relativeTime } from '@/lib/utils/relativeTime';
import type { IdeaNote } from './ideaBoardDocument';

export type ProblemLevel = 'easy' | 'medium' | 'hard';

export const PROBLEM_LEVEL_LABEL: Readonly<Record<ProblemLevel, string>> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

/** `.idea-node__chip--…` modifier per level. */
export const PROBLEM_LEVEL_TONE: Readonly<Record<ProblemLevel, 'good' | 'warn' | 'bad'>> = {
  easy: 'good',
  medium: 'warn',
  hard: 'bad',
};

/** Timer stage for a timed attempt, by difficulty. */
const TIMED_ATTEMPT_MINUTES: Readonly<Record<ProblemLevel, number>> = {
  easy: 15,
  medium: 25,
  hard: 40,
};
const DEFAULT_ATTEMPT_MINUTES = 25;

export function problemLevel(difficulty: string | null | undefined): ProblemLevel | null {
  const key = (difficulty ?? '').trim().toLowerCase();
  return key === 'easy' || key === 'medium' || key === 'hard' ? key : null;
}

export function timedAttemptMinutes(level: ProblemLevel | null): number {
  return level ? TIMED_ATTEMPT_MINUTES[level] : DEFAULT_ATTEMPT_MINUTES;
}

export const ATTEMPT_MINUTES_MIN = 5;
export const ATTEMPT_MINUTES_MAX = 120;

/** A card's timed-attempt length: the room's chosen `meta.timedMinutes`, else the difficulty's. */
export function problemAttemptMinutes(
  note: Pick<IdeaNote, 'meta'>,
  level: ProblemLevel | null,
): number {
  const chosen = note.meta.timedMinutes;
  if (typeof chosen !== 'number' || !Number.isFinite(chosen)) return timedAttemptMinutes(level);
  return Math.max(ATTEMPT_MINUTES_MIN, Math.min(ATTEMPT_MINUTES_MAX, Math.round(chosen)));
}

/** "Solved 2d ago" for a solved card that knows when; "Solved" when it does not; null when open. */
export function solvedLabel(note: Pick<IdeaNote, 'status' | 'meta'>): string | null {
  if (note.status !== 'done') return null;
  const at = note.meta.solvedAt;
  // A peer's out-of-range stamp (1e20) makes an invalid Date, whose toISOString throws.
  const date = typeof at === 'number' ? new Date(at) : null;
  const ago = date && !Number.isNaN(date.getTime()) ? relativeTime(date.toISOString()) : '';
  return ago ? `Solved ${ago}` : 'Solved';
}

/** One-paragraph statement: summary, else the gist, else the first objective. */
export function problemBlurb(
  item: Pick<Item, 'summary' | 'gist' | 'learningObjectives'> | undefined,
): string {
  if (!item) return '';
  return (item.summary || item.gist || item.learningObjectives?.[0] || '').trim();
}

/** Catalog ids of the problem cards already on the board. */
export function problemsOnBoard(
  notes: readonly Pick<IdeaNote, 'kind' | 'referenceId'>[],
): Set<string> {
  const ids = new Set<string>();
  for (const note of notes) {
    if (note.kind === 'problem' && note.referenceId) ids.add(note.referenceId);
  }
  return ids;
}

/**
 * Fallback neighbours when the generated kinship index has nothing new: other
 * problems ranked by same section, shared tags, then same course. Runs on a
 * click, never per render.
 */
export function sharedTagNeighbours(
  source: Pick<Item, 'id' | 'tags' | 'topicId' | 'courseId'>,
  items: readonly Item[],
  exclude: ReadonlySet<string>,
  limit = 3,
): Item[] {
  const tags = new Set(source.tags.map((tag) => tag.trim().toLowerCase()));
  const ranked: { item: Item; score: number; index: number }[] = [];
  items.forEach((item, index) => {
    if (item.kind !== 'problem' || item.id === source.id || exclude.has(item.id)) return;
    const shared = item.tags.reduce(
      (total, tag) => total + (tags.has(tag.trim().toLowerCase()) ? 1 : 0),
      0,
    );
    const score =
      (source.topicId && item.topicId === source.topicId ? 3 : 0) +
      shared * 2 +
      (source.courseId && item.courseId === source.courseId ? 1 : 0);
    if (score > 0) ranked.push({ item, score, index });
  });
  return ranked
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, limit)
    .map(({ item }) => item);
}

// ---- the card's faces -------------------------------------------------------

/** Which face of the problem page the card shows; shared with the room through `meta.view`. */
export type ProblemView = 'page' | 'brief' | 'cases' | 'notes';
/** `page` is the problem page's first column: the brief, the cases and the notes in one sheet. */
export const PROBLEM_VIEWS: readonly ProblemView[] = ['page', 'brief', 'cases', 'notes'];
export const PROBLEM_VIEW_LABEL: Readonly<Record<ProblemView, string>> = {
  page: 'Page',
  brief: 'Brief',
  cases: 'Cases',
  notes: 'Notes',
};

export function isProblemView(value: unknown): value is ProblemView {
  return PROBLEM_VIEWS.includes(value as ProblemView);
}

/** Brief points that give the approach away; a blind card (hidden hints) keeps them back. */
export function briefPointHiddenWhenBlind(kind: ProblemBriefPointKind): boolean {
  return kind === 'recipe' || kind === 'notes' || kind === 'equation';
}

/** A case input or output as the card prints it: strings as written, everything else as JSON. */
export function caseValueText(value: unknown): string {
  if (value === undefined || value === null) return '—';
  if (typeof value === 'string') return value.trim() || '—';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return formatJsonDisplay(value);
  } catch {
    return String(value);
  }
}

/** Up to `max` companies the problem was reported at, and how many more there are. */
export function problemCompanies(
  item: Pick<Item, 'id' | 'pluginId' | 'source'> | undefined,
  max = 3,
): { shown: InterviewCompany[]; more: number } {
  if (!item) return { shown: [], more: 0 };
  const companies = getProblemCompanyEvidence(item).map((entry) => entry.company);
  return { shown: companies.slice(0, max), more: Math.max(0, companies.length - max) };
}

// ---- the problem spread: the page's other panels as cards --------------------

export type ProblemSpreadPart =
  | 'animation'
  | 'code'
  | 'solution'
  | 'scratch'
  | 'similar'
  | 'doodle'
  | 'room'
  | 'scene'
  | 'game';
/** The problem page's panels, and the rest of a study canvas, in the order the row shows them. */
export const PROBLEM_SPREAD_PARTS: readonly ProblemSpreadPart[] = [
  'animation',
  'code',
  'solution',
  'scratch',
  'similar',
  'doodle',
  'room',
  'scene',
  'game',
];
export const PROBLEM_SPREAD_LABEL: Readonly<Record<ProblemSpreadPart, string>> = {
  animation: 'Animation',
  code: 'Animation code',
  solution: 'Solution',
  scratch: 'Scratch',
  similar: 'Similar',
  doodle: 'Doodles',
  room: 'Memory room',
  scene: 'Scene',
  game: 'Game',
};

type SpreadNote = Pick<IdeaNote, 'id' | 'kind' | 'referenceId' | 'meta'>;

/** The spread cards already on the board for a problem, by part. */
export function problemSpread(
  notes: readonly SpreadNote[],
  problemId: string,
  roomId: string | null,
): Partial<Record<ProblemSpreadPart, SpreadNote>> {
  if (!problemId) return {};
  const found: Partial<Record<ProblemSpreadPart, SpreadNote>> = {};
  for (const note of notes) {
    const own = note.referenceId === problemId;
    if (note.kind === 'animation' && own) found.animation ??= note;
    else if (note.kind === 'anim-code' && own) found.code ??= note;
    else if (note.kind === 'code' && note.meta.problem === problemId) {
      if (note.meta.reference === true) found.solution ??= note;
      else if (note.meta.scratch === true) found.scratch ??= note;
    } else if (note.kind === 'similar' && own) found.similar ??= note;
    else if (note.kind === 'doodle' && own) found.doodle ??= note;
    else if (note.kind === 'room' && roomId && note.referenceId === roomId) found.room ??= note;
    else if (note.kind === 'scene-link' && note.meta.sceneId === problemId) found.scene ??= note;
    else if (note.kind === 'app' && note.meta.entity === 'dojo' && own) found.game ??= note;
  }
  return found;
}
