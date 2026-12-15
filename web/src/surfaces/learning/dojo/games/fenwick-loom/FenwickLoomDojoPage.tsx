import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type FenwickLevel } from './engine/fenwick';
import {
  FENWICK_LOOM_GAME_ID,
  FenwickLoomGameProvider,
  useFenwickGame,
} from './FenwickLoomGameProvider';
import { FenwickBoard } from './ui/FenwickBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './fenwick-loom.css';

function FenwickLoomDojoPageBody() {
  const game = useFenwickGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      guidedAction={game.guidedAction}
      status={
        <>
          <DojoBadge tone="default">
            op {Math.min(state.opIndex + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
        </>
      }
      board={<FenwickBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function FenwickLoomDojoPage({
  gameId = FENWICK_LOOM_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<FenwickLevel> = {}) {
  return (
    <FenwickLoomGameProvider gameId={gameId} levels={levels}>
      <FenwickLoomDojoPageBody />
    </FenwickLoomGameProvider>
  );
}
