import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type SpliceLevel } from './engine/splice';
import { SPLICE_GAME_ID, ListSpliceGameProvider, useSpliceGame } from './ListSpliceGameProvider';
import { ListSpliceBoard } from './ui/ListSpliceBoard';
import { IntroCard, keyLegend } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './list-splice.css';

const MODE_LABEL = {
  lru: 'LRU cache',
  kth: 'doubly linked',
  josephus: 'singly linked ring',
  sortedRing: 'sorted ring',
} as const;

function ListSpliceDojoPageBody() {
  const game = useSpliceGame();
  const { level, state, liveOp, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegend(level.mode)}
      status={
        <>
          <DojoBadge tone="muted">{MODE_LABEL[level.mode]}</DojoBadge>
          {level.mode === 'lru' ? (
            <DojoBadge tone={state.size > (level.capacity ?? 0) ? 'bad' : 'default'}>
              {state.size} of {level.capacity} · op{' '}
              {Math.min(state.opIndex + 1, level.ops?.length ?? 0)}/{level.ops?.length ?? 0}
              {liveOp ? ` · ${liveOp.kind} ${liveOp.key}` : ''}
            </DojoBadge>
          ) : level.mode === 'sortedRing' ? (
            <DojoBadge tone="default">
              insert {Math.min(state.opIndex + 1, level.inserts?.length ?? 0)}/
              {level.inserts?.length ?? 0}
            </DojoBadge>
          ) : (
            <DojoBadge tone={state.back ? 'bad' : 'default'}>
              count {state.step} of {level.k}
              {state.back ? ' · back write owed' : ''}
            </DojoBadge>
          )}
        </>
      }
      board={<ListSpliceBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function ListSpliceDojoPage({
  gameId = SPLICE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SpliceLevel> = {}) {
  return (
    <ListSpliceGameProvider gameId={gameId} levels={levels}>
      <ListSpliceDojoPageBody />
    </ListSpliceGameProvider>
  );
}
