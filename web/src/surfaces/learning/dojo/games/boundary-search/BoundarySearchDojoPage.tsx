import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, faceOf, type VergeLevel } from './engine/verge';
import {
  VERGE_GAME_ID,
  BoundarySearchGameProvider,
  useBoundarySearchGame,
} from './BoundarySearchGameProvider';
import { BoundarySearchBoard } from './ui/BoundarySearchBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './boundary-search.css';

function BoundarySearchDojoPageBody() {
  const game = useBoundarySearchGame();
  const { level, state, firstTrue, empty, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{firstTrue ? 'first lit' : 'last lit'}</DojoBadge>
          <DojoBadge tone="default">
            {empty ? 'range empty' : `${countLabel(state.hi - state.lo + 1, 'card')} live`}
          </DojoBadge>
          <DojoBadge tone={state.candidate === null ? 'muted' : 'good'}>
            slot {state.candidate === null ? '—' : faceOf(level, state.candidate)}
          </DojoBadge>
        </>
      }
      board={<BoundarySearchBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function BoundarySearchDojoPage({
  gameId = VERGE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<VergeLevel> = {}) {
  return (
    <BoundarySearchGameProvider gameId={gameId} levels={levels}>
      <BoundarySearchDojoPageBody />
    </BoundarySearchGameProvider>
  );
}
