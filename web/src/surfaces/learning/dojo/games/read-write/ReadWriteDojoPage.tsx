import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type CompactLevel } from './engine/compact';
import { COMPACT_GAME_ID, ReadWriteGameProvider, useReadWriteGame } from './ReadWriteGameProvider';
import { ReadWriteBoard } from './ui/ReadWriteBoard';
import { IntroCard, keyLegendFor } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './read-write.css';

function ReadWriteDojoPageBody() {
  const game = useReadWriteGame();
  const { level, state, phase, writes, message, error } = game;
  const n = state.row.length;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(level.mode)}
      status={
        <>
          <DojoBadge tone="muted">
            {phase === 'scan'
              ? `read ${state.r}/${n}`
              : phase === 'fill'
                ? 'zero-fill'
                : phase === 'answer'
                  ? 'return k'
                  : 'settled'}
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(writes, 'write')}</DojoBadge>
        </>
      }
      board={<ReadWriteBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function ReadWriteDojoPage({
  gameId = COMPACT_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<CompactLevel> = {}) {
  return (
    <ReadWriteGameProvider gameId={gameId} levels={levels}>
      <ReadWriteDojoPageBody />
    </ReadWriteGameProvider>
  );
}
