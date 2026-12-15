import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { countLabel } from '@/lib/utils/plural';
import { LEVELS, type PressLevel } from './engine/press';
import { PRESS_GAME_ID, PressGameProvider, usePressGame } from './PressGameProvider';
import { PressBoard } from './ui/PressBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './string-scan.css';

function StringScanDojoPageBody() {
  const game = usePressGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            op {Math.min(state.opAt + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(state.tray.length, 'run')} stamped</DojoBadge>
        </>
      }
      board={<PressBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function StringScanDojoPage({
  gameId = PRESS_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<PressLevel> = {}) {
  return (
    <PressGameProvider gameId={gameId} levels={levels}>
      <StringScanDojoPageBody />
    </PressGameProvider>
  );
}
