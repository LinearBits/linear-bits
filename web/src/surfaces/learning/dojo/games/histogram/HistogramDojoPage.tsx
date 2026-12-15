import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type ValleyLevel } from './engine/valley';
import { VALLEY_GAME_ID, HistogramGameProvider, useHistogramGame } from './HistogramGameProvider';
import { HistogramBoard } from './ui/HistogramBoard';
import { IntroCard, keyLegendFor } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './histogram.css';

function HistogramDojoPageBody() {
  const game = useHistogramGame();
  const { level, state, phase, rows, message, error } = game;
  const area = level.mode === 'area';
  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(level.mode)}
      status={
        <>
          <DojoBadge tone="muted">{phase === 'done' ? 'settled' : phase}</DojoBadge>
          {rows > 1 ? (
            <DojoBadge tone="default">
              row {Math.min(state.row + 1, rows)}/{rows}
            </DojoBadge>
          ) : null}
          <DojoBadge tone="default">
            {area ? `best ${state.best}` : countLabel(state.stack.length, 'chunk')}
          </DojoBadge>
        </>
      }
      board={<HistogramBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function HistogramDojoPage({
  gameId = VALLEY_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<ValleyLevel> = {}) {
  return (
    <HistogramGameProvider gameId={gameId} levels={levels}>
      <HistogramDojoPageBody />
    </HistogramGameProvider>
  );
}
