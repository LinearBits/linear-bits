import { randomId } from '@linearbits/shared/randomId';
import { platformFetchResult } from './platformClient';
import {
  LEARNING_AI_POLICY_VERSION as SHARED_LEARNING_AI_POLICY_VERSION,
  type LearningAICitation,
  type LearningAIConfirmedTool,
  type LearningAIHistoryEntry,
  type LearningAIHistoryResponse,
  type LearningAIMode,
  type LearningAIPendingToolConfirmation,
  type LearningAIRequest as SharedLearningAIRequest,
  type LearningAIResponse as SharedLearningAIResponse,
  type LearningAIToolStep,
} from '@linearbits/shared/api/learningContracts';

const LEARNING_AI_POLICY_VERSION = SHARED_LEARNING_AI_POLICY_VERSION;
const LEARNING_AI_TIMEOUT_MS = 10_000;
/** A review reads a whole solution; the server can take past 10 s, and a reply it charged for must not be dropped. */
const SOLUTION_REVIEW_TIMEOUT_MS = 30_000;

const LEARNER_AI_MODES = [
  'socratic_hint',
  'wrong_answer_explanation',
  'quiz_me',
  'test_feedback',
  'review_brief',
  'concept_explanation',
  'worked_example',
  'invariant_check',
  'edge_case_probe',
  'complexity_coach',
  'approach_compare',
  'debug_strategy',
  'recall_drill',
  'teach_back',
  'study_plan',
  'solution_review',
] as const satisfies readonly LearningAIMode[];

/** The server's cap, in UTF-8 bytes, on the learner source a solution review reads. */
const SOLUTION_REVIEW_MAX_BYTES = 5600;

/** Whether a solution is short enough for a review; longer code is never cut. */
export function solutionReviewFits(code: string): boolean {
  return new TextEncoder().encode(code.trim()).length <= SOLUTION_REVIEW_MAX_BYTES;
}

export type LearnerAiMode = Extract<LearningAIMode, (typeof LEARNER_AI_MODES)[number]>;

const learnerAiModeSet: ReadonlySet<string> = new Set(LEARNER_AI_MODES);

type LearningAiFallbackReason =
  'not_opted_in' | 'not_grounded' | 'quota_exceeded' | 'solution_leakage' | 'unavailable';

export interface LearningAiRequest extends Omit<SharedLearningAIRequest, 'mode'> {
  mode: LearnerAiMode;
  language?: string;
  persona?: string;
  /** The learner's accepted source; sent only with `solution_review`. */
  code?: string;
}

export interface LearningAiResponse extends Omit<SharedLearningAIResponse, 'mode'> {
  mode: LearnerAiMode;
}

export interface LearningAiFallbackContext {
  title: string;
  learningObjectives: readonly string[];
  skillIds: readonly string[];
  testSummary?: {
    passed: number;
    total: number;
    latest: 'idle' | 'passed' | 'failed' | 'error' | 'unverified';
  };
}

export interface LearningAiResult extends Omit<LearningAiResponse, 'quotaRemaining'> {
  quotaRemaining: number | null;
}

export type { LearningAIConfirmedTool, LearningAIPendingToolConfirmation, LearningAIToolStep };

function localRequestId(): string {
  return randomId();
}

export function createLearningAiRequest(
  mode: LearnerAiMode,
  itemId: string,
  optIn: boolean,
  options?: {
    prompt?: string;
    hintLevel?: number;
    forceRefresh?: boolean;
    useTools?: boolean;
    confirmedTool?: LearningAIConfirmedTool;
  },
): LearningAiRequest {
  return {
    requestId: localRequestId(),
    optIn,
    mode,
    itemId,
    ...(options?.prompt?.trim() ? { prompt: options.prompt } : {}),
    ...(options?.hintLevel != null ? { hintLevel: options.hintLevel } : {}),
    ...(options?.forceRefresh === true ? { forceRefresh: true } : {}),
    ...(options?.useTools === true ? { useTools: true } : {}),
    ...(options?.confirmedTool ? { confirmedTool: options.confirmedTool } : {}),
  };
}

