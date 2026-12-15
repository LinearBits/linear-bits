import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBitsGame } from '../BitsGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['&', 'strike n AND (n-1) — snuff, probe, or mask'],
  ['^ / x', 'fold the next value into the XOR accumulator'],
  ['>', 'shift the register one lamp to the right'],
  ['0–9', 'name the strike count or the survivor'],
  ['↵', 'claim — a power of two, or a lit bit'],
  ['-', 'reject — not a power, or a dark bit'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useBitsGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="The lamps are the number — every tool is an identity, never a loop."
    />
  );
}
