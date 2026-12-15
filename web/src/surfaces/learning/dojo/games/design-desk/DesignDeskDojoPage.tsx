import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, occupiedCount, type DeskLevel } from './engine/desk';
import { DESK_GAME_ID, DeskGameProvider, useDeskGame } from './DeskGameProvider';
import { DeskBoard } from './ui/DeskBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './design-desk.css';

function DesignDeskDojoPageBody() {
  const game = useDeskGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            call {Math.min(state.opAt + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
          <DojoBadge tone="default">
            rooms {occupiedCount(state)}/{level.slots}
          </DojoBadge>
        </>
      }
      board={<DeskBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function DesignDeskDojoPage({
  gameId = DESK_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<DeskLevel> = {}) {
  return (
    <DeskGameProvider gameId={gameId} levels={levels}>
      <DesignDeskDojoPageBody />
    </DeskGameProvider>
  );
}
