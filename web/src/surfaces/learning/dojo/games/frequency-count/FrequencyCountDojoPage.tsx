import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type TallyLevel, type TallyState } from './engine/tally';
import {
  MODE_NAME,
  TALLY_GAME_ID,
  FrequencyCountGameProvider,
  useTallyGame,
} from './FrequencyCountGameProvider';
import { TallyBoard } from './ui/TallyBoard';
import { IntroCard, keyLegendFor } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './frequency-count.css';

/**
 * How many rails this level walks, and which one the cursor is on. A spend
 * level walks the count pass and then one rail per demand, so "2/2" would be a
 * lie on a board the rail label itself calls "word 2 of 3".
 */
function passLabel(level: TallyLevel, state: TallyState): string {
  if (level.mode === 'spend' && level.demands.length > 1) {
    const total = 1 + level.demands.length;
    const at = state.phase === 'tally' ? 1 : Math.min(total, 2 + state.demandAt);
    return `pass ${at}/${total}`;
  }
  return `pass ${state.phase === 'tally' ? 1 : 2}/2`;
}

function FrequencyCountDojoPageBody() {
  const game = useTallyGame();
  const { level, state, message, error } = game;
  const secondPass = state.phase !== 'tally';
  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(level.mode)}
      status={
        <>
          <DojoBadge tone="muted">{passLabel(level, state)}</DojoBadge>
          <DojoBadge tone="default">{MODE_NAME[level.mode]}</DojoBadge>
          {!secondPass ? (
            <DojoBadge tone="default">
              {state.at} of {countLabel(level.source.length, 'item')} counted
            </DojoBadge>
          ) : null}
        </>
      }
      board={<TallyBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function FrequencyCountDojoPage({
  gameId = TALLY_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<TallyLevel> = {}) {
  return (
    <FrequencyCountGameProvider gameId={gameId} levels={levels}>
      <FrequencyCountDojoPageBody />
    </FrequencyCountGameProvider>
  );
}
