import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { ValleyMode } from '../engine/valley';
import { useHistogramGame } from '../HistogramGameProvider';

/**
 * The keys of ONE mode. Chunk mode has no sentinel — the last push ends the
 * pass — so a flat legend advertised `f`, in the intro card and in the control
 * dock, on every rung of a chunk problem's ladder, where every flush is refused
 * and costs an action to discover.
 */
const KEY_LEGEND_BY_MODE: Readonly<Record<ValleyMode, readonly [string, string][]>> = {
  area: [
    ['p', 'push the incoming bar — legal while the top is no taller'],
    ['o', 'pop the top — legal only when it is strictly taller than the incoming bar'],
    ['f', 'flush one leftover bar against the end of the row, once every bar is in'],
    ['esc', 'restart the level'],
  ],
  chunks: [
    ['p', 'push the incoming value — or the carried max, when a merge is open'],
    ['o', 'merge — pop a chunk max strictly larger than the incoming value into the carry'],
    ['esc', 'restart the level'],
  ],
};

export function keyLegendFor(mode: ValleyMode): [string, string][] {
  return KEY_LEGEND_BY_MODE[mode].map(([key, help]) => [key, help]);
}

export function IntroCard() {
  const game = useHistogramGame();
  const { level, rows } = game;
  const detail =
    level.mode === 'chunks'
      ? 'Chunk mode: the stack holds each open chunk’s max. o pops a larger max into the carry, p pushes the carry (or the value) — there is no flush, the last push ends the pass, and the stack’s height is the answer.'
      : rows > 1
        ? `Matrix mode: ${rows} rows, each read as a histogram whose columns count the ones stacked above. Flushing the last bar of a row rebuilds the next row’s heights; the best area carries across rows.`
        : 'Area mode: every pop settles one rectangle — the popped bar’s height times the gap between the new top and the incoming bar. The largest one settled is the answer.';

  return <DojoGameIntro game={game} keys={keyLegendFor(level.mode)} detail={detail} />;
}
