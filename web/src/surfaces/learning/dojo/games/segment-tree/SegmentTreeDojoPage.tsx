import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type SentinelLevel } from './engine/sentinel';
import { SENTINEL_GAME_ID, SentinelGameProvider, useSentinelGame } from './SentinelGameProvider';
import { SentinelBoard } from './ui/SentinelBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './segment-tree.css';

function SegmentTreeDojoPageBody() {
  const game = useSentinelGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            op {Math.min(state.opAt + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
          <DojoBadge tone="default">root {state.built[1] ? state.sums[1] : '—'}</DojoBadge>
        </>
      }
      board={<SentinelBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function SegmentTreeDojoPage({
  gameId = SENTINEL_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SentinelLevel> = {}) {
  return (
    <SentinelGameProvider gameId={gameId} levels={levels}>
      <SegmentTreeDojoPageBody />
    </SentinelGameProvider>
  );
}
