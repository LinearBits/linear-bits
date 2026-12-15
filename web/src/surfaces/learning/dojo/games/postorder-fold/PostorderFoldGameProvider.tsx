import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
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
  flaggedChild,
  ledgerTotal,
  parentOf,
  pendingChild,
  realChildren,
  sidesOf,
  type FoldLevel,
  type FoldMode,
  type FoldMove,
  type FoldState,
} from './engine/fold';

export const FOLD_GAME_ID = 'postorder-fold';

/** What each fold calls its answer in the copy. */
export const MODE_LABEL: Record<FoldMode, string> = {
  height: 'height',
  sum: 'subtree sum',
  balanced: 'balance',
  diameter: 'diameter',
  leaves: 'leaf rounds',
};

/** The key that names a child slot, by arity. */
export function slotKey(level: FoldLevel, slot: number): string {
  if (level.arity === 'binary') return slot === 0 ? 'h' : 'l';
  return String(slot + 1);
}

/** What a child slot is called in the copy. */
export function slotName(level: FoldLevel, slot: number): string {
  if (level.arity === 'binary') return slot === 0 ? 'the left child' : 'the right child';
  return `child ${slot + 1}`;
}

/**
 * How the cursor's node is resolved in this fold, as the keys to press — read
 * off the live state, because a lopsided balance node and a diameter node that
 * still owes its bump are resolved by - and b, not by naming a child.
 */
function resolveHint(level: FoldLevel, state: FoldState, leaf: boolean): string {
  if (level.mode === 'sum') {
    return leaf
      ? 'a leaf returns its own value with ↵'
      : `add each child's total with ${level.arity === 'binary' ? 'h and l' : 'its number'}, then return with ↵`;
  }
  if (leaf) {
    return level.mode === 'leaves'
      ? 'a leaf returns 0 with ↵'
      : 'a leaf returns 1 with ↵ (its nil children count 0)';
  }
  // With a call still open the sides are not both in yet, so nothing about the
  // flag, the bump or the tallest child can honestly be claimed here.
  const open = pendingChild(level, state);
  if (open)
    return `call into ${slotName(level, open.slot)} with d — this node resolves only after every child is home`;
  const naming = `name the tallest child with ${level.arity === 'binary' ? 'h or l' : 'its number'} — the return is 1 plus its height`;
  const [l, r] = sidesOf(level, state, state.cursor);
  if (level.mode === 'balanced') {
    if (flaggedChild(level, state))
      return 'a child already came back −1, so this node returns −1 with -, not a height';
    if (Math.abs(l - r) > 1)
      return `|L − R| = |${l} − ${r}| > 1, so this node returns −1 with -, not a height`;
  }
  if (level.mode === 'diameter' && l + r > state.best) {
    return `bump best with b first (L + R = ${l + r} beats ${state.best}), then ${naming}`;
  }
  return naming;
}

export type FoldGameContextValue = DojoGameContextValue<
  FoldLevel,
  {
    state: FoldState;
    /** The child whose call the cursor still owes, or null once every child is home. */
    pending: ReturnType<typeof pendingChild>;
    /** The cursor's [L, R] with nil read as 0 — what the height-shaped folds decide on. */
    sides: [number, number];
    /** How many nodes have returned. */
    returnedCount: number;
  }
>;

const FoldGame = createDojoGameContext<FoldGameContextValue>(
  'useFoldGame',
  'PostorderFoldGameProvider',
);

export const useFoldGame = FoldGame.useGame;
export const useFoldBoard = FoldGame.useBoard;

