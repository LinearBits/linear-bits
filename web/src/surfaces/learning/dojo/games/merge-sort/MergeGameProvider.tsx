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
import { playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  createState,
  isComplete,
  leftHead,
  matchHeads,
  modeOf,
  requiredMove,
  rightHead,
  take,
  type MergeLevel,
  type MergeMove,
  type MergeSide,
  type MergeState,
} from './engine/merge';

export const MERGE_GAME_ID = 'merge-sort';

export type MergeGameContextValue = DojoGameContextValue<
  MergeLevel,
  {
    state: MergeState;
    leftValue: number | null;
    rightValue: number | null;
    /** The key the walk needs next — the board hints with it. */
    required: MergeMove | null;
  }
>;

const MergeGame = createDojoGameContext<MergeGameContextValue>('useMergeGame', 'MergeGameProvider');

export const useMergeGame = MergeGame.useGame;
export const useMergeBoard = MergeGame.useBoard;

export function MergeGameProvider({
  children,
  gameId = MERGE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<MergeLevel> & { children: ReactNode }) {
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
    setShowIntro,
    failAction,
    finishLevel,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  const [state, setState] = useLevelScopedState<MergeState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const takeSide = useCallback(
    (side: MergeSide) => {
      const result = take(level, state, side);
      const intersect = modeOf(level) === 'intersect';
      const head = side === 'left' ? leftHead(level, state) : rightHead(level, state);
      if (!result.ok) {
        const name = side === 'left' ? 'left' : 'right';
        if (result.reason === 'complete') {
          failAction(
            intersect
              ? 'One run is empty, so nothing left can find a partner — ↵ takes the next level.'
              : 'Both runs are on the belt — ↵ takes the next level.',
          );
        } else if (result.reason === 'exhausted') {
          failAction(`The ${name} run is empty — drain the other one; it is already sorted.`);
        } else if (result.reason === 'unstable') {
          failAction(
            `Both heads are ${result.other} — a tie goes LEFT, or equal records swap places and the merge stops being stable.`,
          );
        } else if (result.reason === 'tie') {
          failAction(
            `Both heads are ${result.other} — that is a match. Take one copy with t; passing over it would lose it.`,
          );
        } else if (result.reason === 'wrongSide') {
          failAction(
            intersect
              ? `${head} is bigger than ${result.other} — the other run may still hold a ${head}. Pass over the smaller head: ${result.other} has no partner left.`
              : `${head} is bigger than ${result.other} — taking it now would put a larger value before a smaller one on the belt.`,
          );
        }
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(level, result.state)) {
        finishLevel(
          spent,
          intersect
            ? `The ${side === 'left' ? 'left' : 'right'} run is empty — shared values: ${result.state.output.map((cell) => cell.value).join(' ') || 'none'}, in ${spent} steps.`
            : `Merged: ${result.state.output.map((cell) => cell.value).join(' ')} — one pass, ${spent} takes.`,
        );
        return;
      }
      setMessage(
        intersect
          ? `Passed over ${result.value} — every value left in the ${side === 'left' ? 'right' : 'left'} run is bigger, so it has no partner.`
          : `Took ${result.value} from the ${side} run — it was the smallest value left anywhere.`,
      );
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  const takeMatch = useCallback(() => {
    if (modeOf(level) !== 'intersect') return;
    const result = matchHeads(level, state);
    if (!result.ok) {
      if (result.reason === 'complete') {
        failAction(
          'One run is empty, so nothing left can find a partner — ↵ takes the next level.',
        );
      } else {
        const left = leftHead(level, state);
        const smaller = left! < result.other! ? 'left' : 'right';
        failAction(
          `${left} and ${result.other} differ — no match here. Pass over the smaller head with ${smaller === 'left' ? 'h' : 'l'}.`,
        );
      }
      return;
    }
    const spent = actions + 1;
    setActions(spent);
    setState(result.state);
    setError(false);
    playDojoTone(spent - 1);
    if (isComplete(level, result.state)) {
      finishLevel(
        spent,
        `Shared values: ${result.state.output.map((cell) => cell.value).join(' ')} — a run is empty, so the walk is over in ${spent} steps.`,
      );
      return;
    }
    setMessage(`${result.value} is in both runs — one copy on the belt, both heads step on.`);
  }, [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      switch (key) {
        case 'h':
        case 'ArrowLeft':
          takeSide('left');
          break;
        case 'l':
        case 'ArrowRight':
          takeSide('right');
          break;
        case 't':
        case '=':
          if (modeOf(level) !== 'intersect') {
            handled = false;
            break;
          }
          takeMatch();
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
    [complete, handleCompleteKey, level, resetLevel, setShowIntro, stepLevel, takeMatch, takeSide],
  );

  const value = useMemo<MergeGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      leftValue: leftHead(level, state),
      rightValue: rightHead(level, state),
      required: requiredMove(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <MergeGame.Provider value={value}>{children}</MergeGame.Provider>;
}
