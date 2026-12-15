import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { LEVELS, guidedActionForWindow, type WindowLevel } from './engine/window';
import { WINDOW_GAME_ID, WindowGameProvider, useWindowGame } from './WindowGameProvider';
import { WindowBoard } from './ui/WindowBoard';
import { IntroCard, windowLegend } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './sliding-window.css';

function SlidingWindowDojoPageBody() {
  const game = useWindowGame();
  const { level, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={windowLegend(level)}
      guidedAction={game.showIntro || game.complete ? null : guidedActionForWindow(game.state)}
      status={null}
      board={<WindowBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function SlidingWindowDojoPage({
  gameId = WINDOW_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<WindowLevel> = {}) {
  return (
    <WindowGameProvider gameId={gameId} levels={levels}>
      <SlidingWindowDojoPageBody />
    </WindowGameProvider>
  );
}
