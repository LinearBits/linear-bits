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
  applyMove,
  createState,
  isComplete,
  isTarget,
  nextOpenSlot,
  pathNodes,
  top,
  type DelveLevel,
  type DelveMove,
  type DelveState,
} from './engine/delve';

export const DELVE_GAME_ID = 'path-dfs';

/** What the buffer is read as, mode by mode. */
const RECORD_VERB = { paths: 'snapshot', first: 'hand back', leaves: 'copy' } as const;

export type PathDfsGameContextValue = DojoGameContextValue<
  DelveLevel,
  {
    state: DelveState;
    /** The node the walk is standing in, or null once the source has popped. */
    here: number | null;
    /** Whether the buffer should be recorded where the walk stands. */
    atTarget: boolean;
    /** The 1-based exit the loop tries next from here, or null when none is open. */
    nextSlot: number | null;
  }
>;

const PathDfsGame = createDojoGameContext<PathDfsGameContextValue>(
  'usePathDfsGame',
  'PathDfsGameProvider',
);

export const usePathDfsGame = PathDfsGame.useGame;
export const usePathDfsBoard = PathDfsGame.useBoard;

export function PathDfsGameProvider({
  children,
  gameId = DELVE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<DelveLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<DelveState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const label = useCallback((node: number) => delveLabel(level, node), [level]);

  const step = useCallback(
    (move: DelveMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const here = label(result.node);
        const onward = result.next
          ? `exit ${result.next} is the one the loop tries next`
          : 'no exit is open here, so return with u';
        const destLabel = level.dest === null ? '' : label(level.dest);
        if (result.reason === 'noSuchEdge') {
          failAction(
            result.exits === 0
              ? level.mode === 'leaves'
                ? `${here} is a leaf — it has no children. Copy the path with e, then pop with u.`
                : `${here} has no exits — return with u.`
              : `${here} has only ${countLabel(result.exits ?? 0, 'exit')} — ${onward}.`,
          );
        } else if (result.reason === 'edgeTried') {
          failAction(`That exit from ${here} is already walked and returned from — ${onward}.`);
        } else if (result.reason === 'edgeClosed') {
          failAction(
            `That exit leads into ${label(result.into!)}, which is ${
              level.mode === 'first' ? 'already visited' : 'already on the path'
            } — the loop skips it without a push; ${onward}.`,
          );
        } else if (result.reason === 'edgeOutOfOrder') {
          failAction(
            `The loop tries exits in list order — exit ${result.next} from ${here} comes first. Press ${result.next}.`,
          );
        } else if (result.reason === 'atTarget') {
          failAction(
            level.mode === 'first'
              ? `${here} is the destination — the walk returns true here and never descends. Hand the path back with e.`
              : `${here} is the destination — the walk snapshots and returns, it never descends from here. Press e, then u.`,
          );
        } else if (result.reason === 'actOff') {
          failAction(
            level.mode === 'leaves'
              ? `${here} still has children — only a leaf copies the path; ${onward}.`
              : `${here} is not the destination (${destLabel}) — nothing is recorded here; ${onward}.`,
          );
        } else if (result.reason === 'actTwice') {
          failAction('This path is already recorded — return to the parent with u.');
        } else if (result.reason === 'actFirst') {
          failAction(
            `You are standing on ${here} with the buffer in hand — ${RECORD_VERB[level.mode]} it with e before you pop, or the path is lost.`,
          );
        } else if (result.reason === 'edgesLeft') {
          failAction(
            `Exit ${result.next} from ${here} is still untried — popping now would drop every path behind it. Press ${result.next}.`,
          );
        } else {
          failAction('The walk is over — ↵ takes the next level.');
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
        const recorded = next.ledger.length;
        if (level.mode === 'first') {
          const found = next.ledger[0];
          // The source can pop with nothing found: on a sealed room the walk
          // returns false, which is an ending, not a path.
          if (!found) {
            finishLevel(
              spent,
              `Every cell the walk could reach was tried and backed out of for ${countLabel(spent, 'action')} — no path to D exists, so the walk returns false.`,
            );
            return;
          }
          // Dead ends come off the board, not off the action count: a refused
          // key costs an action too, and would make this a fraction.
          const popped = deadEndsPopped(next, found);
          finishLevel(
            spent,
            `Path of ${countLabel(found.length, 'cell')} handed back for ${countLabel(spent, 'action')} against par ${level.par} — ${
              popped === 0
                ? 'no dead ends on the way'
                : `${countLabel(popped, 'dead end')} backed out of and left closed`
            }.`,
          );
        } else if (level.mode === 'leaves') {
          finishLevel(
            spent,
            `${countLabel(recorded, 'root-to-leaf path')} copied for ${countLabel(spent, 'action')} against par ${level.par} — every push met its pop.`,
          );
        } else {
          finishLevel(
            spent,
            `${countLabel(recorded, 'path')} from ${label(level.source)} to ${label(level.dest!)} recorded for ${countLabel(spent, 'action')} against par ${level.par} — the source popped last.`,
          );
        }
        return;
      }

      if (result.kind === 'go') {
        const depth = next.stack.length;
        const skipped = result.skipped ?? 0;
        const landed = isTarget(level, result.node)
          ? level.mode === 'leaves'
            ? ` Leaf — copy the path with e.`
            : ` Destination — ${RECORD_VERB[level.mode]} the path with e.`
          : '';
        setMessage(
          `Pushed ${label(result.node)} — the path is ${countLabel(depth, 'node')} deep${
            skipped > 0 ? `, ${countLabel(skipped, 'closed exit')} skipped for free` : ''
          }.${landed}`,
        );
      } else if (result.kind === 'act') {
        const path = (result.recorded ?? []).map(label).join(' → ');
        setMessage(
          level.mode === 'leaves'
            ? `Copied ${path} — ${countLabel(next.ledger.length, 'leaf path')} so far. Now pop with u.`
            : `Snapshot ${path} — ${countLabel(next.ledger.length, 'path')} so far. The walk returns: pop with u.`,
        );
      } else {
        const parent = top(next);
        setMessage(
          `Popped ${label(result.node)}${
            level.mode === 'first' ? ' — it stays visited' : ' — it is open again from another road'
          }. Back on ${parent ? label(parent.node) : label(level.source)}.`,
        );
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      label,
      level,
      setActions,
      setError,
      setMessage,
      setState,
      state,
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
        case '1':
        case '2':
        case '3':
        case '4':
          step({ kind: 'go', slot: Number(key) });
          break;
        case 'e':
        case 'Enter':
        case ' ':
          step({ kind: 'act' });
          break;
        case 'u':
        case 'Backspace':
          step({ kind: 'pop' });
          break;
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

  const value = useMemo<PathDfsGameContextValue>(() => {
    const frame = top(state);
    const here = frame ? frame.node : null;
    const slot = nextOpenSlot(level, state);

    return {
      ...shell,
      ...levelSet,
      gameId,
      state,
      here,
      atTarget: here !== null && isTarget(level, here),
      nextSlot: slot === null ? null : slot + 1,
      resetLevel,
      handleKey,
    };
  }, [shell, levelSet, gameId, level, state, resetLevel, handleKey]);

  return <PathDfsGame.Provider value={value}>{children}</PathDfsGame.Provider>;
}

/** The buffer as labels, bottom to top — what the tray and the ledger print. */
export function pathLabels(level: DelveLevel, state: DelveState): string[] {
  return pathNodes(state).map((node) => delveLabel(level, node));
}

/**
 * How a node reads in copy. A grid board paints its source and destination as S
 * and D, so every sentence about those two cells names them the way the board
 * does rather than by row,col.
 */
export function delveLabel(level: DelveLevel, node: number): string {
  if (level.shape === 'grid') {
    if (node === level.source) return 'S';
    if (node === level.dest) return 'D';
  }
  return level.nodes[node]?.label ?? String(node);
}

/** first mode never clears a visited mark, so the cells off the found path are exactly the dead ends popped. */
export function deadEndsPopped(state: DelveState, found: readonly number[]): number {
  return state.visited.filter(Boolean).length - found.length;
}
