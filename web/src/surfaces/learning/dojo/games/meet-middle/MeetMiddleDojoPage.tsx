import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type HalvesLevel } from './engine/halves';
import { HALVES_GAME_ID, HalvesGameProvider, useHalvesGame } from './HalvesGameProvider';
import { HalvesBoard } from './ui/HalvesBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './meet-middle.css';

const PHASE_STEP = { enumerate: 1, sort: 2, match: 3, done: 3 } as const;

function MeetMiddleDojoPageBody() {
  const game = useHalvesGame();
  const { level, state, left, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            phase {PHASE_STEP[state.phase]}/{level.phases}
          </DojoBadge>
          <DojoBadge tone="default">
            {countLabel(state.leftSums.length, 'left sum')} of {2 ** left.length}
          </DojoBadge>
        </>
      }
      board={<HalvesBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function MeetMiddleDojoPage({
  gameId = HALVES_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<HalvesLevel> = {}) {
  return (
    <HalvesGameProvider gameId={gameId} levels={levels}>
      <MeetMiddleDojoPageBody />
    </HalvesGameProvider>
  );
}
