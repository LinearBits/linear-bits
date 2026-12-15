import './dijkstra.css';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type SignalLevel } from './engine/signal';
import { SIGNAL_GAME_ID, SignalGameProvider, useSignalGame } from './SignalGameProvider';
import { SignalBoard } from './ui/SignalBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';

function DijkstraDojoPageBody() {
  const game = useSignalGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">
            settled {state.settled.length}/{level.nodes.length}
          </DojoBadge>
        </>
      }
      board={<SignalBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function DijkstraDojoPage({
  gameId = SIGNAL_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SignalLevel> = {}) {
  return (
    <SignalGameProvider gameId={gameId} levels={levels}>
      <DijkstraDojoPageBody />
    </SignalGameProvider>
  );
}
