import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type PatrolLevel } from './engine/patrol';
import { PATROL_GAME_ID, PatrolGameProvider, usePatrolGame } from './PatrolGameProvider';
import { PatrolBoard } from './ui/PatrolBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './matrix-walk.css';

function MatrixWalkDojoPageBody() {
  const game = usePatrolGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{level.law}</DojoBadge>
          <DojoBadge tone="default">
            {state.visited}/{level.rows * level.cols} stamped
          </DojoBadge>
        </>
      }
      board={<PatrolBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function MatrixWalkDojoPage({
  gameId = PATROL_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<PatrolLevel> = {}) {
  return (
    <PatrolGameProvider gameId={gameId} levels={levels}>
      <MatrixWalkDojoPageBody />
    </PatrolGameProvider>
  );
}
