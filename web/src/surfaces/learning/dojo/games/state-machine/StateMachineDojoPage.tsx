import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type TurnstileLevel } from './engine/turnstile';
import {
  TURNSTILE_GAME_ID,
  TurnstileGameProvider,
  useTurnstileGame,
} from './TurnstileGameProvider';
import { TurnstileBoard } from './ui/TurnstileBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './state-machine.css';

function StateMachineDojoPageBody() {
  const game = useTurnstileGame();
  const { level, state, total, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            step {Math.min(state.step + 1, level.steps)}/{level.steps}
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(level.states.length, 'gate')}</DojoBadge>
          <DojoBadge tone="default">standing {total}</DojoBadge>
        </>
      }
      board={<TurnstileBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function StateMachineDojoPage({
  gameId = TURNSTILE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<TurnstileLevel> = {}) {
  return (
    <TurnstileGameProvider gameId={gameId} levels={levels}>
      <StateMachineDojoPageBody />
    </TurnstileGameProvider>
  );
}
