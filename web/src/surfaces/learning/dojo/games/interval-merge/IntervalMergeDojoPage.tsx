import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type FuseLevel } from './engine/fuse';
import { FUSE_GAME_ID, IntervalMergeGameProvider, useFuseGame } from './IntervalMergeGameProvider';
import { IntervalMergeBoard } from './ui/IntervalMergeBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './interval-merge.css';

const LAW_LABEL = { merge: 'merge', coverage: 'coverage', insert: 'insert' } as const;

function IntervalMergeDojoPageBody() {
  const game = useFuseGame();
  const { level, state, message, error } = game;
  const consumed = state.phase === 'sort' ? state.placed.length : state.cursor;
  const total = level.intervals.length;
  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{LAW_LABEL[level.mode]}</DojoBadge>
          <DojoBadge tone="default">
            {state.phase === 'sort'
              ? `${consumed} of ${total} placed`
              : `${consumed} of ${total} swept`}
          </DojoBadge>
          {level.mode === 'coverage' ? (
            <DojoBadge tone="good">{countLabel(state.total, 'integer')}</DojoBadge>
          ) : (
            <DojoBadge tone="good">{countLabel(state.tray.length, 'stamped group')}</DojoBadge>
          )}
        </>
      }
      board={<IntervalMergeBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function IntervalMergeDojoPage({
  gameId = FUSE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<FuseLevel> = {}) {
  return (
    <IntervalMergeGameProvider gameId={gameId} levels={levels}>
      <IntervalMergeDojoPageBody />
    </IntervalMergeGameProvider>
  );
}