/** Build an allow-listed payload so private or accidental caller fields can never cross the wire. */
export function learningAiWirePayload(request: LearningAiRequest): LearningAiRequest {
  const prompt = request.prompt
    ?.split('')
    .map((character) => {
      const code = character.charCodeAt(0);
      return code <= 31 || code === 127 ? ' ' : character;
    })
    .join('')
    .trim()
    .slice(0, 320);
  const hintLevel =
    request.mode === 'socratic_hint' && request.hintLevel != null
      ? Math.max(1, Math.min(3, Math.round(request.hintLevel)))
      : undefined;
  const confirmedSource = request.confirmedTool?.source.trim() ?? '';
  const confirmedName = request.confirmedTool?.name.trim() ?? '';
  const confirmedTool: LearningAIConfirmedTool | undefined =
    confirmedSource && confirmedName
      ? {
          source: confirmedSource.slice(0, 200),
          name: confirmedName.slice(0, 200),
          ...(request.confirmedTool?.arguments !== undefined
            ? { arguments: request.confirmedTool.arguments }
            : {}),
        }
      : undefined;
  return {
    requestId: request.requestId.trim().slice(0, 120),
    optIn: request.optIn === true,
    mode: request.mode,
    itemId: request.itemId.trim().slice(0, 160),
    ...(prompt ? { prompt } : {}),
    ...(hintLevel != null ? { hintLevel } : {}),
    ...(request.forceRefresh === true ? { forceRefresh: true } : {}),
    ...(request.useTools === true || confirmedTool ? { useTools: true } : {}),
    ...(confirmedTool ? { confirmedTool } : {}),
    ...(request.language ? { language: request.language.trim().slice(0, 40) } : {}),
    ...(request.persona ? { persona: request.persona.trim().slice(0, 120) } : {}),
    ...(request.mode === 'solution_review' &&
    request.code?.trim() &&
    solutionReviewFits(request.code)
      ? { code: request.code.trim() }
      : {}),
  };
}

function primaryObjective(context: LearningAiFallbackContext): string {
  return (
    context.learningObjectives.find((objective) => objective.trim()) ??
    `Explain the core reasoning behind ${context.title}.`
  );
}

function readableSkills(context: LearningAiFallbackContext): string {
  const skills = context.skillIds
    .map((skill) => skill.replaceAll('-', ' ').trim())
    .filter(Boolean)
    .slice(0, 3);
  return skills.length ? skills.join(', ') : context.title;
}

function deterministicText(request: LearningAiRequest, context: LearningAiFallbackContext): string {
  const objective = primaryObjective(context);
  switch (request.mode) {
    case 'socratic_hint': {
      const level = Math.max(1, Math.min(3, Math.round(request.hintLevel ?? 1)));
      if (level === 1) {
        return `Hint 1 · Name the invariant before writing code. Start from this goal: ${objective} What must remain true after each step?`;
      }
      if (level === 2) {
        return `Hint 2 · Turn the invariant into three operations: initialize the state, update it once, then state the stopping condition. Test that plan on the smallest non-trivial example.`;
      }
      return `Hint 3 · Trace one edge case by hand and locate the first step where your invariant could break. Repair that transition, then rerun the canonical tests.`;
    }
    case 'wrong_answer_explanation':
      return `Compare the selected choice with this objective: ${objective} Identify the exact word or assumption that conflicts with the invariant, then explain why the best choice preserves it.`;
    case 'quiz_me':
      return `Retrieval check · Without looking back, explain this in your own words: ${objective} Then give one edge case that would expose a broken implementation.`;
    case 'test_feedback': {
      const summary = context.testSummary;
      if (!summary || summary.total === 0 || summary.latest === 'idle') {
        return `Run at least one canonical case first. Then classify the failure as initialization, state update, boundary, or output-shape mismatch—without changing multiple things at once.`;
      }
      if (summary.passed === summary.total) {
        return `All ${summary.total} canonical cases pass. Before moving on, explain why the invariant covers the smallest input, a boundary input, and the general case.`;
      }
      return `${summary.passed} of ${summary.total} canonical cases pass. Preserve the passing behavior, trace the latest ${summary.latest} case, and compare the first divergent state with your invariant.`;
    }
    case 'review_brief':
      return `Review brief · Focus on ${readableSkills(context)}. Recall the invariant, solve one small example without notes, explain ${objective.toLowerCase()}, then schedule a later review after a successful independent run.`;
    case 'concept_explanation':
      return `Concept guide · In ${context.title}, start with this goal: ${objective} Explain the idea in everyday words, then name the condition that makes it useful.`;
    case 'worked_example':
      return `Worked-example guide · Choose the smallest valid example for ${context.title}. Record the state before and after each step, and check how each step serves this goal: ${objective}`;
    case 'invariant_check':
      return `Invariant check · State what must remain true while solving ${context.title}. Check it at initialization, after one update, and at termination against this goal: ${objective}`;
    case 'edge_case_probe':
      return `Edge-case probe · For ${context.title}, test the smallest valid input, a boundary input, and a case that challenges your chosen state. For each, ask whether this still holds: ${objective}`;
    case 'complexity_coach':
      return `Complexity guide · Count how many times each input element is visited and how much extra state is kept. Give separate time and space bounds for your approach to ${context.title}.`;
    case 'approach_compare':
      return `Approach comparison · Name two plausible strategies for ${context.title}. Compare their invariant, work per input, extra memory, and the case where each is easier to reason about.`;
    case 'debug_strategy':
      return `Debug plan · Reproduce the smallest failing case for ${context.title}, find the first state that differs from your expectation, and change one transition before rerunning the canonical tests.`;
    case 'recall_drill':
      return `Recall drill · Close your notes. State the key idea for ${context.title}, trace one small case, and explain one boundary case from memory before checking yourself.`;
    case 'teach_back':
      return `Teach-back prompt · Explain ${context.title} to a new learner: the goal, the state you track, why each update preserves it, and one mistake to avoid. Then compare your explanation with this objective: ${objective}`;
    case 'study_plan':
      return `Study plan · Review ${readableSkills(context)}, recall the key idea without notes, solve one small case, run the canonical tests, and revisit ${context.title} after an independent attempt.`;
    case 'solution_review':
      return `Self-review · Reread your accepted ${context.title} solution as an interviewer would: name the invariant, the smallest and largest inputs it must survive, its time and space cost, and one line you would rename or simplify.`;
  }
}

