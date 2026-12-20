import { EMPTY_RESPONSE_ERROR_MESSAGE, requestAbortScope } from '@linearbits/shared/api';
import { platformFetchResult, type PlatformResult } from './platformClient';

/** The server's verdict on one committed Pattern Quest answer. */
export interface PatternQuestAnswerVerdict {
  correct: boolean;
  correctChoiceId: string;
  explain: string;
  contentVersion: string;
}

/**
 * Ask the server to judge one Pattern Quest pick. The checkpoint payload never
 * carries the answer key, so this is the only source of right/wrong and of the
 * explanation. It records nothing — a POST only because it carries a body, so
 * it is never replayed and each call owns its own signal.
 *
 * A 200 that is not a whole verdict is reported as a failure: installing it
 * would mark an answer the server never judged.
 */
export async function checkPatternQuestAnswer(
  checkpointId: string,
  answer: { questionId: string; choiceId: string; expectedContentVersion: string },
  init: { signal?: AbortSignal } = {},
): Promise<PlatformResult<PatternQuestAnswerVerdict>> {
  const scope = requestAbortScope(init.signal, 8_000);
  let result: PlatformResult<PatternQuestAnswerVerdict>;
  try {
    result = await platformFetchResult<PatternQuestAnswerVerdict>(
      `/api/content/checkpoints/${encodeURIComponent(checkpointId)}/answer`,
      { method: 'POST', body: JSON.stringify(answer), signal: scope.signal },
    );
  } finally {
    scope.cleanup();
  }
  if (!result.ok) return result;
  const verdict = result.data;
  if (
    !verdict ||
    typeof verdict.correct !== 'boolean' ||
    typeof verdict.correctChoiceId !== 'string' ||
    !verdict.correctChoiceId ||
    typeof verdict.explain !== 'string' ||
    typeof verdict.contentVersion !== 'string'
  ) {
    return { ok: false, status: result.status, error: EMPTY_RESPONSE_ERROR_MESSAGE };
  }
  return result;
}
