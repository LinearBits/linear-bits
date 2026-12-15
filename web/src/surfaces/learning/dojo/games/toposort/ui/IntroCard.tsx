import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { type TopoLevel } from '../engine/graph';
import { useTopoGame } from '../TopoGameProvider';

/** Key legend for the current level — shared by the intro card and the controls bar. */
export function topoLegend(level: TopoLevel): [string, string][] {
  return [
    [`1–${level.nodes.length}`, 'lock a ready note (glowing, in-degree 0)'],
    ...(level.cyclic ? [['c', 'call the cycle when nothing is ready'] as [string, string]] : []),
    ['?', 'toggle hint'],
    ['r', 'restart level'],
  ];
}

export function IntroCard() {
  const game = useTopoGame();

  return <DojoGameIntro game={game} keys={topoLegend(game.level)} />;
}
