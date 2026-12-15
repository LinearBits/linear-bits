import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type BitsLevel } from './engine/bits';
import { BITS_GAME_ID, BitsGameProvider, useBitsGame } from './BitsGameProvider';
import { BitsBoard } from './ui/BitsBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './bitwise.css';

function BitwiseDojoPageBody() {
  const game = useBitsGame();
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
          <DojoBadge tone="default">{countLabel(level.width, 'lamp')}</DojoBadge>
        </>
      }
      board={<BitsBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function BitwiseDojoPage({
  gameId = BITS_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<BitsLevel> = {}) {
  return (
    <BitsGameProvider gameId={gameId} levels={levels}>
      <BitwiseDojoPageBody />
    </BitsGameProvider>
  );
}
