import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type OdometerLevel } from './engine/odometer';
import {
  ODOMETER_GAME_ID,
  ProductEnumGameProvider,
  useProductEnumGame,
} from './ProductEnumGameProvider';
import { ProductEnumBoard } from './ui/ProductEnumBoard';
import { IntroCard, keyLegend } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './product-enum.css';

function ProductEnumDojoPageBody() {
  const game = useProductEnumGame();
  const { level, state, wheel, total, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegend(level, wheel)}
      status={
        <>
          <DojoBadge tone="muted">
            wheel {Math.min(wheel, level.slots.length - 1) + 1}/{level.slots.length}
          </DojoBadge>
          <DojoBadge tone="default">
            {state.visited} of {countLabel(total, 'reading')}
          </DojoBadge>
        </>
      }
      board={<ProductEnumBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function ProductEnumDojoPage({
  gameId = ODOMETER_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<OdometerLevel> = {}) {
  return (
    <ProductEnumGameProvider gameId={gameId} levels={levels}>
      <ProductEnumDojoPageBody />
    </ProductEnumGameProvider>
  );
}
