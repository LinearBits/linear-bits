import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { getNode } from '../engine/signal';
import { useSignalGame } from '../SignalGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect relay!',
  2: 'Signal delivered',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useSignalGame();
  if (!game.complete) return null;

  const { level, state, path } = game;
  const route = path.map((k) => getNode(level, k)?.name ?? k).join(' → ');
  const total = state.dist[level.target];

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      summary={
        <>
          Shortest route: <span className="font-semibold text-accent">{route}</span>
          {' — '}
          <span className="font-semibold tabular-nums text-ink">total {total}</span>
        </>
      }
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — scan the labels, settle the
          smallest tentative distance every time, and never guess.
        </>
      }
      finale={<>Dojo complete — the closest-first settle is in your hands now!</>}
    />
  );
}
