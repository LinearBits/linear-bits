import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type CanopyLevel } from './engine/canopy';
import { CANOPY_GAME_ID, CanopyGameProvider, useCanopyGame } from './CanopyGameProvider';
import { CanopyBoard } from './ui/CanopyBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './tree-walk.css';

function TreeWalkDojoPageBody() {
  const game = useCanopyGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">{level.order}</DojoBadge>
          <DojoBadge tone="muted">
            {state.visited.length}/{level.nodes.length} visited
          </DojoBadge>
        </>
      }
      board={<CanopyBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function TreeWalkDojoPage({
  gameId = CANOPY_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<CanopyLevel> = {}) {
  return (
    <CanopyGameProvider gameId={gameId} levels={levels}>
      <TreeWalkDojoPageBody />
    </CanopyGameProvider>
  );
}
