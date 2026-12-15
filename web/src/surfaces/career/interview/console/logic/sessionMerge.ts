import type {
  InterviewQuestion,
  InterviewSession,
  Recommendation,
  RubricCriterion,
  UpdateInterviewPatch,
} from '@/platform/api/interviewApi';
import type { InterviewBrief } from '@/lib/interview/interviewLaunch';
import { parseNotes, serializeNotes } from './noteEntries';

type TimelineEvent = NonNullable<UpdateInterviewPatch['timeline']>[number];

/** The whole-value fields of a session the console edits, as one copy holds them. */
export interface SessionDoc {
  notes: string;
  rubric: RubricCriterion[];
  questions: InterviewQuestion[];
  brief: Partial<InterviewBrief> | null;
  recommendation: Recommendation;
  timeline: TimelineEvent[];
}

export const EMPTY_SESSION_DOC: SessionDoc = {
  notes: '',
  rubric: [],
  questions: [],
  brief: null,
  recommendation: '',
  timeline: [],
};

/**
 * The 409 a versioned session PATCH gets once another tab or device saved
 * first (backend interviewChangedError). A keepalive flush only reports the
 * sync code, so `conflict` counts too.
 */
const SESSION_CHANGED_ERROR = 'session changed since it was loaded';

export function isSessionVersionConflict(result: {
  ok: boolean;
  status: number;
  error?: string;
}): boolean {
  return (
    !result.ok &&
    result.status === 409 &&
    (result.error === SESSION_CHANGED_ERROR || result.error === 'conflict')
  );
}

export function sessionDocOf(s: InterviewSession): SessionDoc {
  return {
    notes: s.notes ?? '',
    rubric: Array.isArray(s.rubric) ? s.rubric : [],
    questions: Array.isArray(s.questions) ? s.questions : [],
    brief: s.brief && typeof s.brief === 'object' ? s.brief : null,
    recommendation: s.recommendation ?? '',
    timeline: Array.isArray(s.timeline) ? s.timeline : [],
  };
}

/** The `SessionDoc` fields a patch carries, for advancing the acknowledged copy. */
export function sessionDocFields(patch: UpdateInterviewPatch): Partial<SessionDoc> {
  const out: Partial<SessionDoc> = {};
  if (patch.notes !== undefined) out.notes = patch.notes;
  if (patch.rubric) out.rubric = patch.rubric;
  if (patch.questions) out.questions = patch.questions;
  if (patch.brief) out.brief = patch.brief;
  if (patch.recommendation !== undefined) out.recommendation = patch.recommendation;
  if (patch.timeline) out.timeline = patch.timeline;
  return out;
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ra), ...Object.keys(rb)]);
  for (const k of keys) if (!deepEqual(ra[k], rb[k])) return false;
  return true;
}

/** Ours when we changed it, otherwise theirs. */
function pick<T>(base: T, mine: T, theirs: T): T {
  return deepEqual(mine, base) ? theirs : mine;
}

/**
 * Per-key three-way merge. A key both sides changed from a base that lacked it
 * keeps theirs: on our side that is almost always a panel default filled in,
 * not something the host typed.
 */
function mergeRecord<T extends object>(base: T, mine: T, theirs: T): T {
  const [rb, rm, rt] = [base, mine, theirs] as unknown as Record<string, unknown>[];
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const b = rb?.[k];
    const m = rm?.[k];
    const t = rt?.[k];
    if (deepEqual(m, b)) out[k] = t;
    else if (deepEqual(t, b) || deepEqual(t, m)) out[k] = m;
    else out[k] = b === undefined ? t : m;
    if (out[k] === undefined) delete out[k];
  }
  return out as unknown as T;
}

/**
 * Three-way merge of id-keyed lists (criteria, questions, note entries,
 * blocks, beats): each item merges per field, additions from both sides are
 * kept, and an item only one side deleted goes unless the other side edited it.
 */
