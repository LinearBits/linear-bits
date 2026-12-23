import { ArrowRightIcon, RadioIcon } from 'lucide-react';
import { memo } from 'react';
import type { StudyBoardApi } from './useStudyBoardDocument';
import { studyBoardViewEqual } from './studyBoardViews';
import { studyNextProblem, studyNowProblem } from './studyBoardSelectors';

interface StudySessionPulseProps {
  board: StudyBoardApi;
  onOpenProblem: (problemId: string) => void;
}

/** Re-renders for the shelf and the focus — not for every edit to the board. */
export const StudySessionPulse = memo(
  StudySessionPulseView,
  studyBoardViewEqual<StudySessionPulseProps>(['ready', 'problems', 'focusId']),
);

function StudySessionPulseView({ board, onOpenProblem }: StudySessionPulseProps) {
  if (!board.ready || !board.problems.length) return null;
  const now = studyNowProblem(board);
  const next = studyNextProblem(board);
  if (!now && !next) return null;
  return (
    <div className="study-pulse" aria-label="Session now">
      {now ? (
        <button tabIndex={0} type="button" onClick={() => onOpenProblem(now.id)}>
          <RadioIcon size={13} />
          <span>
            Now · <strong>{now.title}</strong>
            {now.assignee ? ` · ${now.assignee}` : ''}
          </span>
        </button>
      ) : null}
      {next ? (
        <button tabIndex={0} type="button" onClick={() => onOpenProblem(next.id)}>
          <ArrowRightIcon size={13} />
          Next · {next.title}
        </button>
      ) : null}
    </div>
  );
}