function localFallback(
  request: LearningAiRequest,
  context: LearningAiFallbackContext,
  reason: LearningAiFallbackReason,
): LearningAiResult {
  return {
    contractVersion: 1,
    requestId: request.requestId,
    mode: request.mode,
    text: deterministicText(request, context),
    citations: [],
    fallback: true,
    fallbackReason: reason,
    policyVersion: LEARNING_AI_POLICY_VERSION,
    canPublish: false,
    canCertifyMastery: false,
    canGradeHighStakes: false,
    quotaRemaining: null,
    audit: {
      policyVersion: LEARNING_AI_POLICY_VERSION,
      provider: 'local-deterministic',
      requestedAt: new Date().toISOString(),
    },
  };
}

function isLearnerMode(value: unknown): value is LearnerAiMode {
  return typeof value === 'string' && learnerAiModeSet.has(value);
}

function isFallbackReason(value: unknown): value is LearningAiFallbackReason {
  return (
    value === 'not_opted_in' ||
    value === 'not_grounded' ||
    value === 'quota_exceeded' ||
    value === 'solution_leakage' ||
    value === 'unavailable'
  );
}

function validCitation(value: unknown): value is LearningAICitation {
  if (!value || typeof value !== 'object') return false;
  const citation = value as Partial<LearningAICitation>;
  return (
    typeof citation.id === 'string' &&
    citation.id.trim().length > 0 &&
    typeof citation.title === 'string' &&
    citation.title.trim().length > 0 &&
    (citation.url === undefined || typeof citation.url === 'string')
  );
}

function validResponse(value: unknown, request: LearningAiRequest): value is LearningAiResponse {
  if (!value || typeof value !== 'object') return false;
  const response = value as Partial<LearningAiResponse>;
  const audit = response.audit as Partial<LearningAiResponse['audit']> | undefined;
  return (
    response.contractVersion === 1 &&
    response.requestId === request.requestId &&
    isLearnerMode(response.mode) &&
    response.mode === request.mode &&
    typeof response.text === 'string' &&
    response.text.trim().length > 0 &&
    response.text.length <= 8_000 &&
    Array.isArray(response.citations) &&
    response.citations.every(validCitation) &&
    typeof response.fallback === 'boolean' &&
    (response.fallbackReason === undefined || isFallbackReason(response.fallbackReason)) &&
    response.policyVersion === LEARNING_AI_POLICY_VERSION &&
    response.canPublish === false &&
    response.canCertifyMastery === false &&
    response.canGradeHighStakes === false &&
    (response.quotaRemaining === undefined ||
      (typeof response.quotaRemaining === 'number' &&
        Number.isFinite(response.quotaRemaining) &&
        response.quotaRemaining >= 0)) &&
    (response.historyId === undefined ||
      (typeof response.historyId === 'string' && response.historyId.trim().length > 0)) &&
    (response.cacheSource === undefined ||
      response.cacheSource === 'account' ||
      response.cacheSource === 'shared') &&
    typeof audit?.policyVersion === 'string' &&
    typeof audit.provider === 'string' &&
    typeof audit.requestedAt === 'string'
  );
}

