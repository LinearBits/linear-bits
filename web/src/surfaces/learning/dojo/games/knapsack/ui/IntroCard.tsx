import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { SackMode } from '../engine/sack';
import { useSackGame } from '../KnapsackGameProvider';

/**
 * The legend a level actually plays by. A level runs one mode, so only one of
 * the two arrows is ever legal on it: the legal one leads, and the other is
 * listed as what it is — the refusal this drill is about. Every line leads with
 * the part that has to survive the control dock, which keeps only the first
 * clause: the direction on the legal sweep, the refusal on the other one.
 */
export function keyLegendFor(mode: SackMode): [string, string][] {
  const sweeps: [string, string][] =
    mode === 'once'
      ? [
          ['←', 'right-to-left sweep — a once-only item (also h)'],
          ['→', 'refused here — left-to-right is the unbounded coin sweep'],
        ]
      : [
          ['→', 'left-to-right sweep — a reusable coin (also l)'],
          ['←', 'refused here — right-to-left is the once-only item sweep'],
        ];
  return [
    ...sweeps,
    [
      't',
      mode === 'once'
        ? 'write the cell — max(dp[w], dp[w − wt] + value)'
        : 'write the cell — dp[w] += dp[w − c]',
    ],
    ['s', 'skip a cell — the recurrence cannot change it'],
    ['↵', 'same as t'],
    ['esc', 'restart the level'],
  ];
}

/** What each mode asks for, so the briefing never promises the other sweep. */
const MODE_DETAIL: Record<SackMode, string> = {
  once: 'Once-only items: each sweeps the row right-to-left (←), and at every cell you either write dp[w − wt] + value over a smaller dp[w] (t) or skip it (s).',
  count:
    'Reusable coins: dp[0] = 1 is the seed, then each coin sweeps the row left-to-right (→) from dp[c], and at every cell you either add dp[w − c] into dp[w] (t) or skip it when dp[w − c] is 0 (s).',
};

export function IntroCard() {
  const game = useSackGame();
  const { level } = game;

  return (
    <DojoGameIntro game={game} keys={keyLegendFor(level.mode)} detail={MODE_DETAIL[level.mode]} />
  );
}
