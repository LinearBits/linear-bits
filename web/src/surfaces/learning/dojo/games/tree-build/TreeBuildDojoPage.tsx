import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type PlantLevel } from './engine/plant';
import {
  PLANT_GAME_ID,
  SOURCE_NAME,
  TreeBuildGameProvider,
  useTreeBuildGame,
} from './TreeBuildGameProvider';
import { TreeBuildBoard } from './ui/TreeBuildBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './tree-build.css';

function TreeBuildDojoPageBody() {
  const game = useTreeBuildGame();
  const { level, state, total, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{SOURCE_NAME[level.mode]}</DojoBadge>
          <DojoBadge tone="default">
            {state.planted} of {countLabel(total, 'node')} planted
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(state.sealed, 'null')} sealed</DojoBadge>
        </>
      }
      board={<TreeBuildBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function TreeBuildDojoPage({
  gameId = PLANT_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<PlantLevel> = {}) {
  return (
    <TreeBuildGameProvider gameId={gameId} levels={levels}>
      <TreeBuildDojoPageBody />
    </TreeBuildGameProvider>
  );
}
