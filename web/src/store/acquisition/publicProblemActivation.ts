import { pagePath } from '@/lib/navigation/appRoute';
import { FREE_PRACTICE_RECALL_CONTRACT } from '@/lib/freePracticeContract';
import { pushAttempts, type AttemptRow } from '@/platform/api/learningApi';
import { recordAttempt } from '@/store/persistence/progress';
import { stableLearningEventId } from '@/store/persistence/learningEventQueue';
import type { SyncResult } from '@/lib/network/syncResult';
import {
  clearPublicProblemActivation,
  completePublicProblemFirstRun,
  completePublicProblemSignIn,
  isPublicItemId,
  MAX_AGE_MS,
  readPublicProblemActivation,
  readSessionJson,
  recallOutcome,
  recallStorageKey,
  resetPublicProblemActivationForTests,
  VERSION,
  writePending,
  type PublicProblemActivation,
} from './publicProblemActivationState';

export {
  clearPublicProblemActivation,
  completePublicProblemFirstRun,
  completePublicProblemSignIn,
  readPublicProblemActivation,
  resetPublicProblemActivationForTests,
  type PublicProblemActivation,
};

/** Capture the recall result before the account sheet or OAuth redirect takes over. */
export function capturePublicProblemActivation(search?: string): PublicProblemActivation | null {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(search ?? location.search);
  const itemId = params.get('item')?.trim() ?? '';
  if (params.get('recall') !== 'public' || !isPublicItemId(itemId)) return null;
  const raw = readSessionJson(recallStorageKey(itemId));
  if (!raw || typeof raw !== 'object') return null;
  const answer = (raw as { answer?: unknown }).answer;
  const completedAt = (raw as { completedAt?: unknown }).completedAt;
  if (typeof answer !== 'string' || !answer.trim() || typeof completedAt !== 'string') return null;
  const completedMs = Date.parse(completedAt);
  if (
    !Number.isFinite(completedMs) ||
    Date.now() - completedMs > MAX_AGE_MS ||
    completedMs > Date.now() + 5 * 60 * 1000
  ) {
    return null;
  }

  const existing = readPublicProblemActivation();
  if (existing?.itemId === itemId && existing.recallCompletedAt === completedAt) return existing;

  const contract = FREE_PRACTICE_RECALL_CONTRACT[itemId];
  const pending: PublicProblemActivation = {
    version: VERSION,
    itemId,
    pattern: contract.pattern,
    recallAnswer: answer.trim().slice(0, 2000),
    recallOutcome: recallOutcome(
      answer,
      contract.answer,
      'acceptedAnswers' in contract ? contract.acceptedAnswers : [],
    ),
    recallCompletedAt: completedAt,
    returnPath: `${pagePath('workspace')}?item=${encodeURIComponent(itemId)}&focus=problem&recall=public`,
    localProgressRecorded: true,
    recallImported: false,
  };
  // Persist the one-shot latch first: multiple AuthButton mounts cannot count
  // the same public answer as multiple local attempts.
  writePending(pending);
  recordAttempt(itemId, pending.recallOutcome === 'correct');
  return pending;
}

export function pendingPublicRecallAttempt(): AttemptRow | null {
  const pending = readPublicProblemActivation();
  if (!pending || pending.recallImported) return null;
  return {
    id: stableLearningEventId(`public-recall-v1|${pending.itemId}|${pending.recallCompletedAt}`),
    problemId: pending.itemId,
    kind: 'recall',
    correct: pending.recallOutcome === 'correct',
    detail: { source: 'public_problem', version: VERSION },
    createdAt: pending.recallCompletedAt,
  };
}

/** Persist the public recall under the newly authenticated account, idempotently. */
export async function importPendingPublicRecall(): Promise<SyncResult | null> {
  const attempt = pendingPublicRecallAttempt();
  if (!attempt) return null;
  const result = await pushAttempts([attempt]);
  if (!result.ok) return result;
  const pending = readPublicProblemActivation();
  if (pending && pending.itemId === attempt.problemId) {
    writePending({ ...pending, recallImported: true });
  }
  return result;
}
