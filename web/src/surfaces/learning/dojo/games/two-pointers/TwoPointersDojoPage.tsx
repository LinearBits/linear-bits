import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { LEVELS, guidedActionForPincer, type PincerLevel } from './engine/pincer';
import { PINCER_GAME_ID, PincerGameProvider, usePincerGame } from './PincerGameProvider';
import { PincerBoard } from './ui/PincerBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './two-pointers.css';

function TwoPointersDojoPageBody() {
  const game = usePincerGame();
  const { level, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      guidedAction={
        game.showIntro || game.complete ? null : guidedActionForPincer(level, game.state)
      }
      status={null}
      board={<PincerBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function TwoPointersDojoPage({
  gameId = PINCER_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<PincerLevel> = {}) {
  return (
    <PincerGameProvider gameId={gameId} levels={levels}>
      <TwoPointersDojoPageBody />
    </PincerGameProvider>
  );
}
