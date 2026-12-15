import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type ScoutLevel } from './engine/scout';
import { STAR_SCOUT_GAME_ID, StarScoutGameProvider, useScoutGame } from './StarScoutGameProvider';
import { ScoutBoard } from './ui/ScoutBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './star-scout.css';

function StarScoutDojoPageBody() {
  const game = useScoutGame();
  const { state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">open: {state.open.length}</DojoBadge>
          <DojoBadge tone="muted">closed: {state.closed.length}</DojoBadge>
        </>
      }
      board={<ScoutBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function StarScoutDojoPage({
  gameId = STAR_SCOUT_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<ScoutLevel> = {}) {
  return (
    <StarScoutGameProvider gameId={gameId} levels={levels}>
      <StarScoutDojoPageBody />
    </StarScoutGameProvider>
  );
}
