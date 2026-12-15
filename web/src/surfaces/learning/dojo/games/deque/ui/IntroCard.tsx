import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useGlideGame } from '../GlideGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['p', 'pop the back — it can never lead again'],
  ['i', 'index in — admit the incoming index'],
  ['e', 'expire the front — it slid out of the window'],
  ['↵', 'report this window’s maximum'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useGlideGame();

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail="At each index: clear the back, admit the newcomer, expire a front the window has passed — then, once the window is full, read the answer off the front."
    />
  );
}
