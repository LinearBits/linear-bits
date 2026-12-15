import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type MaskLevel } from './engine/mask';
import { MASK_GAME_ID, MaskGameProvider, useMaskGame } from './MaskGameProvider';
import { MaskBoard } from './ui/MaskBoard';
import { IntroCard, keyLegend } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './bitmask.css';

function BitmaskDojoPageBody() {
  const game = useMaskGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegend(level.n)}
      status={
        <>
          <DojoBadge tone="muted">
            op {Math.min(state.opAt + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(level.n, 'dial')}</DojoBadge>
        </>
      }
      board={<MaskBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function BitmaskDojoPage({
  gameId = MASK_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<MaskLevel> = {}) {
  return (
    <MaskGameProvider gameId={gameId} levels={levels}>
      <BitmaskDojoPageBody />
    </MaskGameProvider>
  );
}
