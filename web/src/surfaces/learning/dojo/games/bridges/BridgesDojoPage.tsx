import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type FaultLineLevel } from './engine/faultline';
import {
  FAULTLINE_GAME_ID,
  FaultLineGameProvider,
  useFaultLineGame,
} from './FaultLineGameProvider';
import { FaultLineBoard } from './ui/FaultLineBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './bridges.css';

function BridgesDojoPageBody() {
  const game = useFaultLineGame();
  const { level, state, message, error } = game;
  const numbered = state.disc.filter((arrival) => arrival > 0).length;
  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            {numbered}/{level.nodes} numbered
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(state.bridges.length, 'fault line')}</DojoBadge>
        </>
      }
      board={<FaultLineBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function BridgesDojoPage({
  gameId = FAULTLINE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<FaultLineLevel> = {}) {
  return (
    <FaultLineGameProvider gameId={gameId} levels={levels}>
      <BridgesDojoPageBody />
    </FaultLineGameProvider>
  );
}
