import { memo, type ReactNode } from 'react';
import { InterviewConsoleBar } from '@/surfaces/career/interview/console/InterviewConsoleBar';
import { StudyBoardChrome } from '../study/StudyBoardChrome';
import type { BoardView } from './BoardViewSwitch';

const MemoInterviewConsoleBar = memo(InterviewConsoleBar);

interface InterviewBoardChromeProps {
  studyBoard: boolean;
  boardView: BoardView;
  onBoardViewChange: (view: BoardView) => void;
  /** The board itself. */
  children: ReactNode;
}

/** The room around the board: the transport on top, the board below it. */
export function InterviewBoardChrome({
  studyBoard,
  boardView,
  onBoardViewChange,
  children,
}: InterviewBoardChromeProps) {
  if (studyBoard) {
    return (
      <StudyBoardChrome boardView={boardView} onBoardViewChange={onBoardViewChange}>
        {children}
      </StudyBoardChrome>
    );
  }
  return (
    <div className="interview-room flex h-full min-h-0 w-full flex-col">
      <h1 className="sr-only">Collaboration</h1>
      <MemoInterviewConsoleBar boardView={boardView} onBoardViewChange={onBoardViewChange} />
      <div className="flex min-h-0 flex-1">{children}</div>
    </div>
  );
}
