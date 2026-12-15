import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type StairLevel } from './engine/stair';
import { STAIR_GAME_ID, StaircaseGameProvider, useStairGame } from './StaircaseGameProvider';
import { StaircaseBoard } from './ui/StaircaseBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './staircase.css';

function StaircaseDojoPageBody() {
  const game = useStairGame();
  const { level, state, live, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            {level.mode === 'ones' ? 'leftmost 1' : `key ${level.key}`}
          </DojoBadge>
          <DojoBadge tone="default">
            {countLabel(live, 'cell')} live of {level.rows * level.cols}
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(state.retired.length, 'compare')}</DojoBadge>
        </>
      }
      board={<StaircaseBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function StaircaseDojoPage({
  gameId = STAIR_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<StairLevel> = {}) {
  return (
    <StaircaseGameProvider gameId={gameId} levels={levels}>
      <StaircaseDojoPageBody />
    </StaircaseGameProvider>
  );
}