function mergeById<T extends { id: string }>(base: T[], mine: T[], theirs: T[]): T[] {
  if (deepEqual(mine, base)) return theirs;
  if (deepEqual(theirs, base) || deepEqual(theirs, mine)) return mine;
  const baseById = new Map(base.map((x) => [x.id, x]));
  const mineById = new Map(mine.map((x) => [x.id, x]));
  const theirIds = new Set(theirs.map((x) => x.id));
  const out: T[] = [];
  for (const t of theirs) {
    const b = baseById.get(t.id);
    const m = mineById.get(t.id);
    if (m) out.push(b ? mergeRecord(b, m, t) : m);
    else if (!b || !deepEqual(t, b)) out.push(t);
  }
  for (const m of mine) {
    if (theirIds.has(m.id)) continue;
    const b = baseById.get(m.id);
    if (!b || !deepEqual(m, b)) out.push(m);
  }
  return out;
}

/** Text both sides changed: our additions land after theirs; nothing is dropped. */
function mergeText(base: string, mine: string, theirs: string): string {
  if (mine === base) return theirs;
  if (theirs === base || theirs === mine) return mine;
  if (mine.startsWith(base) && theirs.startsWith(base)) {
    const added = mine.slice(base.length);
    const joint = theirs && !/\s$/.test(theirs) && !/^\s/.test(added) ? '\n' : '';
    return `${theirs}${joint}${added}`;
  }
  if (theirs.includes(mine)) return theirs;
  if (mine.includes(theirs)) return mine;
  return `${theirs}\n\n${mine}`;
}

function blockList(json: string | null): { id: string }[] | null {
  if (json == null) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (
      Array.isArray(parsed) &&
      parsed.every(
        (b: unknown) =>
          typeof b === 'object' && b !== null && typeof (b as { id?: unknown }).id === 'string',
      )
    ) {
      return parsed as { id: string }[];
    }
  } catch {
    // fall through
  }
  return null;
}

function mergeBlocksJson(
  base: string | null,
  mine: string | null,
  theirs: string | null,
): string | null {
  if (mine === base) return theirs;
  if (theirs === base || theirs === mine) return mine;
  const [b, m, t] = [blockList(base), blockList(mine), blockList(theirs)];
  if (!b || !m || !t) return mine;
  return JSON.stringify(mergeById(b, m, t));
}

/** Notes are free text plus timestamped entries plus block JSON; each merges on its own terms. */
function mergeNotes(base: string, mine: string, theirs: string): string {
  if (mine === base) return theirs;
  if (theirs === base || theirs === mine) return mine;
  const [b, m, t] = [parseNotes(base), parseNotes(mine), parseNotes(theirs)];
  return serializeNotes(
    mergeById(b.entries, m.entries, t.entries),
    mergeText(b.freeText, m.freeText, t.freeText),
    mergeBlocksJson(b.blocksJson, m.blocksJson, t.blocksJson),
  );
}

/**
 * Rebase this tab's unsaved edits (`mine`, built on `base`) onto the server's
 * copy (`theirs`). Panels write whole fields — the full notes string, the full
 * rubric — so replaying them as they are wiped whatever the server gained since
 * `base`: another device's scores, notes typed before a slow hydrate landed.
 * Fields outside the session document pass through unchanged.
 */
export function rebaseSessionEdits(
  base: SessionDoc,
  mine: UpdateInterviewPatch,
  theirs: SessionDoc,
): UpdateInterviewPatch {
  const out: UpdateInterviewPatch = { ...mine };
  if (mine.notes !== undefined) out.notes = mergeNotes(base.notes, mine.notes, theirs.notes);
  if (mine.rubric) out.rubric = mergeById(base.rubric, mine.rubric, theirs.rubric);
  if (mine.questions) out.questions = mergeById(base.questions, mine.questions, theirs.questions);
  if (mine.recommendation !== undefined) {
    out.recommendation = pick(base.recommendation, mine.recommendation, theirs.recommendation);
  }
  if (mine.brief) {
    out.brief = mergeRecord<Partial<InterviewBrief>>(
      base.brief ?? {},
      mine.brief,
      theirs.brief ?? {},
    ) as InterviewBrief;
  }
  if (mine.timeline) {
    out.timeline = [...mergeById(base.timeline, mine.timeline, theirs.timeline)].sort(
      (a, b) => a.at - b.at,
    );
  }
  return out;
}
