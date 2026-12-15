import { useMemo } from 'react';
import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { legalKeys } from '../engine/weave';
import { useWeaveGame } from '../WeaveGameProvider';
import { keyLegendFor } from './keyLegend';
import { recurrenceFor } from './WeaveBoard';

export function IntroCard() {
  const game = useWeaveGame();
  const { level } = game;
  const keys = useMemo(() => legalKeys(level), [level]);
  const legend = useMemo(() => keyLegendFor(level), [level]);

  // Only some floors branch. A counting floor with no hole in it runs one key
  // the whole way down, so promising a choice there would be a lie.
  const choice =
    keys.length > 1
      ? 'so the only thing left to decide is which rule this square runs.'
      : 'so every square runs that one rule — reading the three neighbours behind it is the whole job.';

  return (
    <DojoGameIntro
      game={game}
      keys={legend}
      detail={`This floor: ${recurrenceFor(level)}. The loom picks the square for you — row by row — ${choice}`}
    />
  );
}
