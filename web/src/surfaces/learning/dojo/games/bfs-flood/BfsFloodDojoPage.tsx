import './bfs-flood.css';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type FloodLevel } from './engine/flood';
import { FLOOD_GAME_ID, FloodGameProvider, useFloodGame } from './FloodGameProvider';
import { FloodBoard } from './ui/FloodBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';

function BfsFloodDojoPageBody() {
  const game = useFloodGame();
  const { state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">queue {state.queue.length}</DojoBadge>
        </>
      }
      board={<FloodBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function BfsFloodDojoPage({
  gameId = FLOOD_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<FloodLevel> = {}) {
  return (
    <FloodGameProvider gameId={gameId} levels={levels}>
      <BfsFloodDojoPageBody />
    </FloodGameProvider>
  );
}
