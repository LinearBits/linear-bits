import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type PulseLevel } from './engine/pulse';
import { PULSE_WAVE_GAME_ID, PulseWaveGameProvider, usePulseGame } from './PulseWaveGameProvider';
import { PulseBoard } from './ui/PulseBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './pulse-wave.css';

function PulseWaveDojoPageBody() {
  const game = usePulseGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            element {state.index + 1}/{level.nums.length}
          </DojoBadge>
          <DojoBadge tone="default">peak {state.bestSum}</DojoBadge>
        </>
      }
      board={<PulseBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function PulseWaveDojoPage({
  gameId = PULSE_WAVE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<PulseLevel> = {}) {
  return (
    <PulseWaveGameProvider gameId={gameId} levels={levels}>
      <PulseWaveDojoPageBody />
    </PulseWaveGameProvider>
  );
}
