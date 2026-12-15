import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { SpliceMode } from '../engine/splice';
import { useSpliceGame } from '../ListSpliceGameProvider';

const ESC: [string, string] = ['esc', 'restart the level'];

/**
 * Only the keys this list shape actually accepts: a legend that offered `b` on a
 * ring, or `i` on a Josephus board, would be promising a refusal.
 */
const KEYS_BY_MODE: Record<SpliceMode, [string, string][]> = {
  josephus: [
    ['n', 'count one man on — the cursor stops one short of the count'],
    ['u', 'unlink — cur.next = cur.next.next cuts the man AFTER the cursor'],
    ESC,
  ],
  kth: [
    ['n', 'count one node on'],
    ['u', 'unlink — the forward write: prev.next = next'],
    ['b', 'back write — next.prev = prev, the doubly linked half of every splice'],
    ESC,
  ],
  sortedRing: [
    ['n', 'walk the cursor one node round the ring'],
    ['i', 'insert — link the held value between the cursor and the node after it'],
    ESC,
  ],
  // The dock shows the clause before the em-dash, capped short, so the word that
  // tells two keys apart has to come first: `f` and `e` both move the cursor.
  lru: [
    ['j', 'jump the cursor to map[key] — the O(1) lookup'],
    ['u', 'unlink — the forward write: prev.next = next'],
    ['b', 'back write — next.prev = prev, the doubly linked half of every splice'],
    ['h', 'hold a new node for a put on a fresh key'],
    ['m', 'miss — declare a get on a key the map does not hold'],
    ['f', 'head sentinel — put the cursor on it, ready to insert'],
    ['i', 'insert — hook the held node in behind the head'],
    ['e', 'tail.prev — the least recently used entry, cursor onto it to evict'],
    ESC,
  ],
};

export function keyLegend(mode: SpliceMode): [string, string][] {
  return KEYS_BY_MODE[mode];
}

/** What this list shape lets you do, so the briefing never promises a key the mode refuses. */
const MODE_DETAIL: Record<SpliceMode, string> = {
  josephus:
    'Singly linked ring: n counts one man on, u cuts the man AFTER the cursor. There is no prev pointer, so there is no back write.',
  kth: 'Doubly linked list: n counts one node on, u cuts the node under the cursor forwards, b pays the back write it owes. Nothing else is legal while a back write is owed.',
  sortedRing:
    'Sorted ring, no prev pointers: n walks the cursor round from the head, i links the held value between the cursor and the node after it.',
  lru: 'Hash map + doubly linked list: j jumps to the op’s node (no walking), u lifts it, b pays the back write, f then i hooks it in behind the head, h holds a new node, m declares a miss, e goes to tail.prev when the cache is over capacity.',
};

export function IntroCard() {
  const game = useSpliceGame();
  const { level } = game;

  return (
    <DojoGameIntro game={game} keys={keyLegend(level.mode)} detail={MODE_DETAIL[level.mode]} />
  );
}
