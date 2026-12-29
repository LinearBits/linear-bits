export const PUSH_QUESTION_EVENT = 'linear-pad:push-question-to-board';

export interface PushQuestionDetail {
  text: string;
  category?: string | undefined;
  added?: number;
  deferred?: boolean;
  anyBoard?: boolean;
  targetRoom?: string;
  duplicate?: boolean;
}

export function pushQuestionSetToBoard(
  room: string,
  text: string,
): 'added' | 'duplicate' | 'blocked' {
  if (!room || !text.trim() || text.length > 4000) return 'blocked';
  const detail: PushQuestionDetail = { targetRoom: room, text };
  window.dispatchEvent(new CustomEvent(PUSH_QUESTION_EVENT, { detail }));
  if (detail.added === 1) return 'added';
  return detail.duplicate ? 'duplicate' : 'blocked';
}
