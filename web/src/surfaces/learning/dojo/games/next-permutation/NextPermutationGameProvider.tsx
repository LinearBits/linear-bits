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
  goalRow,
  isComplete,
  tailRange,
  type PermuteLevel,
  type PermuteMove,
  type PermuteMoveResult,
  type PermutePhase,
  type PermuteState,
} from './engine/permute';

export const PERMUTE_GAME_ID = 'next-permutation';

export type NextPermutationGameContextValue = DojoGameContextValue<
  PermuteLevel,
  {
    state: PermuteState;
    phase: PermutePhase;
    /** The suffix right of i: the falling tail while scanning, the flipped one after. */
    tail: { lo: number; hi: number };
    /** i walked off the left end: the row was the last arrangement and flips whole. */
    noDip: boolean;
    /** The next permutation — the row this level ends on. */
    goal: readonly number[];
    /** Exchanges and tail swaps made so far on this level. */
    swaps: number;
  }
>;

const NextPermutationGame = createDojoGameContext<NextPermutationGameContextValue>(
  'useNextPermutationGame',
  'NextPermutationGameProvider',
);

export const useNextPermutationGame = NextPermutationGame.useGame;
export const useNextPermutationBoard = NextPermutationGame.useBoard;

/** The keys that answer each phase, for the copy that redirects a wrong one. */
const PHASE_KEYS: Record<Exclude<PermutePhase, 'done'>, string> = {
  dip: 'h steps i left while nums[i] ≥ nums[i+1], p pins the first rise',
  successor: 'h steps j left past values ≤ the dip, x exchanges with the first bigger one',
  flip: 's swaps the values under lo and hi, ↵ seals once they meet or cross',
};

