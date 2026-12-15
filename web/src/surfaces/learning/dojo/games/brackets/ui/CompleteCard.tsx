import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBracketGame } from '../BracketGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect scan!',
  2: 'Solid scan',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useBracketGame();
  if (!game.complete) return null;

  const { level, state } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means no wasted keys — push every opener, pop the moment a closer matches, and
          call the break the instant it happens.
        </>
      }
      finale={<>Dojo complete — the matching stack is second nature now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {state.verdict === 'valid'
          ? `${level.tokens.join('')} is balanced — every closer matched the bracket opened last.`
          : `${level.tokens.join('')} breaks: no later token could ever repair it.`}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        One pass, one stack: each token is pushed once or pops once, so the scan is O(n) time and
        O(depth) memory.
      </p>
    </DojoGameOutcome>
  );
}
