import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type OrbitLevel } from './engine/orbit';
import {
  ORBIT_CHASE_GAME_ID,
  OrbitChaseGameProvider,
  useOrbitGame,
} from './OrbitChaseGameProvider';
import { OrbitBoard } from './ui/OrbitBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './orbit-chase.css';

function OrbitChaseDojoPageBody() {
  const game = useOrbitGame();
  const { state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">
            {state.phase === 'rendezvous'
              ? 'Phase 1: Collision'
              : state.phase === 'locate'
                ? 'Phase 2: Entrance'
                : 'Solved'}
          </DojoBadge>
        </>
      }
      board={<OrbitBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function OrbitChaseDojoPage({
  gameId = ORBIT_CHASE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<OrbitLevel> = {}) {
  return (
    <OrbitChaseGameProvider gameId={gameId} levels={levels}>
      <OrbitChaseDojoPageBody />
    </OrbitChaseGameProvider>
  );
}
