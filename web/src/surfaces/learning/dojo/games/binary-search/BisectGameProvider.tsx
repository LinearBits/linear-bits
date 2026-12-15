import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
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
import { playDojoTone, playDojoBisect } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  createState,
  declareAbsent,
  discard,
  probe,
  rangeEmpty,
  type BisectLevel,
  type BisectState,
  type DiscardKey,
} from './engine/search';
import { countLabel } from '@/lib/utils/plural';
import { guidedActionForBisect } from './engine/guidedAction';

export const BISECT_GAME_ID = 'binary-search';

export type BisectGameContextValue = DojoGameContextValue<
  BisectLevel,
  {
    state: BisectState;
    empty: boolean;
    /** Index the level finished on (found / first duplicate), null for absence proofs. */
    foundIndex: number | null;
    /** Recommended algorithmic next action based on current comparison and range state. */
    guidedAction: { key: string; label: string; action: string } | null;
  }
>;

const BisectGame = createDojoGameContext<BisectGameContextValue>(
  'useBisectGame',
  'BisectGameProvider',
);

export const useBisectGame = BisectGame.useGame;
export const useBisectBoard = BisectGame.useBoard;

export function BisectGameProvider({
  children,
  gameId = BISECT_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<BisectLevel> & { children: ReactNode }) {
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
    nextId,
    setShowIntro,
    failAction,
    finishLevel: finishShell,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const [state, setState] = useLevelScopedState<BisectState>(levelId, () => createState(level));
  const [foundIndex, setFoundIndex] = useLevelScopedState<number | null>(levelId, () => null);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
    setFoundIndex(null);
  }, [level, resetShell, setFoundIndex, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const vals = level.values;
  const t = level.target;
  const empty = rangeEmpty(state);

  const finishLevel = useCallback(
    (spent: number, msg: string, index: number | null) => {
      setActions(spent);
      setFoundIndex(index);
      finishShell(spent, msg);
    },
    [finishShell, setActions, setFoundIndex],
  );

  const probeMid = useCallback(() => {
    const result = probe(level, state);
    if (!result.ok) {
      if (result.reason === 'empty') {
        failAction(
          `Nothing left to flip — every card is ruled out and ${t} never showed. Declare "not here" with x.`,
        );
      } else {
        const i = state.probedMid!;
        failAction(
          `Index ${i} is already face-up showing ${vals[i]} — decide: discard a half with l or h.`,
        );
      }
      return;
    }
    const spent = actions + 1;
    if (result.outcome === 'found') {
      setState(result.state);
      setError(false);
      finishLevel(
        spent,
        `Flipped index ${result.index}: ${result.value} == ${t} — target found!`,
        result.index,
      );
      return;
    }
    setActions(spent);
    setState(result.state);
    setError(false);
    playDojoTone(spent - 1);
    if (result.outcome === 'candidate') {
      setMessage(
        `${result.value} == ${t} at index ${result.index} — a candidate! But is it the FIRST? Keep looking left with h.`,
      );
    } else if (result.value < t) {
      setMessage(
        `Flipped index ${result.index}: ${result.value} < ${t} — the target can't be on the left. Discard it with l.`,
      );
    } else {
      setMessage(
        `Flipped index ${result.index}: ${result.value} > ${t} — the target can't be on the right. Discard it with h.`,
      );
    }
  }, [
    actions,
    failAction,
    finishLevel,
    level,
    setActions,
    setError,
    setMessage,
    setState,
    state,
    t,
    vals,
  ]);

  const discardHalf = useCallback(
    (key: DiscardKey) => {
      const result = discard(level, state, key);
      if (!result.ok) {
        if (result.reason === 'empty') {
          failAction(`The range is already empty — there is nothing left to discard. Press x.`);
        } else if (result.reason === 'notProbed') {
          failAction(
            `Probe before you discard — flip the middle card with m first, then let the comparison choose the half.`,
          );
        } else if (result.reason === 'keepLeft') {
          failAction(
            `Found one ${t} at index ${state.probedMid} — but is it the FIRST? Keep looking left with h.`,
          );
        } else {
          const v = vals[state.probedMid!]!;
          failAction(
            key === 'l'
              ? `${v} > ${t} — the target can't be on the right. Discard the right half with h.`
              : `${v} < ${t} — the target can't be on the left. Discard the left half with l.`,
          );
        }
        return;
      }
      const i = state.probedMid!;
      const v = vals[i]!;
      const spent = actions + 1;
      if (result.outcome === 'lowerBoundComplete') {
        setState(result.state);
        setError(false);
        finishLevel(
          spent,
          `Range empty — index ${result.state.candidate} holds the FIRST ${t}. That's lower_bound.`,
          result.state.candidate,
        );
        return;
      }
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoBisect();
      const left = rangeEmpty(result.state) ? 0 : result.state.hi - result.state.lo + 1;
      if (v === t) {
        setMessage(
          `Candidate ${t} kept at index ${result.state.candidate} — now searching left of index ${i} (${countLabel(left, 'card')} left).`,
        );
      } else if (key === 'l') {
        setMessage(
          `${v} < ${t} — indices ${state.lo}..${i} can't hold the target; gone. ${countLabel(left, 'card')} left.`,
        );
      } else {
        setMessage(
          `${v} > ${t} — indices ${i}..${state.hi} can't hold the target; gone. ${countLabel(left, 'card')} left.`,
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
      t,
      vals,
    ],
  );

  const declareNotHere = useCallback(() => {
    const result = declareAbsent(level, state);
    if (!result.ok) {
      if (result.reason === 'lowerBound') {
        failAction(
          state.candidate !== null
            ? `${t} is provably here — you saw it at index ${state.candidate}. Find the FIRST copy: keep left with h.`
            : `Your job is to find the FIRST ${t}, not prove absence — keep bisecting with m.`,
        );
      } else {
        const count = state.hi - state.lo + 1;
        failAction(
          `Too early — indices ${state.lo}..${state.hi} still hold ${count} possibilit${count === 1 ? 'y' : 'ies'}. Absence is only proven by an EMPTY range.`,
        );
      }
      return;
    }
    setError(false);
    finishLevel(
      actions + 1,
      `Empty range — proof complete: ${t} is nowhere in the deck. This is where code returns -1.`,
      null,
    );
  }, [actions, failAction, finishLevel, level, setError, state, t]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      switch (key) {
        case 'm':
        case 'Enter':
        case ' ':
          probeMid();
          break;
        case 'l':
          discardHalf('l');
          break;
        case 'h':
          discardHalf('h');
          break;
        case 'x':
          declareNotHere();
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
    [
      complete,
      declareNotHere,
      discardHalf,
      handleCompleteKey,
      probeMid,
      resetLevel,
      setShowIntro,
      stepLevel,
    ],
  );

  const guidedAction = useMemo(() => {
    if (complete) {
      return nextId ? { key: 'Enter', label: '↵', action: 'Advance to next level' } : null;
    }
    return guidedActionForBisect(level, state);
  }, [complete, level, nextId, state]);

  const value = useMemo<BisectGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      empty,
      foundIndex,
      guidedAction,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, empty, foundIndex, guidedAction, resetLevel, handleKey],
  );

  return <BisectGame.Provider value={value}>{children}</BisectGame.Provider>;
}
