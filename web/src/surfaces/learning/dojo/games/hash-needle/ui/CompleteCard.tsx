import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useNeedleGame } from '../HashNeedleGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Flawless Rabin-Karp Master!',
  2: 'Substring Locked',
  1: 'Needle Found',
};

export function CompleteCard() {
  const game = useNeedleGame();
  if (!game.complete) return null;

  const { level, state } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          By computing the rolling hash in O(1) time per window slide, Rabin-Karp checks whole
          strings without character loops until hashes match — speeding up large searches
          dramatically.
        </>
      }
      finale={<>Hash Needle complete — rolling hashes are in your muscle memory!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        Pattern &quot;{level.pattern}&quot; successfully verified at index {state.windowIndex}.
      </p>
    </DojoGameOutcome>
  );
}
