import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { LEVELS, type BisectLevel } from './engine/search';
import { BISECT_GAME_ID, BisectGameProvider, useBisectGame } from './BisectGameProvider';
import { BisectBoard } from './ui/BisectBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './binary-search.css';

function BinarySearchDojoPageBody() {
  const game = useBisectGame();
  const { message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      guidedAction={game.guidedAction}
      status={null}
      board={<BisectBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function BinarySearchDojoPage({
  gameId = BISECT_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<BisectLevel> = {}) {
  return (
    <BisectGameProvider gameId={gameId} levels={levels}>
      <BinarySearchDojoPageBody />
    </BisectGameProvider>
  );
}
