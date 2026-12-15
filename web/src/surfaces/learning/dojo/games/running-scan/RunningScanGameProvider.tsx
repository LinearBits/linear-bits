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
  answerOf,
  applyMove,
  createState,
  isComplete,
  lastIndex,
  times,
  type CarryLevel,
  type CarryMode,
  type CarryMoveError,
  type CarryMoveKind,
  type CarryState,
} from './engine/carry';

export const CARRY_GAME_ID = 'running-scan';

/** The keys each mode is played with. A key of another mode is not this level's loop. */
const MODE_KEYS: Record<CarryMode, Record<string, CarryMoveKind>> = {
  stock: { b: 'low', s: 'sell', h: 'hold', '.': 'hold' },
  product: { x: 'swap', e: 'extend', v: 'restart' },
  reach: { e: 'stretch', w: 'walk', '.': 'walk', y: 'yes', n: 'no' },
};

export type RunningScanGameContextValue = DojoGameContextValue<
  CarryLevel,
  {
    state: CarryState;
    /** What the walk returned; null until the level is complete. */
    answer: number | boolean | null;
  }
>;

const RunningScanGame = createDojoGameContext<RunningScanGameContextValue>(
  'useRunningScanGame',
  'RunningScanGameProvider',
);

export const useRunningScanGame = RunningScanGame.useGame;
export const useRunningScanBoard = RunningScanGame.useBoard;

/** minP as the board prints it: the recipe's +∞ is a dash until day 0 is read. */
export function minText(minP: number | null): string {
  return minP === null ? '—' : String(minP);
}

/**
 * Why the algorithm would not make this update here, in the numbers on the
 * board. Every line names the values the rule compared and the key that the
 * recipe does make at this cell.
 */
function refusal(level: CarryLevel, state: CarryState, reason: CarryMoveError): string {
  const value = level.nums[state.i];
  const last = lastIndex(level);
  switch (reason) {
    case 'done':
      return 'The walk is over — ↵ takes the next level.';
    case 'otherMode':
      return 'That key belongs to another loop — this level is played with the keys under the board.';
    case 'notLower': {
      const gain = value! - state.minP!;
      return `${value} is not below minP = ${state.minP} — the cheapest buy is still day ${state.minDay}. ${
        gain > state.best
          ? `${value} − ${state.minP} = ${gain} beats best = ${state.best}: sell with s.`
          : `${value} − ${state.minP} = ${gain} does not beat best = ${state.best} — hold with h.`
      }`;
    }
    case 'newLow':
      return state.minP === null
        ? `Day 0 has no earlier day to buy on — minP starts at +∞, so ${value} is the cheapest price yet: b.`
        : `${value} is below minP = ${state.minP} — ${value} − ${state.minP} = ${value! - state.minP} is a loss, and today is the cheapest buy yet: b sets minP = ${value}.`;
    case 'noGain':
      return `${value} − ${state.minP} = ${value! - state.minP!} does not beat best = ${state.best} — hold.`;
    case 'betterSell':
      return `${value} − ${state.minP} = ${value! - state.minP!} beats best = ${state.best} — holding would lose the better trade: sell with s.`;
    case 'swapFirst':
      return `${value} is negative: lo × ${value} = ${times(state.lo, value!)} is now the biggest candidate — swap hi and lo first with x.`;
    case 'notNegative':
      return value === 0
        ? `0 is not negative — it sends hi and lo to 0 whichever way round they stand, so there is nothing to swap. Choose hi: e or v.`
        : `${value} is not negative — multiplying by it keeps hi above lo, so there is nothing to swap. Choose hi: e or v.`;
    case 'alreadySwapped':
      return `hi and lo already traded places for ${value} — swapping back would undo it. Choose hi: e or v.`;
    case 'extendLoses':
      return `hi × ${value} = ${state.hi} × ${value} = ${times(state.hi, value!)} is below ${value} alone — the run behind ${value} only drags it down: restart with v.`;
    case 'restartLoses':
      return `${value} alone is below hi × ${value} = ${times(state.hi, value!)} — dropping the run would throw away a bigger product: extend with e.`;
    case 'scanOver':
      return `Every index has been read — reach = ${state.reach} covers the last index ${last}: y answers true.`;
    case 'pastReach':
      return `i = ${state.i} is past reach = ${state.reach} — no jump read so far lands here, so the loop is over: n answers false.`;
    case 'noStretch':
      return `${state.i} + ${value} = ${state.i + value!} does not pass reach = ${state.reach} — nothing to stretch: walk on with w.`;
    case 'lostReach':
      return `${state.i} + ${value} = ${state.i + value!} passes reach = ${state.reach} — walking past would lose that reach: stretch with e.`;
    case 'notYet':
      return state.i > state.reach
        ? `reach = ${state.reach} stops short of the last index ${last}, and i = ${state.i} is past it — no jump gets further: n.`
        : `reach = ${state.reach} is short of the last index ${last} — keep scanning while i ≤ reach.`;
    case 'notStuck':
      return `i = ${state.i} is within reach = ${state.reach} — the loop still runs: read nums[${state.i}] = ${value} with e or w.`;
    case 'endReachable':
      return `reach = ${state.reach} already covers the last index ${last} — the answer is true: y.`;
  }
}

