import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type ChainLevel } from './engine/chain';
import { CHAIN_GAME_ID, ChainGameProvider, keyLegendFor, useChainGame } from './ChainGameProvider';
import { ChainBoard } from './ui/ChainBoard';
import { IntroCard } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './linked-list.css';

function LinkedListDojoPageBody() {
  const game = useChainGame();
  const { level, hint, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(level)}
      status={
        <>
          <DojoBadge tone="default">{level.mode}</DojoBadge>
          <DojoBadge tone="muted">next: {hint}</DojoBadge>
        </>
      }
      board={<ChainBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function LinkedListDojoPage({
  gameId = CHAIN_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<ChainLevel> = {}) {
  return (
    <ChainGameProvider gameId={gameId} levels={levels}>
      <LinkedListDojoPageBody />
    </ChainGameProvider>
  );
}
