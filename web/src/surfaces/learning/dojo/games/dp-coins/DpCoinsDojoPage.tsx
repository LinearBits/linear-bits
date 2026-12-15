import './dp-coins.css';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { LEVELS, type ForgeLevel } from './engine/forge';
import { FORGE_GAME_ID, ForgeGameProvider, useForgeGame } from './ForgeGameProvider';
import { ForgeBoard, ForgeBanner } from './ui/ForgeBoard';
import { IntroCard, coinLegend } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';

function DpCoinsDojoPageBody() {
  const game = useForgeGame();
  const { level, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={coinLegend(level)}
      status={
        <>
          <ForgeBanner />
        </>
      }
      board={<ForgeBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function DpCoinsDojoPage({
  gameId = FORGE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<ForgeLevel> = {}) {
  return (
    <ForgeGameProvider gameId={gameId} levels={levels}>
      <DpCoinsDojoPageBody />
    </ForgeGameProvider>
  );
}
