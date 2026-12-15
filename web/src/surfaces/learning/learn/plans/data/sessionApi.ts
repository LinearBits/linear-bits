/**
 * Session generation plumbing. `generateSessionApi` asks the server's
 * authoritative generator; `toSessionDraft` is the single normalization seam
 * turning both the server response and the client `generateSession` output
 * into the one `SessionDraft` shape the session UI renders. The pure local
 * adapters (candidate pool + signals from catalog/progress data) live here so
 * the guest repository and tests share one implementation.
 */
import {
  platformFetchResult,
  type PlatformResult,
  type PrepPlanGenerationParams,
} from '@/platform';
import type { Catalog } from '@/content/catalog';
import { courseGroupIdFor } from '@/content/courseGrouping';
import type {
  SessionCandidate,
  SessionDraft,
  SessionDraftItem,
  SessionItemProgress,
  SessionReasonCode,
  SessionSignals,
  SessionWarning,
} from '@linearbits/shared';
import {
  SESSION_DEFAULT_MINUTES,
  SESSION_POLICY_LEARNED,
  SESSION_POLICY_DETERMINISTIC,
  type SessionDifficulty,
} from '@/domain/learn/sessionGenerator';
import { isRecord } from '@/lib/utils/isRecord';

/** Wire params for POST /api/prep-plans/generate (also echoed into plan metadata). */
export type GenerateSessionParams = PrepPlanGenerationParams;

/**
 * A normalized draft paired with the server's provenance echo. Server responses
 * carry a top-level `generationParams` (the request params stamped with
 * `generatedAt` + `policyVersion`); we surface it so the created plan can record
 * what the server actually ran, not just what the client asked for.
 */
export interface GeneratedSession {
  draft: SessionDraft;
  /** Server's echoed params; absent for locally generated drafts. */
  generationParams?: GenerateSessionParams;
}

const REASON_CODES: readonly SessionReasonCode[] = [
  'warmup',
  'overdue_review',
  'weak_skill',
  'coverage',
  'stretch',
];

const WARNING_CODES: readonly SessionWarning[] = [
  'budget_clamped',
  'focus_unknown',
  'relaxed_recent',
  'relaxed_locked',
  'relaxed_mastered',
  'focus_relaxed',
  'underfilled',
  'overflow',
  'pool_exhausted',
];

function asDifficulty(value: unknown): SessionDifficulty {
  return value === 'Easy' || value === 'Medium' || value === 'Hard' ? value : 'Medium';
}

function draftItemFrom(value: unknown): SessionDraftItem | null {
  if (!isRecord(value)) return null;
  const { itemId, categoryId } = value;
  if (typeof itemId !== 'string' || !itemId || typeof categoryId !== 'string' || !categoryId) {
    return null;
  }
  const difficulty = asDifficulty(value.difficulty);
  const est = value.estimatedMinutes;
  const estimatedMinutes =
    typeof est === 'number' && Number.isFinite(est) && est >= 1
      ? Math.floor(est + 0.5)
      : SESSION_DEFAULT_MINUTES[difficulty];
  const reason = REASON_CODES.includes(value.reason as SessionReasonCode)
    ? (value.reason as SessionReasonCode)
    : 'coverage';
  return { itemId, categoryId, difficulty, estimatedMinutes, reason };
}

/**
 * Normalize a session draft from any source (server JSON — possibly wrapped in
 * `{ draft }` — or the client generator) into the UI's `SessionDraft` shape.
 * Category coverage is always recomputed from the items so first-appearance
 * ordering cannot drift between runtimes. Returns null for malformed input.
 */
export function toSessionDraft(input: unknown): SessionDraft | null {
  if (!isRecord(input)) return null;
  const raw = isRecord(input.draft) ? input.draft : input;
  if (!Array.isArray(raw.items)) return null;
  const budgetMinutes = raw.budgetMinutes;
  if (typeof budgetMinutes !== 'number' || !Number.isFinite(budgetMinutes)) return null;

  const items: SessionDraftItem[] = [];
  for (const value of raw.items) {
    const item = draftItemFrom(value);
    if (!item) return null;
    items.push(item);
  }

  const categoryCoverage: Array<{ categoryId: string; count: number }> = [];
  for (const item of items) {
    const entry = categoryCoverage.find((row) => row.categoryId === item.categoryId);
    if (entry) entry.count += 1;
    else categoryCoverage.push({ categoryId: item.categoryId, count: 1 });
  }

  const totalMinutes =
    typeof raw.totalMinutes === 'number' && Number.isFinite(raw.totalMinutes)
      ? raw.totalMinutes
      : items.reduce((sum, item) => sum + item.estimatedMinutes, 0);

  return {
    policyVersion:
      raw.policyVersion === SESSION_POLICY_LEARNED
        ? SESSION_POLICY_LEARNED
        : SESSION_POLICY_DETERMINISTIC,
    seed: typeof raw.seed === 'string' ? raw.seed : '',
    budgetMinutes,
    totalMinutes,
    items,
    categoryCoverage,
    warnings: Array.isArray(raw.warnings)
      ? raw.warnings.filter((w): w is SessionWarning => WARNING_CODES.includes(w as SessionWarning))
      : [],
  };
}

/**
 * Read the server's top-level `generationParams` provenance echo from a generate
 * response. Requires the identifying request fields (budgetMinutes + seed) so a
 * malformed or absent echo falls back to the client's request-shaped params.
 */
