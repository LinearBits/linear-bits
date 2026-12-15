import { useMemo } from 'react';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, interiorCount, type WeaveLevel } from './engine/weave';
import { WEAVE_GAME_ID, WeaveGameProvider, useWeaveGame } from './WeaveGameProvider';
import { WeaveBoard } from './ui/WeaveBoard';
import { IntroCard } from './ui/IntroCard';
import { keyLegendFor } from './ui/keyLegend';
import { CompleteCard } from './ui/CompleteCard';
import './grid-dp.css';

function GridDpDojoPageBody() {
  const game = useWeaveGame();
  const { level, state, message, error } = game;
  const squares = interiorCount(level);
  // The controls strip lists this floor's keys, never the whole key set.
  const controls = useMemo(() => keyLegendFor(level), [level]);
  return (
    <DojoGamePage
      game={game}
      controls={controls}
      status={
        <>
          <DojoBadge tone="muted">
            square {Math.min(state.at + 1, squares)}/{squares}
          </DojoBadge>
          <DojoBadge tone="default">
            {level.rows}×{level.cols} interior
          </DojoBadge>
        </>
      }
      board={<WeaveBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function GridDpDojoPage({
  gameId = WEAVE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<WeaveLevel> = {}) {
  return (
    <WeaveGameProvider gameId={gameId} levels={levels}>
      <GridDpDojoPageBody />
    </WeaveGameProvider>
  );
}
