import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { VaultMode } from '../engine/vault';
import { useVaultGame } from '../MemoDfsGameProvider';

/**
 * The control dock keeps only the clause before the em-dash, capped at sixteen
 * characters, so every line leads with the action and puts its condition after
 * the dash. The keys a mode never uses are left off entirely, and m is worded
 * for what this mode's black actually holds.
 */
export function keyLegendFor(mode: VaultMode): [string, string][] {
  return [
    ['n', 'open a root — the next white one, and only while the stack is empty'],
    ['d', 'descend a frame — the next out-edge, into a WHITE node'],
    mode === 'cycle'
      ? (['m', 'skip a black target — every path out of it was already proved loop-free'] as [
          string,
          string,
        ])
      : mode === 'clone'
        ? // The copy is stamped on ENTRY here, so most reads land on a gray
          // target — a frame still open further down the stack.
          (['m', 'link an existing copy — the target is already stamped, gray ones included'] as [
            string,
            string,
          ])
        : (['m', 'read the vault — the next target is black, so its answer is stamped'] as [
            string,
            string,
          ]),
    ['r', 'return the frame — nothing left to ask, so its node turns black'],
    ...(mode === 'clone'
      ? ([['e', 'stamp the copy — on entry, before any edge is touched']] as [string, string][])
      : []),
    ...(mode === 'cycle'
      ? ([['c', 'flag the loop — the next target is GRAY, so this edge closes one']] as [
          string,
          string,
        ][])
      : []),
    ['esc', 'restart the level'],
  ];
}

/** What the return folds into the vault on this level, so the briefing never lies about a mode. */
const MODE_DETAIL: Record<VaultMode, string> = {
  topo: 'Return stamps the finish slot; the finish list read backwards is the topological order.',
  longest: 'Return stamps 1 + the best answer among strictly-larger neighbours, read or walked.',
  clone:
    'The copy goes into the vault on entry (e); every edge then links to a copy — gray ones included.',
  cycle:
    'No value is stamped: black means no loop runs through it, and one edge into gray ends the hunt.',
  match:
    'Return stamps yes or no; a branch answering yes lets the frame return before asking the rest.',
};

export function IntroCard() {
  const game = useVaultGame();
  const { level } = game;

  return (
    <DojoGameIntro game={game} keys={keyLegendFor(level.mode)} detail={MODE_DETAIL[level.mode]} />
  );
}
