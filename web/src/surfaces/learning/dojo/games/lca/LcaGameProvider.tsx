import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import {
  useDojoLevelSet,
  type DojoGameInstanceProps,
} from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  ancestorPath,
  applyMove,
  createState,
  depthOf,
  distanceOf,
  hitsAt,
  isComplete,
  nextToDeclare,
  type ForkLevel,
  type ForkMove,
  type ForkState,
  type ForkVerdict,
} from './engine/fork';

export const FORK_GAME_ID = 'lca';

export const FOLD_LABEL: Record<ForkLevel['fold'], string> = {
  stop: 'binary recipe — a marked node returns itself at once; its subtree is never entered',
  count:
    'n-ary recipe — a marked node never stops the walk, and every subtree below the fork is entered; a node counts hits below it plus itself',
};

/** The key that declares each verdict, so refusals can name the right one. */
export const VERDICT_KEY: Record<ForkVerdict, string> = { nil: 'n', hit: 'o', fork: 'f' };

const VERDICT_NAME: Record<ForkVerdict, string> = {
  nil: 'nil',
  hit: 'one hit',
  fork: 'the fork',
};

export type ForkGameContextValue = DojoGameContextValue<
  ForkLevel,
  {
    state: ForkState;
    /** The node the postorder fold demands next, or null once the fold is over. */
    target: number | null;
  }
>;

const ForkGame = createDojoGameContext<ForkGameContextValue>('useForkGame', 'LcaGameProvider');

export const useForkGame = ForkGame.useGame;
export const useForkBoard = ForkGame.useBoard;

