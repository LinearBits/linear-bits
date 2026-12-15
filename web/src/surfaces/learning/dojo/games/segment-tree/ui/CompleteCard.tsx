import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { nodeDepth } from '../engine/sentinel';
import { useSentinelGame } from '../SentinelGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect watch!',
  2: 'Solid tower work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useSentinelGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const builds = level.ops.filter((op) => op.kind === 'build').length;
  const queries = level.ops.filter((op) => op.kind === 'query').length;
  const updates = level.ops.filter((op) => op.kind === 'update').length;
  // Every closing line is derived from the ops this level actually ran, so a
  // build-only level never claims a range was answered.
  const ran = [
    builds ? countLabel(builds, 'build') : null,
    queries ? countLabel(queries, 'range query', 'range queries') : null,
    updates ? countLabel(updates, 'point update') : null,
  ].filter((part): part is string => part !== null);
  const depth = nodeDepth(2 * state.n - 1);
  // The root's total is not the answer to a range query. When the level ended
  // on one, the number it was asked for gets its own line.
  const lastOp = level.ops[level.ops.length - 1];
  const finalQuery = lastOp?.kind === 'query' ? lastOp : null;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wasted keys: raise a tower only once both beneath it are true, split
          only what spills, and take a tower the instant it sits wholly inside the range. Aiming the
          ring with h and l is free — only the keys that change the board are counted.
        </>
      }
      finale={<>Dojo complete — the sentinel keeps its own watch now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        This watch ran {ran.join(' · ')} over {countLabel(state.n, 'village')} — the root tower now
        reads {state.sums[1]}.
      </p>
      {finalQuery ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The last question — villages {finalQuery.l}–{finalQuery.r} — came back{' '}
          <span className="font-semibold text-ink">{state.answer}</span>, added from{' '}
          {countLabel(state.taken.length, 'whole tower')} and not from the villages themselves.
        </p>
      ) : null}
      {queries ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Every range was covered by whole towers that already knew their totals, and no level of
          the tree ever gave up more than two of them — with only {countLabel(depth, 'level')}{' '}
          between the root and a village.
        </p>
      ) : null}
      {updates ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Changing one village made exactly {countLabel(depth, 'tower')} wrong — the path to the
          root. Every other total stayed true and was never rewritten.
        </p>
      ) : null}
      {builds ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Raising the tower cost {countLabel(state.n - 1, 'merge')}, paid once. Everything asked of
          it afterwards is answered from the totals it stored.
        </p>
      ) : null}
      <p className="mt-2.5 text-center text-sm text-ink2">
        A range and a change both cost the depth of the tree, not the length of the row. That is the
        whole reason to keep a watchtower over the villages at all.
      </p>
    </DojoGameOutcome>
  );
}
