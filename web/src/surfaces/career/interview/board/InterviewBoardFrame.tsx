import { type ReactNode, type RefObject } from 'react';
import { LockIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

function LockOverlay({ onUnlock }: { onUnlock: (() => void) | null }) {
  return (
    <div className="board-lock-overlay pointer-events-none absolute inset-x-0 top-3 z-[6] flex justify-center">
      <div
        role="status"
        className="pointer-events-auto flex items-center gap-2 rounded-full border border-edge bg-[var(--surface-glass)] px-3 py-1.5 shadow-theme-md backdrop-blur-xl"
      >
        <LockIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
        <span className={cn('font-medium text-ink2', chromeText.xs)}>
          {onUnlock ? 'Board locked' : 'The host locked the board'}
        </span>
        {onUnlock ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onUnlock}
            className="rounded-full bg-accent px-2.5 py-0.5 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
          >
            Unlock
          </button>
        ) : null}
      </div>
    </div>
  );
}

interface InterviewBoardFrameProps {
  studyBoard: boolean;
  stageRef: RefObject<HTMLDivElement | null>;
  /** The room is locked: the board is read-only for everyone but the host. */
  lock: boolean;
  /** Null for a guest: the host's lock is theirs to lift. */
  onUnlock: (() => void) | null;
  /** The board, the Tools view and the room's overlays. */
  children: ReactNode;
}

/**
 * The board area. `canvas-console` scopes the interview panel tokens the
 * interviewer tool cards (scorecard, questions, notes…) are styled with.
 */
export function InterviewBoardFrame({
  studyBoard,
  stageRef,
  lock,
  onUnlock,
  children,
}: InterviewBoardFrameProps) {
  return (
    <div
      ref={stageRef}
      role="group"
      aria-label={studyBoard ? 'Study board' : 'Collaboration board'}
      className={cn('relative min-h-0 flex-1 bg-bg', !studyBoard && 'canvas-console')}
    >
      {children}
      {lock && <LockOverlay onUnlock={onUnlock} />}
    </div>
  );
}
