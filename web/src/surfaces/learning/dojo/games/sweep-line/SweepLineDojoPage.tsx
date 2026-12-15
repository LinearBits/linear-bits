import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type HorizonLevel } from './engine/horizon';
import { HORIZON_GAME_ID, HorizonGameProvider, useHorizonGame } from './HorizonGameProvider';
import { HorizonBoard } from './ui/HorizonBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './sweep-line.css';

function SweepLineDojoPageBody() {
  const game = useHorizonGame();
  const { state, events, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            event {Math.min(state.at + 1, events.length)}/{events.length}
          </DojoBadge>
          <DojoBadge tone="default">best {state.best}</DojoBadge>
        </>
      }
      board={<HorizonBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function SweepLineDojoPage({
  gameId = HORIZON_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<HorizonLevel> = {}) {
  return (
    <HorizonGameProvider gameId={gameId} levels={levels}>
      <SweepLineDojoPageBody />
    </HorizonGameProvider>
  );
}
