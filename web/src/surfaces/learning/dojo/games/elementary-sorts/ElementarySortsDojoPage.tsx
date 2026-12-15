import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, MODE_NAME, type RippleLevel } from './engine/ripple';
import {
  RIPPLE_GAME_ID,
  ElementarySortsGameProvider,
  useRippleGame,
} from './ElementarySortsGameProvider';
import { RippleBoard } from './ui/RippleBoard';
import { IntroCard, keyLegendFor } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './elementary-sorts.css';

function ElementarySortsDojoPageBody() {
  const game = useRippleGame();
  const { state, mode, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(mode)}
      status={
        <>
          <DojoBadge tone="muted">{MODE_NAME[mode]}</DojoBadge>
          <DojoBadge tone="default">{countLabel(state.comparisons, 'comparison')}</DojoBadge>
          <DojoBadge tone="default">{countLabel(state.swaps, 'swap')}</DojoBadge>
        </>
      }
      board={<RippleBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function ElementarySortsDojoPage({
  gameId = RIPPLE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<RippleLevel> = {}) {
  return (
    <ElementarySortsGameProvider gameId={gameId} levels={levels}>
      <ElementarySortsDojoPageBody />
    </ElementarySortsGameProvider>
  );
}
