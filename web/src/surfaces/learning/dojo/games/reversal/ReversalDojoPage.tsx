import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type FlipLevel } from './engine/flip';
import { FLIP_GAME_ID, ReversalGameProvider, useReversalGame } from './ReversalGameProvider';
import { ReversalBoard } from './ui/ReversalBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './reversal.css';

function ReversalDojoPageBody() {
  const game = useReversalGame();
  const { state, segments, swaps, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          {segments.length > 1 ? (
            <DojoBadge tone="muted">
              segment {Math.min(state.seg + 1, segments.length)}/{segments.length}
            </DojoBadge>
          ) : null}
          <DojoBadge tone="default">{countLabel(swaps, 'swap')}</DojoBadge>
        </>
      }
      board={<ReversalBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function ReversalDojoPage({
  gameId = FLIP_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<FlipLevel> = {}) {
  return (
    <ReversalGameProvider gameId={gameId} levels={levels}>
      <ReversalDojoPageBody />
    </ReversalGameProvider>
  );
}