export function PostorderFoldGameProvider({
  children,
  gameId = FOLD_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<FoldLevel> & { children: ReactNode }) {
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

  const [heldState, setState] = useState<FoldState>(() => createState(level));
  // The state is only ever read against the level it was built for. A level
  // switch mid-run (tab, '[' / ']') lands here before the reset effect below,
  // so the switch-over render starts a fresh state instead of indexing the new
  // level's nodes with the old cursor.
  const [stateFor, setStateFor] = useState(levelId);
  const stale = stateFor !== levelId;
  if (stale) {
    setStateFor(levelId);
    setState(createState(level));
  }
  const state = stale ? createState(level) : heldState;

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: FoldMove) => {
      const result = applyMove(level, state, move);
      const node = level.nodes[state.cursor]!;
      const leaf = realChildren(node).length === 0;
      const [l, r] = sidesOf(level, state, state.cursor);
      const keys = level.arity === 'binary' ? 'h or l' : '1–4';
      if (!result.ok) {
        const named = result.slot !== undefined ? slotName(level, result.slot) : 'that child';
        const namedKey = result.slot !== undefined ? slotKey(level, result.slot) : keys;
        if (result.reason === 'allReturned') {
          failAction(
            `Every child of ${node.value} has returned — nothing left to call into; ${resolveHint(level, state, leaf)}.`,
          );
        } else if (result.reason === 'childPending') {
          failAction(
            `${named} of ${node.value} has not returned yet — call into it with d; ${node.value} resolves only after every child is home.`,
          );
        } else if (result.reason === 'noSuchChild') {
          failAction(
            level.arity === 'binary'
              ? `${node.value} has only a left (h) and a right (l) slot.`
              : `${node.value} has ${countLabel(realChildren(node).length, 'child', 'children')} — there is no child ${(result.slot ?? 0) + 1} to name.`,
          );
        } else if (result.reason === 'nilChild') {
          failAction(
            level.mode === 'sum'
              ? `${node.value} has no ${named.replace('the ', '')} — nil adds nothing, so there is no term to pull in.`
              : level.mode === 'leaves'
                ? `${node.value} has no ${named.replace('the ', '')} — nil is not a leaf, so it cannot be the farthest one.`
                : `${node.value} has no ${named.replace('the ', '')} — nil returns 0 and is never the taller side.`,
          );
        } else if (result.reason === 'notTallest') {
          failAction(
            `${named} returned ${result.value}, but the tallest child returned ${result.other} — name that one; the return is 1 + ${result.other}.`,
          );
        } else if (result.reason === 'sentinelOwed') {
          failAction(
            result.flagged !== undefined
              ? `${slotName(level, result.flagged)} already came back −1 — nothing the rest can say changes that. Return −1 with - now.`
              : `|L − R| = |${result.value} − ${result.other}| > 1, so ${node.value} is lopsided — return −1 with -, not a height.`,
          );
        } else if (result.reason === 'balancedHere') {
          failAction(
            `L = ${result.value} and R = ${result.other} differ by at most 1 and neither is −1 — ${node.value} passes. ${leaf ? 'Return 1 with ↵.' : `Return 1 + max by naming the taller child (${keys}).`}`,
          );
        } else if (result.reason === 'noSentinel') {
          failAction(`This fold carries no −1 flag — ${resolveHint(level, state, leaf)}.`);
        } else if (result.reason === 'bumpOwed') {
          failAction(
            `The path bending through ${node.value} spans L + R = ${result.value} edges, more than best ${result.other} — bump the global with b before returning.`,
          );
        } else if (result.reason === 'noGain') {
          failAction(
            `L + R = ${result.value} does not beat best ${result.other} — the global stays put. ${leaf ? 'Return 1 with ↵.' : `Return 1 + max by naming the taller child (${keys}).`}`,
          );
        } else if (result.reason === 'noGlobal') {
          failAction(`This fold keeps no global best — ${resolveHint(level, state, leaf)}.`);
        } else if (result.reason === 'alreadyAdded') {
          failAction(
            `${named}'s ${result.value} is already in the ledger — return the total with ↵ once every child's term is in.`,
          );
        } else if (result.reason === 'termMissing') {
          failAction(
            `${named}'s total is not in the ledger yet — pull it in with ${namedKey} before ${node.value} returns.`,
          );
        } else if (result.reason === 'hasChildren') {
          failAction(
            `${node.value} has children, so it is no base case — ${resolveHint(level, state, false)}.`,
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
        const rootValue = next.returned[0] ?? 0;
        const answer =
          level.mode === 'height'
            ? `The root returned ${rootValue}: the tree is ${rootValue} tall.`
            : level.mode === 'sum'
              ? `The root returned ${rootValue}: the whole tree sums to ${rootValue}.`
              : level.mode === 'balanced'
                ? rootValue === -1
                  ? 'The root returned −1: the tree is not balanced, and the flag travelled up without a second pass.'
                  : `The root returned ${rootValue}: every node passed |L − R| ≤ 1, so the tree is balanced.`
                : level.mode === 'diameter'
                  ? `The root returned height ${rootValue} while the best kept aside reads ${next.best}: the diameter is ${countLabel(next.best, 'edge')}.`
                  : `The root falls in round ${rootValue}: ${countLabel(rootValue + 1, 'round')} of leaves, found in one pass.`;
        finishLevel(spent, `${answer} ${countLabel(spent, 'action')} against par ${level.par}.`);
        return;
      }

      const parent = parentOf(level.nodes, state.cursor);
      const parentValue = parent === null ? null : level.nodes[parent]!.value;
      if (result.kind === 'descend') {
        const into = level.nodes[next.cursor]!;
        setMessage(
          `Called into ${into.value} — ${node.value} waits until it returns.${realChildren(into).length === 0 ? ' A leaf: the base case.' : ''}`,
        );
      } else if (result.kind === 'bump') {
        setMessage(
          `best is now ${result.bumped} — the longest path so far bends through ${node.value} (${l} + ${r}).`,
        );
      } else if (result.added !== undefined) {
        setMessage(
          `Pulled ${result.added} into the ledger — ${node.value}'s total reads ${ledgerTotal(level, next, state.cursor)} so far.`,
        );
      } else if (result.returned !== undefined) {
        const what =
          level.mode === 'leaves'
            ? `round ${result.returned}`
            : level.mode === 'balanced' && result.returned === -1
              ? '−1, the flag'
              : level.mode === 'sum'
                ? `${result.returned}, its subtree total`
                : `height ${result.returned}`;
        setMessage(`${node.value} returned ${what} — back at ${parentValue}.`);
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, state],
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
        case 'd':
          step({ kind: 'descend' });
          break;
        case 'h':
          step({ kind: 'child', slot: 0 });
          break;
        case 'l':
          step({ kind: 'child', slot: 1 });
          break;
        case '1':
        case '2':
        case '3':
        case '4':
          step({ kind: 'child', slot: Number(key) - 1 });
          break;
        case '-':
          step({ kind: 'sentinel' });
          break;
        case 'b':
          step({ kind: 'bump' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'return' });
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

  // Engine-derived only, so a refused key leaves the board view unchanged.
  const view = useMemo(
    () => ({
      pending: pendingChild(level, state),
      sides: sidesOf(level, state, state.cursor),
      returnedCount: state.returned.filter((entry) => entry !== null).length,
    }),
    [level, state],
  );

  const value = useMemo<FoldGameContextValue>(
    () => ({ ...shell, ...levelSet, gameId, state, ...view, resetLevel, handleKey }),
    [shell, levelSet, gameId, state, view, resetLevel, handleKey],
  );

  return <FoldGame.Provider value={value}>{children}</FoldGame.Provider>;
}
