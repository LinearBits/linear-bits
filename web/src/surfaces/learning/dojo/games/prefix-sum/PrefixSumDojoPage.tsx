import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type LedgerLevel } from './engine/ledger';
import { LEDGER_GAME_ID, LedgerGameProvider, useLedgerGame } from './LedgerGameProvider';
import { LedgerBoard } from './ui/LedgerBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './prefix-sum.css';

function PrefixSumDojoPageBody() {
  const game = useLedgerGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            query {Math.min(state.queryAt + 1, level.queries.length)}/{level.queries.length}
          </DojoBadge>
          <DojoBadge tone="default">
            built {state.prefix.length - 1}/{level.values.length}
          </DojoBadge>
        </>
      }
      board={<LedgerBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function PrefixSumDojoPage({
  gameId = LEDGER_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<LedgerLevel> = {}) {
  return (
    <LedgerGameProvider gameId={gameId} levels={levels}>
      <PrefixSumDojoPageBody />
    </LedgerGameProvider>
  );
}
