import { useCallback } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { boardPushMessage } from './board/boardPushFeedback';
import { pushQuestionToBoard } from './board/boardPushEvents';
import { useRailSnapshot } from './board/railSnapshot';
import { recordEvent } from './console/sessionTimeline';
import { setActiveCue } from './console/studioStore';

interface SendQuestionResult {
  /** Cards the open board added (0: none open, read-only, or not allowed). */
  added: number;
  /** What to tell the sender. */
  message: string;
}

interface SendToBoard {
  canSend: boolean;
  /** True when the open board added the question card. */
  sendQuestion: (text: string, category?: string) => boolean;
  /** The same send, with what to say about it. */
  pushQuestion: (text: string, category?: string) => SendQuestionResult;
}

const NOT_ALLOWED = 'Only the host can add questions to the shared board';

/** A question card landed (sent or dragged): the timeline beat and the live cue. */
export function markQuestionSent(text: string, runtime: AppRuntime = currentAppRuntime()): void {
  recordEvent('question', text.slice(0, 80), undefined, runtime);
  setActiveCue(
    {
      id: `cue-${Date.now()}`,
      text: text.slice(0, 120),
      at: Date.now(),
      asked: false,
    },
    runtime,
  );
}

/**
 * The one way a question reaches the board (the question bank, prep, the
 * console, the command palette): a question card on the open board, stamped
 * as a timeline beat and the live cue once it landed.
 */
export function useSendToBoard(): SendToBoard {
  const runtime = useAppRuntime();
  const collab = useCanvasCollabOptional();
  const rail = useRailSnapshot();

  // Questions land on the shared board as question cards (the board adds them
  // for whoever may edit it: the host in a room, anyone on a solo board, a
  // guest the open board takes cards from — a study board's editors).
  const boardTakesCards = !!rail.present && rail.canEdit === true && rail.available !== false;
  const canSend = !collab?.isCollaborating || collab.isHost || boardTakesCards;

  const pushQuestion = useCallback(
    (text: string, category?: string): SendQuestionResult => {
      if (!canSend) return { added: 0, message: NOT_ALLOWED };
      const added = pushQuestionToBoard(text, category || undefined);
      if (added > 0) markQuestionSent(text, runtime);
      return { added, message: boardPushMessage(added, 1) };
    },
    [canSend, runtime],
  );

  const sendQuestion = useCallback(
    (text: string, category?: string) => pushQuestion(text, category).added > 0,
    [pushQuestion],
  );

  return { canSend, sendQuestion, pushQuestion };
}
