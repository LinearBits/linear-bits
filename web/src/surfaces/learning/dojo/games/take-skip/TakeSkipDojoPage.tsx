import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type ChooseLevel } from './engine/choose';
import { CHOOSE_GAME_ID, TakeSkipGameProvider, useTakeSkipGame } from './TakeSkipGameProvider';
import { TakeSkipBoard } from './ui/TakeSkipBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './take-skip.css';

function TakeSkipDojoPageBody() {
  const game = useTakeSkipGame();
  const { level, state, remaining, expectedCount, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">
            {countLabel(state.ledger.length, 'answer')} of {expectedCount}
          </DojoBadge>
          {level.mode === 'choose' ? (
            <DojoBadge tone="default">
              path {state.path.length}/{level.k}
            </DojoBadge>
          ) : null}
          {level.mode === 'budget' ? (
            <DojoBadge tone="default">
              {remaining} of {level.target} left
            </DojoBadge>
          ) : null}
        </>
      }
      board={<TakeSkipBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function TakeSkipDojoPage({
  gameId = CHOOSE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<ChooseLevel> = {}) {
  return (
    <TakeSkipGameProvider gameId={gameId} levels={levels}>
      <TakeSkipDojoPageBody />
    </TakeSkipGameProvider>
  );
}
