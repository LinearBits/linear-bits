import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { rankPhrase } from '../engine/pivot';
import { usePivotGame } from '../PivotGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['s', 'shorter than the marker — shunt it to the short end'],
  ['k', 'longer than the marker — keep it where it stands'],
  ['p', 'park the marker where the short end stops'],
  ['↵', 'the marker is standing on the rank you want'],
  ['< / a', 'walk into the short end'],
  ['> / d', 'walk into the long end'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = usePivotGame();
  const { level } = game;
  // Ranks here count up from the SHORT end, while a problem that sends a player
  // to this yard usually asks for a k-th LARGEST — so the card that carries the
  // problem's own wording has to spell the conversion out, or the two disagree.
  const detail =
    `The marker is always the last wagon in the window, so there is nothing to guess — only to compare. ` +
    `Ranks count up from the short end: rank ${level.k} is ${rankPhrase(level)}.`;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={detail} />;
}