export function NextPermutationGameProvider({
  children,
  gameId = PERMUTE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<PermuteLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<PermuteState>(levelId, () => createState(level));
  const [swaps, setSwaps] = useLevelScopedState(levelId, () => 0);
  const goal = useMemo(() => goalRow(level), [level]);
  const tail = useMemo(() => tailRange(state), [state]);
  const noDip = state.i < 0;

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
    setSwaps(0);
  }, [level, resetShell, setState, setSwaps]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  /** Why the algorithm would not do this here — every refusal names the values involved. */
  const refuse = useCallback(
    (move: PermuteMove, result: Extract<PermuteMoveResult, { ok: false }>) => {
      const { left, right } = result;
      const dip = state.row[state.i];
      switch (result.reason) {
        case 'done':
          failAction('The row is settled — ↵ takes the next level.');
          return;
        case 'isDip':
          failAction(
            `${left} < ${right} — that rise is the dip. Stepping past it would change a position further left than needed and skip every arrangement in between. Pin it with p.`,
          );
          return;
        case 'notDip':
          failAction(
            left === right
              ? `${left} = ${right} is not a rise — equal neighbours keep the tail non-increasing, so nothing in it can grow yet. Step i left with h.`
              : `${left} > ${right} — the suffix from i still falls, so it is already its own largest arrangement. The dip needs a strict rise: step i left with h.`,
          );
          return;
        case 'isSuccessor':
          failAction(
            `${left} > ${right} — this is the rightmost value bigger than the dip, the smallest one that can replace it. Stepping past it would pick a bigger value and jump too far. Exchange with x.`,
          );
          return;
        case 'notBigger':
          failAction(
            left === right
              ? `${left} equals the dip ${right} — exchanging equal values leaves the row exactly as it was. The successor must be strictly bigger: step j left with h.`
              : `${left} < ${right} — putting a smaller value in the dip's place makes the row smaller, not the next one up. Step j left with h.`,
          );
          return;
        case 'tailFlipped':
          failAction(
            state.lo === state.hi
              ? `lo and hi have met on ${left} — the middle of the tail is its own mirror and stays put. Seal with ↵.`
              : 'lo and hi have crossed — every pair of the tail is swapped and it ascends now. Seal with ↵.',
          );
          return;
        case 'tailOpen':
          failAction(
            `lo and hi are still apart — ${left} and ${right} have not traded places, so the tail is not ascending yet. Swap with s; seal only once they meet or cross.`,
          );
          return;
        case 'wrongPhase':
          if (result.phase === 'dip') {
            failAction(
              move.kind === 'exchange'
                ? `No dip is pinned yet, so there is nothing to exchange. i = ${state.i} compares ${left} with ${right}: ${PHASE_KEYS.dip}.`
                : `The tail is not known until the dip is — i = ${state.i} compares ${left} with ${right}: ${PHASE_KEYS.dip}.`,
            );
          } else if (result.phase === 'successor') {
            failAction(
              move.kind === 'pin'
                ? `The dip is already pinned on ${dip} at i = ${state.i}. Now find its successor: ${PHASE_KEYS.successor}.`
                : `Flipping now would skip the exchange — ${dip} at i = ${state.i} still has to trade places with its successor: ${PHASE_KEYS.successor}.`,
            );
          } else if (result.phase === 'flip') {
            failAction(
              noDip
                ? `The scans are over: there was no dip, so the whole row flips — ${PHASE_KEYS.flip}.`
                : `The scans are over: ${dip} already took the dip's place. Flip the tail — ${PHASE_KEYS.flip}.`,
            );
          }
      }
    },
    [failAction, noDip, state],
  );

  const step = useCallback(
    (move: PermuteMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        refuse(move, result);
        return;
      }
      const spent = actions + 1;
      const next = result.state;
      const swapped = result.kind === 'exchange' || result.kind === 'swap';
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);
      if (swapped) setSwaps((count) => count + 1);

      if (isComplete(next)) {
        const row = next.row.join(' ');
        finishLevel(
          spent,
          next.i < 0
            ? `The last arrangement wrapped around to the first: ${row}, ascending — ${countLabel(spent, 'action')} against par ${level.par}.`
            : `Next permutation: ${row} — the smallest row bigger than the one you were handed, in ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      const { row } = next;
      if (result.kind === 'step' && result.noDip) {
        setMessage(
          `No pair rises anywhere — ${level.nums.join(' ')} is the last arrangement. Flipping the whole row gives the first: s swaps the ends.`,
        );
      } else if (result.kind === 'step' && next.phase === 'dip') {
        setMessage(
          `${row[next.i + 1]} ≥ ${row[next.i + 2]} — the tail still falls. i = ${next.i}: does ${row[next.i]} rise to ${row[next.i + 1]}?`,
        );
      } else if (result.kind === 'step') {
        setMessage(
          `${row[next.j + 1]} ≤ ${row[next.i]} cannot replace the dip. j = ${next.j}: is ${row[next.j]} bigger?`,
        );
      } else if (result.kind === 'pin') {
        setMessage(
          `Dip pinned at i = ${next.i}: ${row[next.i]} < ${row[next.i + 1]}, and everything right of it falls. j starts at the right end — find the smallest value bigger than ${row[next.i]}.`,
        );
      } else if (result.kind === 'exchange') {
        setMessage(
          next.lo >= next.hi
            ? `${row[next.i]} took the dip's place. The tail is one value — already in order. Seal with ↵.`
            : `${row[next.i]} took the dip's place and ${row[next.j]} dropped into the tail, which still falls. Flip it ascending: s swaps the ends.`,
        );
      } else {
        setMessage(
          next.lo < next.hi
            ? `${row[next.lo - 1]} and ${row[next.hi + 1]} traded places — lo = ${next.lo}, hi = ${next.hi}.`
            : `${row[next.lo - 1]} and ${row[next.hi + 1]} traded places — the tail ascends now. Seal with ↵.`,
        );
      }
    },
    [
      actions,
      finishLevel,
      level,
      refuse,
      setActions,
      setError,
      setMessage,
      setState,
      setSwaps,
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
        case 'h':
        case 'ArrowLeft':
          step({ kind: 'step' });
          break;
        case 'p':
          step({ kind: 'pin' });
          break;
        case 'x':
          step({ kind: 'exchange' });
          break;
        case 's':
          step({ kind: 'swap' });
          break;
        case 'Enter':
        case ' ':
          step({ kind: 'seal' });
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

  const value = useMemo<NextPermutationGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      phase: state.phase,
      tail,
      noDip,
      goal,
      swaps,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, tail, noDip, goal, swaps, resetLevel, handleKey],
  );

  return <NextPermutationGame.Provider value={value}>{children}</NextPermutationGame.Provider>;
}
