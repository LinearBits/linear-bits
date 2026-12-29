import { useCallback, useEffect } from 'react';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { interviewQuestionPath } from '@/lib/navigation/interviewQuestionRoute';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { FlattenedInterviewQuestion } from '@/content/techInterviewQuestions';

const handoffToken = createRuntimeToken<{ itemId: string | null }>('learn/question-handoff');

/** Reopen just the panel that passed a question to the bank, once on return. */
export function useQuestionHandoff(
  itemId: string,
  question: FlattenedInterviewQuestion | undefined,
) {
  const handoff = useAppRuntime().get(handoffToken, (runtime) => {
    const state = { itemId: null as string | null };
    runtime.onAccountReset(() => {
      state.itemId = null;
    });
    return state;
  });
  const returning = Boolean(question && handoff.itemId === itemId);
  useEffect(() => {
    if (returning) handoff.itemId = null;
  }, [handoff, returning]);
  const openBank = useCallback(() => {
    if (!question) return;
    handoff.itemId = itemId;
    navigateToAppUrl(interviewQuestionPath(question.skill.id, question.id));
  }, [handoff, itemId, question]);
  return { returning, openBank };
}
