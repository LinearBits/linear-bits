import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type SpanLevel } from './engine/span';
import { SPAN_GAME_ID, SpanGameProvider, useSpanGame } from './SpanGameProvider';
import { SpanBoard } from './ui/SpanBoard';
import { IntroCard, keyLegend } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './interval-dp.css';

function IntervalDpDojoPageBody() {
  const game = useSpanGame();
  const { level, state, cells, span, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegend(level.mode)}
      status={
        <>
          <DojoBadge tone="muted">
            arch {Math.min(state.at + 1, cells)}/{cells}
          </DojoBadge>
          <DojoBadge tone="default">{span ? `span ${span}` : 'hall up'}</DojoBadge>
        </>
      }
      board={<SpanBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function IntervalDpDojoPage({
  gameId = SPAN_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SpanLevel> = {}) {
  return (
    <SpanGameProvider gameId={gameId} levels={levels}>
      <IntervalDpDojoPageBody />
    </SpanGameProvider>
  );
}
