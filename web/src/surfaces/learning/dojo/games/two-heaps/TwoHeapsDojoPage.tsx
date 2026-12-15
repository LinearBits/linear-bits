import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type SeesawLevel } from './engine/seesaw';
import { SEESAW_GAME_ID, TwoHeapsGameProvider, useTwoHeapsGame } from './TwoHeapsGameProvider';
import { TwoHeapsBoard } from './ui/TwoHeapsBoard';
import { IntroCard, keyLegend } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './two-heaps.css';

function TwoHeapsDojoPageBody() {
  const game = useTwoHeapsGame();
  const { level, state, readCount, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegend(level.policy)}
      status={
        <>
          <DojoBadge tone="muted">
            op {Math.min(state.opIndex + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
          <DojoBadge tone="default">
            {state.answers.length} of{' '}
            {countLabel(readCount, level.policy === 'rank' ? 'Get' : 'median')}
          </DojoBadge>
        </>
      }
      board={<TwoHeapsBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function TwoHeapsDojoPage({
  gameId = SEESAW_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SeesawLevel> = {}) {
  return (
    <TwoHeapsGameProvider gameId={gameId} levels={levels}>
      <TwoHeapsDojoPageBody />
    </TwoHeapsGameProvider>
  );
}
