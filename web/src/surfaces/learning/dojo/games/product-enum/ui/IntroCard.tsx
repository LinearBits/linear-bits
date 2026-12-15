import { countLabel } from '@/lib/utils/plural';
import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useProductEnumGame } from '../ProductEnumGameProvider';
import { MAX_MENU, type OdometerLevel } from '../engine/odometer';

/**
 * The legend follows the OPEN wheel, the way the touch pad does — not the row.
 * Wheels on one row may list different numbers of candidates (digit 6 has three
 * letters, digit 9 has four), a key the open wheel does not have is refused,
 * and a refused key costs an action — so advertising the widest menu on the row
 * would cost the player a star for pressing what the legend promised.
 */
export function keyLegend(level: OdometerLevel, wheel: number): [string, string][] {
  const slot = level.slots[Math.min(wheel, level.slots.length - 1)]!;
  const keys = Math.min(MAX_MENU, slot.menu.length);
  return [
    [
      keys > 1 ? `1–${keys}` : '1',
      `set ${slot.label} — the open wheel — to that candidate; on the last wheel this emits a reading`,
    ],
    ['c', 'carry: return through every spent wheel to the first one still owing a candidate'],
    ['⌫', 'carry, same as c'],
    ['esc', 'restart the level'],
  ];
}

export function IntroCard() {
  const game = useProductEnumGame();
  const { level, wheel, total, distinct } = game;
  const detail =
    level.start > 0
      ? `The walk is already ${countLabel(level.start, 'reading')} in — read what each wheel has tried off the board before you press anything.`
      : distinct < total
        ? `${level.slots.length} wheels multiply out to ${total} readings, but one wheel lists an item twice, so the key set will fold ${total - distinct} of them away.`
        : `${level.slots.length} wheels multiply out to ${total} readings; a candidate may run only once under each prefix, and a wheel carries only once it is spent.`;

  return <DojoGameIntro game={game} keys={keyLegend(level, wheel)} detail={detail} />;
}