/** What the update just did, in the registers it changed. */
function narrate(
  level: CarryLevel,
  before: CarryState,
  after: CarryState,
  kind: CarryMoveKind,
): string {
  const at = before.i;
  const value = level.nums[at]!;
  const last = lastIndex(level);
  switch (kind) {
    case 'low':
      return before.minP === null
        ? `Day 0: minP starts at +∞, so ${value} is the cheapest buy yet — minP = ${value}.`
        : `Day ${at}: ${value} is below ${before.minP} — minP = ${value}. Every later sell measures against it; best stays ${after.best}.`;
    case 'sell':
      return `Day ${at}: ${value} − ${before.minP} = ${after.best} beats ${before.best} — best = ${after.best} (buy day ${after.trade!.buy}, sell day ${at}).`;
    case 'hold':
      return `Day ${at}: ${value} is no new low and ${value} − ${before.minP} = ${value - before.minP!} does not beat ${before.best} — nothing changes.`;
    case 'swap':
      return `${value} is negative: hi and lo traded places — hi = ${after.hi}, lo = ${after.lo}. Now choose hi.`;
    case 'extend':
    case 'restart': {
      const extended = times(before.hi, value);
      const head =
        extended === value
          ? `hi × ${value} = ${extended} ties ${value} alone — hi = ${after.hi} either way.`
          : kind === 'extend'
            ? `hi = ${before.hi} × ${value} = ${after.hi} beats ${value} alone.`
            : `${value} alone beats hi × ${value} = ${extended} — the run restarts at index ${at}.`;
      return `${head} lo = ${after.lo}, best = ${after.best}${after.best > before.best ? ' (new best)' : ''}.`;
    }
    case 'stretch':
      return `${at} + ${value} = ${at + value} passes ${before.reach} — reach = ${after.reach}.${
        after.reach >= last ? ` That covers the last index ${last}.` : ''
      }`;
    case 'walk':
      return `${at} + ${value} = ${at + value} does not pass reach = ${after.reach} — i moves on to ${after.i}.${
        after.i > after.reach && after.reach < last
          ? ` i = ${after.i} is past reach = ${after.reach}.`
          : ''
      }`;
    case 'yes':
    case 'no':
      return '';
  }
}

/** The closing line of a level: what the walk returned and what it cost. */
function verdict(level: CarryLevel, state: CarryState, spent: number): string {
  const cost = `${countLabel(spent, 'action')} against par ${level.par}`;
  if (level.mode === 'stock') {
    return state.trade
      ? `Max profit = ${state.best}: buy day ${state.trade.buy} at ${level.nums[state.trade.buy]}, sell day ${state.trade.sell} at ${level.nums[state.trade.sell]} — one pass, ${cost}.`
      : `Max profit = 0: no day ever beat an earlier one, so no trade made money — one pass, ${cost}.`;
  }
  if (level.mode === 'product') {
    return `Max product = ${state.best} from nums[${state.bestSpan.lo}..${state.bestSpan.hi}] — one pass carrying hi and lo, ${cost}.`;
  }
  return state.verdict
    ? `Reachable: reach = ${state.reach} covers the last index ${lastIndex(level)} — ${cost}.`
    : `Stuck at i = ${state.i}: reach = ${state.reach} never got past it, so index ${lastIndex(level)} is out of reach — ${cost}.`;
}

export function RunningScanGameProvider({
  children,
  gameId = CARRY_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<CarryLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<CarryState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (kind: CarryMoveKind) => {
      const result = applyMove(level, state, { kind });
      if (!result.ok) {
        failAction(refusal(level, state, result.reason));
        return;
      }
      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(next)) {
        finishLevel(spent, verdict(level, next, spent));
        return;
      }
      setMessage(narrate(level, state, next, kind));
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

      const kind = MODE_KEYS[level.mode][key];
      let handled = true;
      if (kind) {
        step(kind);
      } else if (key === 'Escape') {
        resetLevel();
      } else if (key === '[') {
        stepLevel(-1);
      } else if (key === ']') {
        stepLevel(1);
      } else {
        handled = false;
      }
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, level.mode, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<RunningScanGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      answer: answerOf(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, level, resetLevel, handleKey],
  );

  return <RunningScanGame.Provider value={value}>{children}</RunningScanGame.Provider>;
}
