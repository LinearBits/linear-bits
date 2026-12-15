import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { SpanMode } from '../engine/span';
import { useSpanGame } from '../SpanGameProvider';

/**
 * The two halls run different laws — `lps` keeps the longer shorter span,
 * `insert` pays one insertion on top of the cheaper one — so the keys are
 * described in the law of the level on screen, never in one universal wording
 * that is false on half the ladder.
 */
export function keyLegend(mode: SpanMode): [string, string][] {
  return [
    [
      '= or e',
      mode === 'lps'
        ? 'the ends match — keep the pair and add two to the span inside'
        : 'the ends match — nothing to insert, the span inside passes through',
    ],
    [
      'h',
      mode === 'lps'
        ? 'dp[l][r-1] — the span to the left, right end dropped: name it when the ends differ and it holds at least as much as the other'
        : 'dp[l][r-1] — the span to the left, right end dropped: name it when the ends differ and it costs no more than the other',
    ],
    [
      'j',
      mode === 'lps'
        ? 'dp[l+1][r] — the span below, left end dropped: name it when the ends differ and it holds at least as much as the other'
        : 'dp[l+1][r] — the span below, left end dropped: name it when the ends differ and it costs no more than the other',
    ],
    ['esc', 'restart the level'],
    ['[ ]', 'previous / next level'],
  ];
}

export function IntroCard() {
  const game = useSpanGame();
  const { level } = game;

  return (
    <DojoGameIntro
      game={game}
      keys={keyLegend(level.mode)}
      detail={
        level.mode === 'lps'
          ? 'The walk moves for you, always in increasing span order. Every cell is yours: matching ends reach inside, and ends that differ keep the longer of the two spans one character shorter — you name which one.'
          : 'The walk moves for you, always in increasing span order. Every cell is yours: matching ends cost nothing, and ends that differ pay one insertion on top of the cheaper of the two spans one character shorter — you name which one.'
      }
    />
  );
}
