import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type BucketLevel } from './engine/buckets';
import { BUCKETS_GAME_ID, BucketGameProvider, useBucketGame } from './BucketGameProvider';
import { BucketBoard } from './ui/BucketBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './hash-map.css';

function HashMapDojoPageBody() {
  const game = useBucketGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">m = {level.buckets}</DojoBadge>
          <DojoBadge tone="muted">
            op {Math.min(state.opAt + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
        </>
      }
      board={<BucketBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function HashMapDojoPage({
  gameId = BUCKETS_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<BucketLevel> = {}) {
  return (
    <BucketGameProvider gameId={gameId} levels={levels}>
      <HashMapDojoPageBody />
    </BucketGameProvider>
  );
}
