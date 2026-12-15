import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, modeOf, type MergeLevel } from './engine/merge';
import { MERGE_GAME_ID, MergeGameProvider, useMergeGame } from './MergeGameProvider';
import { MergeBoard } from './ui/MergeBoard';
import { IntroCard, keyLegendFor } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './merge-sort.css';

function MergeSortDojoPageBody() {
  const game = useMergeGame();
  const { level, state, message, error } = game;
  const total = level.left.length + level.right.length;
  const intersect = modeOf(level) === 'intersect';
  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(level)}
      status={
        <>
          {intersect ? (
            <>
              <DojoBadge tone="muted">
                {state.leftAt + state.rightAt}/{total} read
              </DojoBadge>
              <DojoBadge tone="default">{state.output.length} shared</DojoBadge>
            </>
          ) : (
            <DojoBadge tone="muted">
              {state.output.length}/{total} merged
            </DojoBadge>
          )}
        </>
      }
      board={<MergeBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function MergeSortDojoPage({
  gameId = MERGE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<MergeLevel> = {}) {
  return (
    <MergeGameProvider gameId={gameId} levels={levels}>
      <MergeSortDojoPageBody />
    </MergeGameProvider>
  );
}
