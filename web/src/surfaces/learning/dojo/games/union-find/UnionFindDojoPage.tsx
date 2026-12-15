import './union-find.css';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type UfLevel } from './engine/dsu';
import { UNION_FIND_GAME_ID, BridgeGameProvider, useBridgeGame } from './BridgeGameProvider';
import { HarborBoard, OpQueue } from './ui/HarborBoard';
import { IntroCard, keyLegend } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';

function StatusChips() {
  const { level, opIndex } = useBridgeGame();
  return (
    <>
      <DojoBadge tone="muted">
        op {Math.min(opIndex + 1, level.ops.length)}/{level.ops.length}
      </DojoBadge>
      <OpQueue />
    </>
  );
}

function UnionFindDojoPageBody() {
  const game = useBridgeGame();
  const { level, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegend(level)}
      status={<StatusChips />}
      board={<HarborBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function UnionFindDojoPage({
  gameId = UNION_FIND_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<UfLevel> = {}) {
  return (
    <BridgeGameProvider gameId={gameId} levels={levels}>
      <UnionFindDojoPageBody />
    </BridgeGameProvider>
  );
}
