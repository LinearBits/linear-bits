import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type PivotLevel } from './engine/pivot';
import { PIVOT_GAME_ID, PivotGameProvider, usePivotGame } from './PivotGameProvider';
import { PivotBoard } from './ui/PivotBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './quickselect.css';

function QuickselectDojoPageBody() {
  const game = usePivotGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">rank {level.k}</DojoBadge>
          <DojoBadge tone="default">
            window {state.hi - state.lo + 1}/{state.values.length}
          </DojoBadge>
        </>
      }
      board={<PivotBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function QuickselectDojoPage({
  gameId = PIVOT_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<PivotLevel> = {}) {
  return (
    <PivotGameProvider gameId={gameId} levels={levels}>
      <QuickselectDojoPageBody />
    </PivotGameProvider>
  );
}