function validHistoryEntry(value: unknown, itemId: string): value is LearningAIHistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<LearningAIHistoryEntry>;
  return (
    typeof entry.id === 'string' &&
    entry.id.length > 0 &&
    typeof entry.itemId === 'string' &&
    entry.itemId === itemId &&
    isLearnerMode(entry.mode) &&
    (entry.hintLevel === undefined ||
      (entry.mode === 'socratic_hint' &&
        Number.isInteger(entry.hintLevel) &&
        entry.hintLevel >= 1 &&
        entry.hintLevel <= 3)) &&
    typeof entry.text === 'string' &&
    entry.text.trim().length > 0 &&
    entry.text.length <= 8_000 &&
    Array.isArray(entry.citations) &&
    entry.citations.every(validCitation) &&
    entry.policyVersion === LEARNING_AI_POLICY_VERSION &&
    typeof entry.provider === 'string' &&
    typeof entry.createdAt === 'string'
  );
}

export async function listLearningAiHistory(
  itemId: string,
  options?: { signal?: AbortSignal },
): Promise<LearningAIHistoryEntry[]> {
  const result = await platformFetchResult<LearningAIHistoryResponse>(
    `/api/learning/ai/history?itemId=${encodeURIComponent(itemId)}&limit=20`,
    options?.signal ? { signal: options.signal } : {},
  );
  if (!result.ok || !result.data || !Array.isArray(result.data.entries)) {
    throw new Error('Saved guidance could not load.');
  }
  return result.data.entries.filter((entry) => validHistoryEntry(entry, itemId));
}

export async function deleteLearningAiHistory(id?: string): Promise<void> {
  const path = id
    ? `/api/learning/ai/history/${encodeURIComponent(id)}`
    : '/api/learning/ai/history';
  const result = await platformFetchResult<unknown>(path, { method: 'DELETE' });
  if (!result.ok) throw new Error('Saved guidance could not be deleted.');
}

/** Conservative client guard: a hint response may guide reasoning but never contain solution code. */
export function hintLooksLikeSolution(text: string): boolean {
  return (
    /```/.test(text) ||
    /\b(full|complete|final)\s+(solution|implementation|answer)\b/i.test(text) ||
    /\b(func|function|class)\s+[A-Za-z_$][\w$]*\s*[\s<(]/.test(text) ||
    /(?:^|\n)\s*(?:return|SELECT|WITH)\s+.{12,}/i.test(text)
  );
}

export async function requestLearningAi(
  request: LearningAiRequest,
  context: LearningAiFallbackContext,
  options?: { signal?: AbortSignal },
): Promise<LearningAiResult> {
  const externalSignal = options?.signal;
  if (externalSignal?.aborted) throw new DOMException('AI request canceled', 'AbortError');
  const payload = learningAiWirePayload(request);
  if (!payload.optIn) return localFallback(payload, context, 'not_opted_in');
  if (!payload.requestId || !payload.itemId || !isLearnerMode(payload.mode)) {
    return localFallback(payload, context, 'unavailable');
  }

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onAbort, { once: true });
  if (externalSignal?.aborted) onAbort();
  const timeout = globalThis.setTimeout(
    () => controller.abort(),
    payload.mode === 'solution_review' || payload.useTools || payload.confirmedTool
      ? SOLUTION_REVIEW_TIMEOUT_MS
      : LEARNING_AI_TIMEOUT_MS,
  );
  const result = await platformFetchResult<LearningAiResponse>('/api/learning/ai', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal: controller.signal,
  })
    .catch(() => null)
    .finally(() => {
      globalThis.clearTimeout(timeout);
      externalSignal?.removeEventListener('abort', onAbort);
    });
  if (externalSignal?.aborted) throw new DOMException('AI request canceled', 'AbortError');
  if (!result?.ok) {
    const quota =
      result?.status === 402 ||
      result?.status === 429 ||
      /quota|usage_limit_reached/i.test(result?.error ?? '') ||
      result?.error === 'quota_exceeded';
    return localFallback(payload, context, quota ? 'quota_exceeded' : 'unavailable');
  }
  if (!validResponse(result.data, payload)) {
    return localFallback(payload, context, 'unavailable');
  }
  if (payload.mode === 'socratic_hint' && hintLooksLikeSolution(result.data.text)) {
    return localFallback(payload, context, 'not_grounded');
  }
  return {
    ...result.data,
    quotaRemaining:
      typeof result.data.quotaRemaining === 'number' ? result.data.quotaRemaining : null,
    text: result.data.text.trim(),
    citations: result.data.citations.map((citation) => ({
      id: citation.id.trim(),
      title: citation.title.trim(),
      ...(citation.url?.trim() ? { url: citation.url.trim() } : {}),
    })),
  };
}
