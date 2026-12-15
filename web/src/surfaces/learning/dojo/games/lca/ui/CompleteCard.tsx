import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { distanceOf, foldSequence } from '../engine/fork';
import { useForkGame } from '../LcaGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Clean fork!',
  2: 'Solid fold',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useForkGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const fork = state.lca === null ? '?' : level.nodes[state.lca]!.value;
  const [p, q] = level.targets.map((index) => level.nodes[index]!.value);
  const reported = state.verdicts.filter((verdict) => verdict !== null).length;
  // Two different nodes never get a turn: the ones the binary recipe refuses to
  // enter below a marked node, and the ones above the fork the fold stopped at.
  const skippedBelow = level.nodes.length - foldSequence(level).length;
  const stoppedAbove = foldSequence(level).length - reported;
  const metAtFork = state.lca !== null && state.verdicts[state.lca] === 'fork';
  const forkIsMarked = state.lca !== null && level.targets.includes(state.lca);
  const census: string[] = [];
  if (skippedBelow > 0) {
    census.push(
      `${countLabel(skippedBelow, 'node')} below a marked node ${skippedBelow === 1 ? 'was' : 'were'} never entered, because the binary recipe returns at p or q`,
    );
  }
  if (stoppedAbove > 0) {
    census.push(
      `${countLabel(stoppedAbove, 'node')} never got a turn, because the fold ends the moment the fork is settled`,
    );
  }
  if (!census.length && level.fold === 'count') {
    census.push('every subtree was entered, because the n-ary recipe counts hits all the way down');
  }

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: walk straight to the next node in postorder, declare
          exactly what it holds, and seal a leg only at its marked node.
        </>
      }
      finale={<>Dojo complete — the lowest common ancestor is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {metAtFork && forkIsMarked
          ? `${fork} is the lowest common ancestor of ${p} and ${q}: it is marked itself, so it counted itself plus the one hit that climbed from a child — two hits, and the climb stopped there.`
          : metAtFork
            ? `${fork} is the lowest common ancestor of ${p} and ${q}: it is the first node where hits from two different children met, and nothing above it ever needed a turn.`
            : `${fork} is the lowest common ancestor of ${p} and ${q}: one marked node sits on the path to the other, so a single hit climbed to the root and the root returned it.`}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        {reported} of {countLabel(level.nodes.length, 'node')} reported
        {census.length ? ` — ${census.join('; ')}.` : '.'}
      </p>
      {level.legs ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Legs of {state.legLengths[0]} and {state.legLengths[1]} edges hang below the fork, so the
          distance between {p} and {q} is {distanceOf(state)} — depth measured from their LCA, not
          from the root.
        </p>
      ) : null}
    </DojoGameOutcome>
  );
}
