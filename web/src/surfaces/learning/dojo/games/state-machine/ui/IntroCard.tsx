import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useTurnstileGame } from '../TurnstileGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['f', 'forward — this gate opens on the symbol, so its count flows through'],
  ['x', 'blocked — no gate on this symbol, so its count is dropped'],
  ['0–9', 'once every step is folded, type the total, lowest digit first'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useTurnstileGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="Each step appends every symbol once, and every gate still HOLDING travellers is answered once per symbol — f when it opens, x when the constraint bricked it up. A gate holding nobody adds nothing, so the fold skips straight past it."
    />
  );
}
