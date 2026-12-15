import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type TiersLevel } from './engine/tiers';
import { TIERS_GAME_ID, LevelOrderGameProvider, useLevelOrderGame } from './LevelOrderGameProvider';
import { LevelOrderBoard } from './ui/LevelOrderBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './level-order.css';

const MODE_BADGE = { levels: 'level order', zigzag: 'zigzag', sideview: 'side view' } as const;

function LevelOrderDojoPageBody() {
  const game = useLevelOrderGame();
  const { level, state, tiers, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            {MODE_BADGE[level.mode]} · {level.arity === 'nary' ? 'n-ary' : 'binary'}
          </DojoBadge>
          <DojoBadge tone="default">
            level {Math.min(state.level + 1, tiers.length)} of {tiers.length} · sz {state.sz}
          </DojoBadge>
        </>
      }
      board={<LevelOrderBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function LevelOrderDojoPage({
  gameId = TIERS_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<TiersLevel> = {}) {
  return (
    <LevelOrderGameProvider gameId={gameId} levels={levels}>
      <LevelOrderDojoPageBody />
    </LevelOrderGameProvider>
  );
}