export function sessionParamsEcho(input: unknown): GenerateSessionParams | undefined {
  if (!isRecord(input) || !isRecord(input.generationParams)) return undefined;
  const raw = input.generationParams;
  if (typeof raw.budgetMinutes !== 'number' || !Number.isFinite(raw.budgetMinutes))
    return undefined;
  if (typeof raw.seed !== 'string' || !raw.seed) return undefined;
  const focus = Array.isArray(raw.focusCategories)
    ? raw.focusCategories.filter((c): c is string => typeof c === 'string')
    : undefined;
  return {
    budgetMinutes: raw.budgetMinutes,
    seed: raw.seed,
    ...(focus && focus.length > 0 ? { focusCategories: focus } : {}),
    ...(raw.difficulty === 'Easy' || raw.difficulty === 'Medium' || raw.difficulty === 'Hard'
      ? { difficulty: raw.difficulty }
      : {}),
    ...(typeof raw.includeMastered === 'boolean' ? { includeMastered: raw.includeMastered } : {}),
    ...(typeof raw.generatedAt === 'string' ? { generatedAt: raw.generatedAt } : {}),
    ...(typeof raw.policyVersion === 'string' ? { policyVersion: raw.policyVersion } : {}),
  };
}

/** Server-side session generation. `ok: false` when the API is unavailable or malformed. */
export async function generateSessionApi(
  params: GenerateSessionParams,
): Promise<PlatformResult<GeneratedSession>> {
  const res = await platformFetchResult<unknown>('/api/prep-plans/generate', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) return res;
  if (res.data == null) {
    return { ok: false, status: res.status, error: 'Empty generate response' };
  }
  const draft = toSessionDraft(res.data);
  if (draft == null) {
    return { ok: false, status: res.status, error: 'Malformed session draft' };
  }
  const echo = sessionParamsEcho(res.data);
  return {
    ok: true,
    status: res.status,
    data: echo ? { draft, generationParams: echo } : { draft },
  };
}

// ─── Guest/local adapters ─────────────────────────────────────────────────────

/**
 * Candidate pool for the client generator: drillable published problems, with
 * category ids mapped through the course grouping (spec correction #1 — never
 * topicId) and prerequisites injected from the unlock graph.
 *
 * `isPracticeBlocked` drops problems the viewer may read but not practise.
 * Omitting it pools everything, which is right for callers that have no viewer
 * in hand (tests, tooling).
 */
export function sessionPoolFromCatalog(
  catalog: Pick<Catalog, 'items'>,
  prereqs: ReadonlyMap<string, string[]>,
  isPracticeBlocked?: (itemId: string) => boolean,
): SessionCandidate[] {
  const pool: SessionCandidate[] = [];
  for (const item of catalog.items) {
    if (item.kind !== 'problem' || !item.pluginId) continue;
    // A session the viewer cannot run is not a session. Filtering at the pool
    // keeps the generator's budget and category balance honest, rather than
    // building a plan and having each item refuse at the door.
    if (isPracticeBlocked?.(item.id)) continue;
    pool.push({
      itemId: item.id,
      categoryId: courseGroupIdFor(item.courseId),
      ...(item.difficulty ? { difficulty: item.difficulty } : {}),
      ...(item.estimatedMinutes !== undefined ? { estimatedMinutes: item.estimatedMinutes } : {}),
      skillIds: item.skillIds,
      prereqItemIds: prereqs.get(item.id) ?? [],
      sortOrder: pool.length,
    });
  }
  return pool;
}

/** The slice of a local `ProblemStat` the session signals need. */
export interface LocalSessionStat {
  attempts: number;
  correct: number;
  /** Current streak. Zero after a miss. Omitted counts as zero. */
  streak?: number;
  mastered: boolean;
  lastAttemptAt?: number;
}

/**
 * Session signals from local progress: per-skill mastery is aggregate accuracy
 * `floor(correct/attempts*100 + 0.5)` across the pool items carrying the skill;
 * `lastCorrect` is the current streak: a miss sets streak to 0, so a high
 * lifetime accuracy must not hide the problem the learner just got wrong.
 */
export function sessionSignalsFromLocal(
  pool: readonly SessionCandidate[],
  stats: Record<string, LocalSessionStat>,
  dueReviewItemIds: string[],
): SessionSignals {
  const skillsByItem = new Map(pool.map((c) => [c.itemId, c.skillIds] as const));
  const progressByItem: Record<string, SessionItemProgress> = {};
  const bySkill = new Map<string, { attempts: number; correct: number }>();
  for (const [itemId, stat] of Object.entries(stats)) {
    if (stat.attempts <= 0 && !stat.mastered) continue;
    progressByItem[itemId] = {
      attempts: stat.attempts,
      mastered: stat.mastered,
      ...(stat.lastAttemptAt !== undefined ? { lastAttemptAt: stat.lastAttemptAt } : {}),
      lastCorrect: stat.attempts > 0 && (stat.streak ?? 0) > 0,
    };
    if (stat.attempts > 0) {
      for (const skillId of skillsByItem.get(itemId) ?? []) {
        const cell = bySkill.get(skillId) ?? { attempts: 0, correct: 0 };
        cell.attempts += stat.attempts;
        cell.correct += stat.correct;
        bySkill.set(skillId, cell);
      }
    }
  }
  const masteryBySkill: Record<string, number> = {};
  for (const [skillId, cell] of bySkill) {
    masteryBySkill[skillId] = Math.floor((cell.correct / cell.attempts) * 100 + 0.5);
  }
  return { dueReviewItemIds, masteryBySkill, progressByItem };
}
