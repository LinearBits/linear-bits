import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type CarryLevel } from './engine/carry';
import {
  CARRY_GAME_ID,
  RunningScanGameProvider,
  useRunningScanGame,
} from './RunningScanGameProvider';
import { RunningScanBoard } from './ui/RunningScanBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './running-scan.css';

const CELL_NOUN = { stock: 'day', product: 'value', reach: 'cell' } as const;

function RunningScanDojoPageBody() {
  const game = useRunningScanGame();
  const { level, state, message, error } = game;
  const n = level.nums.length;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND[level.mode]}
      status={
        <>
          <DojoBadge tone="muted">
            {level.mode === 'stock'
              ? 'carry minP · best'
              : level.mode === 'product'
                ? 'carry hi · lo · best'
                : 'carry reach'}
          </DojoBadge>
          <DojoBadge tone="default">
            {Math.min(state.i, n)} of {countLabel(n, CELL_NOUN[level.mode])} read
          </DojoBadge>
        </>
      }
      board={<RunningScanBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function RunningScanDojoPage({
  gameId = CARRY_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<CarryLevel> = {}) {
  return (
    <RunningScanGameProvider gameId={gameId} levels={levels}>
      <RunningScanDojoPageBody />
    </RunningScanGameProvider>
  );
}
