import './backtrack.css';
import { AlertTriangleIcon } from 'lucide-react';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge, DojoKbd } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type QueensLevel } from './engine/queens';
import {
  BACKTRACK_GAME_ID,
  BacktrackGameProvider,
  useBacktrackGame,
} from './BacktrackGameProvider';
import { QueensBoard } from './ui/QueensBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';

function StatusChips() {
  const { showHint } = useBacktrackGame();
  return <>{showHint ? <DojoBadge tone="good">hints on</DojoBadge> : null}</>;
}

function StageMessage() {
  const { message, error, showHint, deadEnd } = useBacktrackGame();
  const text = message ?? (showHint ? 'Green-ringed squares are safe in the open row.' : '');
  return (
    <div className="flex flex-col items-center gap-1.5">
      {deadEnd ? (
        <div className="flex items-center gap-2 rounded-[var(--radius)] border border-bad/30 bg-badbg px-3 py-1.5 text-sm font-medium text-bad">
          <AlertTriangleIcon className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            Dead end — every column is attacked. Backtrack with{' '}
            <DojoKbd className="mx-0.5">u</DojoKbd>
          </span>
        </div>
      ) : null}
      <DojoMessage tone={error ? 'bad' : 'neutral'}>{text}</DojoMessage>
    </div>
  );
}

function BacktrackDojoPageBody() {
  const game = useBacktrackGame();
  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={<StatusChips />}
      board={<QueensBoard />}
      message={<StageMessage />}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function BacktrackDojoPage({
  gameId = BACKTRACK_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<QueensLevel> = {}) {
  return (
    <BacktrackGameProvider gameId={gameId} levels={levels}>
      <BacktrackDojoPageBody />
    </BacktrackGameProvider>
  );
}
