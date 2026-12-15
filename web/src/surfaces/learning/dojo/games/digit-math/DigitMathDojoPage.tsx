import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type DigitsLevel } from './engine/digits';
import { DIGITS_GAME_ID, DigitsGameProvider, useDigitsGame } from './DigitsGameProvider';
import { DigitsBoard } from './ui/DigitsBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './digit-math.css';

function DigitMathDojoPageBody() {
  const game = useDigitsGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            op {Math.min(state.opAt + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
          <DojoBadge tone="default">carry {state.carry}</DojoBadge>
        </>
      }
      board={<DigitsBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function DigitMathDojoPage({
  gameId = DIGITS_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<DigitsLevel> = {}) {
  return (
    <DigitsGameProvider gameId={gameId} levels={levels}>
      <DigitMathDojoPageBody />
    </DigitsGameProvider>
  );
}
