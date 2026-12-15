import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { PlantMode } from '../engine/plant';
import { useTreeBuildGame } from '../TreeBuildGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['t', 'plant the hole under the cursor — the middle, the list head, or the next token'],
  ['n', 'seal the hole as null — an empty range, or a null token'],
  ['h', 'go down into the left hole (inorder: open this node and go left)'],
  ['l', 'go down into the right hole'],
  [', .', 'array only: move the picker along the live range'],
  ['esc', 'restart the level'],
];

/** What each source actually demands, so the briefing states the rule this level enforces. */
const MODE_DETAIL: Record<PlantMode, string> = {
  array:
    'Sorted array: the root of a range [l, r] is the value at m = ⌊(l + r) / 2⌋ — put the picker there before t. Preorder: plant, then left, then right. An empty range is sealed with n. The recursion returns on its own once a subtree is settled.',
  list: 'Sorted list: the range is split by count, but the value comes off the list head — so the left half must be built before t can take the head. Inorder: h opens the node and goes left, t takes the head, l goes right. An empty range is sealed with n.',
  stream:
    'Preorder stream: the shared index hands out one token wherever you stand. A value plants the hole (t), a null seals it (n), and a node is planted before either of its children is entered. The recursion returns on its own once a subtree is settled.',
};

export function IntroCard() {
  const game = useTreeBuildGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={MODE_DETAIL[level.mode]} />;
}
