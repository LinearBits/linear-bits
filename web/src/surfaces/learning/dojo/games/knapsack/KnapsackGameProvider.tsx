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
  offerAt,
  packedItems,
  requiredDirection,
  sweepCells,
  type CellOffer,
  type SackItem,
  type SackLevel,
  type SackMove,
  type SackState,
} from './engine/sack';

export const SACK_GAME_ID = 'knapsack';

/** How the copy names the thing on the sweep in each mode. */
export function itemNoun(level: SackLevel): 'item' | 'coin' {
  return level.mode === 'once' ? 'item' : 'coin';
}

/** The item as the board and messages spell it. */
export function itemLabel(level: SackLevel, item: SackItem): string {
  return level.mode === 'once' ? `${item.weight}kg / ${item.value}pt` : `${item.weight}¢`;
}

export type SackGameContextValue = DojoGameContextValue<
  SackLevel,
  {
    state: SackState;
    /** The item on the sweep, or null once every item has swept. */
    current: SackItem | null;
    /** What the recurrence proposes at the cursor, or null between sweeps. */
    offer: CellOffer | null;
    /** Cells this item's sweep visits — the ones at or above its weight. */
    reach: readonly number[];
    /** once: which items the finished row packs, in item order. */
    packed: readonly number[];
  }
>;

const SackGame = createDojoGameContext<SackGameContextValue>('useSackGame', 'KnapsackGameProvider');

export const useSackGame = SackGame.useGame;
export const useSackBoard = SackGame.useBoard;

export function KnapsackGameProvider({
  children,
  gameId = SACK_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SackLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<SackState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: SackMove) => {
      const result = applyMove(level, state, move);
      const noun = itemNoun(level);
      const item = level.items[state.item];
      if (!result.ok) {
        if (result.reason === 'done') {
          failAction('Every item has swept — the row is final.');
        } else if (result.reason === 'sweepRunning') {
          failAction(
            `This ${noun} is already on its sweep at dp[${state.cursor}] — finish the row with t or s before the next ${noun} picks a direction.`,
          );
        } else if (result.reason === 'wrongDirection') {
          failAction(
            level.mode === 'once'
              ? `Left-to-right would read dp[w − ${item?.weight}] after this same item lifted it, so this item could be packed over and over. A once-only item sweeps right-to-left: press ← (or h).`
              : `Right-to-left would read dp[w − ${item?.weight}] before this coin touched it, so each coin could be used once and you would count subsets. A reusable coin sweeps left-to-right: press → (or l).`,
          );
        } else if (result.reason === 'needDirection') {
          failAction(
            level.mode === 'once'
              ? `Point the sweep first: a once-only item walks the row right-to-left — press ← (or h).`
              : `Point the sweep first: a reusable coin walks the row left-to-right — press → (or l).`,
          );
        } else if (result.reason === 'noGain') {
          failAction(
            `dp[${result.read}] + ${item?.value} = ${result.offer} does not beat the ${result.have} already in dp[${state.cursor}] — max keeps the old sack, so skip this cell with s.`,
          );
        } else if (result.reason === 'gain') {
          failAction(
            `dp[${result.read}] + ${item?.value} = ${result.offer} beats the ${result.have} in dp[${state.cursor}] — packing this item here is better, so write it with t.`,
          );
        } else if (result.reason === 'noWays') {
          failAction(
            `dp[${result.read}] holds 0 ways, so there is nothing to add into dp[${state.cursor}] — skip this cell with s.`,
          );
        } else if (result.reason === 'hasWays') {
          failAction(
            `dp[${result.read}] holds ${countLabel(result.offer ?? 0, 'way')} that this coin extends to ${state.cursor} — add them into dp[${state.cursor}] with t.`,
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
        const final = next.dp[level.capacity]!;
        if (level.mode === 'once') {
          const packed = packedItems(level, next);
          finishLevel(
            spent,
            `dp[${level.capacity}] = ${final} for ${countLabel(spent, 'action')} against par ${level.par} — the sack holds ${countLabel(packed.length, 'item')}, each packed at most once.`,
          );
        } else {
          finishLevel(
            spent,
            `dp[${level.capacity}] = ${countLabel(final, 'way')} for ${countLabel(spent, 'action')} against par ${level.par} — every combination counted once, in one coin order.`,
          );
        }
        return;
      }

      if (result.kind === 'sweepLeft' || result.kind === 'sweepRight') {
        if (result.itemDone) {
          setMessage(
            `${itemLabel(level, item!)} is heavier than the whole ${level.mode === 'once' ? 'sack' : 'amount'} — no cell to visit, next ${noun} up.`,
          );
        } else {
          setMessage(
            level.mode === 'once'
              ? `Sweeping ${itemLabel(level, item!)} down from dp[${next.cursor}] to dp[${item!.weight}] — every read sees the row before this item.`
              : `Sweeping ${itemLabel(level, item!)} up from dp[${next.cursor}] to dp[${level.capacity}] — a read may already count this coin, which is what lets it be reused.`,
          );
        }
      } else if (result.itemDone) {
        const nextItem = level.items[next.item];
        setMessage(
          `${itemLabel(level, item!)} has swept the row. ${nextItem ? `Next up: ${itemLabel(level, nextItem)} — point its sweep.` : ''}`,
        );
      } else if (result.kind === 'write' && result.wrote) {
        setMessage(
          level.mode === 'once'
            ? `dp[${result.wrote.cell}] ← ${result.wrote.value}: this item on top of the best sack of the remaining room.`
            : `dp[${result.wrote.cell}] ← ${result.wrote.value}: added the ways to make ${result.wrote.cell - item!.weight}.`,
        );
      } else {
        setMessage(
          level.mode === 'once'
            ? `dp[${state.cursor}] keeps ${state.dp[state.cursor!]} — packing this item here would not beat it.`
            : `dp[${state.cursor}] unchanged — no way to make ${state.cursor! - item!.weight} to extend.`,
        );
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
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
        case 'ArrowLeft':
        case 'h':
          step({ kind: 'sweepLeft' });
          break;
        case 'ArrowRight':
        case 'l':
          step({ kind: 'sweepRight' });
          break;
        case 't':
        case 'Enter':
          step({ kind: 'write' });
          break;
        case 's':
          step({ kind: 'skip' });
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
  const view = useMemo(() => {
    const current = level.items[state.item] ?? null;
    return {
      current,
      offer: offerAt(level, state),
      reach: current ? sweepCells(level, state.item, requiredDirection(level.mode)) : [],
      packed: packedItems(level, state),
    };
  }, [level, state]);

  const value = useMemo<SackGameContextValue>(
    () => ({ ...shell, ...levelSet, gameId, state, ...view, resetLevel, handleKey }),
    [shell, levelSet, gameId, state, view, resetLevel, handleKey],
  );

  return <SackGame.Provider value={value}>{children}</SackGame.Provider>;
}
