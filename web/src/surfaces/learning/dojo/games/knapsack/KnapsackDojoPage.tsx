import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { guidedActionForSack } from './engine/guidedAction';
import { LEVELS, type SackLevel } from './engine/sack';
import { SACK_GAME_ID, KnapsackGameProvider, itemNoun, useSackGame } from './KnapsackGameProvider';
import { KnapsackBoard } from './ui/KnapsackBoard';
import { IntroCard, keyLegendFor } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './knapsack.css';

function KnapsackDojoPageBody() {
  const game = useSackGame();
  const { level, state, message, error } = game;
  const swept = Math.min(state.item, level.items.length);
  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(level.mode)}
      guidedAction={game.showIntro ? null : guidedActionForSack(level, state)}
      status={
        <>
          <DojoBadge tone="muted">
            {level.mode === 'once' ? 'once only · sweep ←' : 'unbounded · sweep →'}
          </DojoBadge>
          <DojoBadge tone="default">
            {swept} of {countLabel(level.items.length, itemNoun(level))} swept
          </DojoBadge>
        </>
      }
      board={<KnapsackBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function KnapsackDojoPage({
  gameId = SACK_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SackLevel> = {}) {
  return (
    <KnapsackGameProvider gameId={gameId} levels={levels}>
      <KnapsackDojoPageBody />
    </KnapsackGameProvider>
  );
}
