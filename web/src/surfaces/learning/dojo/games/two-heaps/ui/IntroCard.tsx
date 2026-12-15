import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { SeesawPolicy } from '../engine/seesaw';
import { useTwoHeapsGame } from '../TwoHeapsGameProvider';

/**
 * The legend is the only key reference left on screen once the briefing is
 * dismissed, and the control dock keeps just the clause before the em dash —
 * so every line leads with the move, and a key the level's recipe never
 * accepts says so instead of being taught as a move.
 */
export function keyLegend(policy: SeesawPolicy): [string, string][] {
  const rank = policy === 'rank';
  return [
    ['h', `seat left — the arriving chip joins the ${rank ? 'ranked side' : 'low half'}`],
    [
      'l',
      policy === 'lowFirst'
        ? 'unused here — this recipe never seats right; every chip enters low with h'
        : `seat right — the arriving chip joins the ${rank ? 'pool' : 'high half'}`,
    ],
    ['x', 'cross right — the left root moves over (also → or >)'],
    ['z', 'cross left — the right root comes back (also ← or <)'],
    [
      '↵',
      rank
        ? 'read the roots — the boundary answers the next rank'
        : 'read the roots — the median, off one root or both',
    ],
    ['esc', 'restart the level'],
  ];
}

/** What each recipe asks for, so the briefing never promises a rule the level does not run. */
const POLICY_DETAIL: Record<SeesawPolicy, string> = {
  compare:
    'Compare each chip with the low root: at most it goes left, bigger goes right. The low half may hold one extra, never two — two ahead and its root crosses right, while the high half hands its root back as soon as it is ahead at all. Read the low root alone, or the average of both roots when the sizes tie.',
  lowFirst:
    'No comparing on the way in: every chip enters the low half, its root is handed across right away, and if the high half ends up ahead its root comes back. Then read the roots.',
  rank: 'A higher score ranks better, and equal scores go to the earlier name. The left side holds the best places seen so far — the ranks already queried plus the next one — worst at its root, so a later arrival can push a name you already read back into the pool. A chip that outranks that root goes left and evicts the root; the rest go right. Get reads the root, keeps it, then admits the best of the pool with z.',
};

export function IntroCard() {
  const game = useTwoHeapsGame();
  const { level } = game;

  return (
    <DojoGameIntro
      game={game}
      keys={keyLegend(level.policy)}
      detail={POLICY_DETAIL[level.policy]}
    />
  );
}
