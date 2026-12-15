import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, declaredCount, type ForkLevel } from './engine/fork';
import { FORK_GAME_ID, LcaGameProvider, useForkGame } from './LcaGameProvider';
import { LcaBoard } from './ui/LcaBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './lca.css';

const PHASE_LABEL = { fold: 'fold', legs: 'legs', done: 'settled' } as const;

function LcaDojoPageBody() {
  const game = useForkGame();
  const { level, state, message, error } = game;
  const sealed = state.legLengths.filter((leg) => leg !== null).length;
  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{level.fold === 'stop' ? 'binary' : 'n-ary'}</DojoBadge>
          {/* The phase is worth a badge only where it moves: a level with no
                legs never leaves the fold until it is over. */}
          {level.legs ? <DojoBadge tone="muted">{PHASE_LABEL[state.phase]}</DojoBadge> : null}
          <DojoBadge tone="default">{countLabel(declaredCount(state), 'node')} reported</DojoBadge>
          {level.legs ? <DojoBadge tone="default">{sealed} of 2 legs</DojoBadge> : null}
        </>
      }
      board={<LcaBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function LcaDojoPage({
  gameId = FORK_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<ForkLevel> = {}) {
  return (
    <LcaGameProvider gameId={gameId} levels={levels}>
      <LcaDojoPageBody />
    </LcaGameProvider>
  );
}
