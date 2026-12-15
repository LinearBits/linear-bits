import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type WallsLevel } from './engine/walls';
import { WALLS_GAME_ID, ShorterWallGameProvider, useWallsGame } from './ShorterWallGameProvider';
import { ShorterWallBoard } from './ui/ShorterWallBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './shorter-wall.css';

function ShorterWallDojoPageBody() {
  const game = useWallsGame();
  const { level, state, message, error } = game;
  // L and R included: the walls still in play, not the gap between the pointers.
  const standing = state.r - state.l + 1;
  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{level.mode === 'area' ? 'container' : 'rain'}</DojoBadge>
          <DojoBadge tone="default">{countLabel(standing, 'wall')} still standing</DojoBadge>
          <DojoBadge tone={state.done ? 'good' : 'default'}>
            {level.mode === 'area' ? `best ${state.best}` : `water ${state.water}`}
          </DojoBadge>
        </>
      }
      board={<ShorterWallBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function ShorterWallDojoPage({
  gameId = WALLS_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<WallsLevel> = {}) {
  return (
    <ShorterWallGameProvider gameId={gameId} levels={levels}>
      <ShorterWallDojoPageBody />
    </ShorterWallGameProvider>
  );
}