export function LcaGameProvider({
  children,
  gameId = FORK_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<ForkLevel> & { children: ReactNode }) {
  const levelSet = useDojoLevelSet(levelList);
  const shell = useDojoGameShell({ gameId, ...levelSet });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    complete,
    showIntro,
    setShowIntro,
    failAction,
    finishLevel,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const [state, setState] = useLevelScopedState<ForkState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const valueOf = useCallback((index: number) => level.nodes[index]!.value, [level]);

  const step = useCallback(
    (move: ForkMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const here = valueOf(state.cursor);
        if (result.reason === 'done') {
          failAction('The level is settled — ↵ takes the next one, r replays this one.');
        } else if (result.reason === 'noChild') {
          failAction(
            result.count === 0
              ? `${here} is a leaf — nothing hangs below it. Climb with u, or declare what it returns.`
              : `${here} has only ${countLabel(result.count ?? 0, 'child', 'children')} — pick one with ${result.count === 1 ? 'h or 1' : result.count === 2 ? 'h or l' : `1 to ${result.count}`}.`,
          );
        } else if (result.reason === 'atRoot') {
          failAction(`${here} is the root — there is no parent to climb to.`);
        } else if (result.reason === 'aboveFork') {
          failAction(
            `${here} is the fork — the legs hang below it, so walk down with h, l or a digit; nothing above the fork counts.`,
          );
        } else if (result.reason === 'notFolding') {
          failAction(
            state.phase === 'legs'
              ? 'The fork is settled — no more verdicts. Walk down to a marked node and seal its leg with ↵.'
              : 'The fold is over — nothing left to declare.',
          );
        } else if (result.reason === 'alreadyDeclared') {
          failAction(
            `${here} already handed its verdict up — move on to the next node in postorder.`,
          );
        } else if (result.reason === 'childrenPending') {
          failAction(
            `${here} cannot report yet: postorder lets a parent speak only after every child has. Walk down — ${valueOf(result.expected as number)} is next.`,
          );
        } else if (result.reason === 'outOfOrder') {
          // Under the binary recipe a marked node's subtree is never entered, so
          // nothing down there ever gets a turn — the generic postorder line
          // would imply it does.
          const markedAbove =
            level.fold === 'stop'
              ? ancestorPath(level.nodes, state.cursor)
                  .slice(0, -1)
                  .filter((index) => level.targets.includes(index))
                  .pop()
              : undefined;
          failAction(
            markedAbove === undefined
              ? `Postorder wants ${valueOf(result.expected as number)} next, not ${here} — children left to right, then the parent.`
              : `Nothing below a marked node ever reports — the binary recipe returns at ${valueOf(markedAbove)} and never enters its subtree. Climb back with u; ${valueOf(result.expected as number)} is next.`,
          );
        } else if (result.reason === 'wrongVerdict') {
          const expected = result.expected as ForkVerdict;
          const hits = result.hits ?? 0;
          const why =
            expected === 'fork'
              ? `${here} holds ${countLabel(hits, 'hit')} — two hits meeting here make it the fork.`
              : expected === 'hit'
                ? level.fold === 'stop' && level.targets.includes(state.cursor)
                  ? `${here} is a marked node — the binary recipe returns it the moment it is reached.`
                  : `${here} holds exactly one hit, so it propagates that hit upward.`
                : `${here} holds no hit at all — neither marked node is in its subtree.`;
          failAction(`${why} Press ${VERDICT_KEY[expected]}.`);
        } else if (result.reason === 'notTracing') {
          failAction(
            !level.legs
              ? 'This level has no distance to seal — it ends the moment the fold settles the fork.'
              : state.phase === 'fold'
                ? 'Nothing to seal yet — find the fork first by folding the tree in postorder.'
                : 'Nothing to seal — this level ends at the fork.',
          );
        } else if (result.reason === 'notTarget') {
          failAction(
            `${here} is not a marked node — a leg is sealed only where it ends. Keep walking down.`,
          );
        } else if (result.reason === 'legSealed') {
          failAction(
            `The leg to ${here} is already sealed — climb back to the fork with u and walk the other leg.`,
          );
        }
        return;
      }

      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);

      if (isComplete(next)) {
        const fork = valueOf(next.lca!);
        // How the answer arrived differs by ending: two hits meeting at a third
        // node, a marked node that counted itself, or no fork at all — the one
        // hit climbing to the root. Only the first one falls out of two children.
        const metAtFork = next.verdicts[next.lca!] === 'fork';
        const settled =
          metAtFork && level.targets.includes(next.lca!)
            ? `${fork} is the lowest common ancestor — it is marked itself, so it counted itself plus the one hit that climbed from a child.`
            : metAtFork
              ? `${fork} is the lowest common ancestor — it never had to be searched for, it fell out of what its two children returned.`
              : `${fork} is the lowest common ancestor — one marked node sits on the path to the other, so a single hit climbed to the root and the root returned it.`;
        finishLevel(
          spent,
          level.legs
            ? `Fork at ${fork}, legs ${next.legLengths[0]} + ${next.legLengths[1]} = ${distanceOf(next)} edges apart, for ${countLabel(spent, 'action')} against par ${level.par}.`
            : `${settled} ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      if (result.kind === 'declare') {
        const verdict = result.verdict!;
        const nextNode = nextToDeclare(level, next);
        if (verdict === 'fork') {
          setMessage(
            `${valueOf(state.cursor)} is the fork — two hits met here. Now walk each leg down to its marked node and seal it with ↵.`,
          );
        } else if (next.phase === 'legs') {
          setMessage(
            `The root returned ${valueOf(next.lca!)}: one hit climbed all the way, so that marked node is the lowest common ancestor of the two. Walk the legs down and seal them.`,
          );
        } else {
          setMessage(
            `${valueOf(state.cursor)} returns ${VERDICT_NAME[verdict]}${nextNode === null ? '.' : ` — next to report: ${valueOf(nextNode)}.`}`,
          );
        }
      } else if (result.kind === 'seal') {
        setMessage(
          `Leg sealed: ${countLabel(result.sealed ?? 0, 'edge')} from the fork down to ${valueOf(state.cursor)}. Back at the fork — walk the other leg.`,
        );
      } else if (next.phase === 'fold') {
        const holds = hitsAt(level, next.verdicts, next.cursor);
        const owed = nextToDeclare(level, next) === next.cursor;
        setMessage(
          owed
            ? `On ${valueOf(next.cursor)} — its children have reported${level.fold === 'stop' && level.targets.includes(next.cursor) ? ', and it is a marked node' : ''}: ${countLabel(holds, 'hit')} here. Declare with n, o or f.`
            : `On ${valueOf(next.cursor)}.`,
        );
      } else {
        const below = depthOf(level.nodes, next.cursor) - depthOf(level.nodes, next.lca!);
        const slot = level.targets.indexOf(next.cursor);
        setMessage(
          slot !== -1 && next.legLengths[slot] === null
            ? `On marked node ${valueOf(next.cursor)}, ${countLabel(below, 'edge')} below the fork — seal this leg with ↵.`
            : `On ${valueOf(next.cursor)}, ${countLabel(below, 'edge')} below the fork.`,
        );
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      level,
      setActions,
      setError,
      setMessage,
      setState,
      state,
      valueOf,
    ],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      switch (key) {
        case 'h':
        case 'ArrowLeft':
          step({ kind: 'child', index: 0 });
          break;
        case 'l':
        case 'ArrowRight':
          step({ kind: 'child', index: 1 });
          break;
        case '1':
        case '2':
        case '3':
        case '4':
        case '5':
        case '6':
        case '7':
        case '8':
        case '9':
          step({ kind: 'child', index: Number(key) - 1 });
          break;
        case 'u':
        case 'k':
        case 'ArrowUp':
          step({ kind: 'up' });
          break;
        case 'n':
          step({ kind: 'declare', verdict: 'nil' });
          break;
        case 'o':
          step({ kind: 'declare', verdict: 'hit' });
          break;
        case 'f':
          step({ kind: 'declare', verdict: 'fork' });
          break;
        case 'Enter':
        case ' ':
        case 's':
          step({ kind: 'seal' });
          break;
        case 'r':
        case 'Escape':
          resetLevel();
          break;
        case '[':
          stepLevel(-1);
          break;
        case ']':
          stepLevel(1);
          break;
        default:
          handled = false;
      }
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<ForkGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      target: nextToDeclare(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <ForkGame.Provider value={value}>{children}</ForkGame.Provider>;
}
