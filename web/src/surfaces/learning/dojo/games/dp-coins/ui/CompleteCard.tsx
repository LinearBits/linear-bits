import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { useForgeGame } from '../ForgeGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Master forging!',
  2: 'Well forged',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useForgeGame();
  if (!game.complete) return null;

  const { level, trace } = game;
  const multiset = trace ? [...trace.coins].sort((a, b) => b - a) : null;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — at each cell, compare every
          coin's 1 + dp[i − c] and forge from the minimum, first try.
        </>
      }
      finale={<>Dojo complete — bottom-up DP is yours: solve the small, forge the large.</>}
    >
      {multiset ? (
        <p className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-center text-sm text-ink2">
          <span>
            {level.n}¢ forged from {multiset.length} coin{multiset.length === 1 ? '' : 's'}:
          </span>
          {multiset.map((coin, i) => (
            <DojoBadge key={i} tone="good">
              {coin}¢
            </DojoBadge>
          ))}
        </p>
      ) : null}
    </DojoGameOutcome>
  );
}
