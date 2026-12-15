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
  stepLsb,
  createState,
  isDone,
  type FenwickLevel,
  type FenwickState,
} from './engine/fenwick';

export const FENWICK_LOOM_GAME_ID = 'fenwick-loom';

export type FenwickGameContextValue = DojoGameContextValue<
  FenwickLevel,
  {
    state: FenwickState;
    guidedAction: { key: string; label: string; action: string } | null;
    handleKey: (key: string) => boolean;
  }
>;

const FenwickGame = createDojoGameContext<FenwickGameContextValue>(
  'useFenwickGame',
  'FenwickLoomGameProvider',
);

export const useFenwickGame = FenwickGame.useGame;
export const useFenwickBoard = FenwickGame.useBoard;

export function FenwickLoomGameProvider({
  children,
  gameId = FENWICK_LOOM_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<FenwickLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<FenwickState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const attemptStep = useCallback(() => {
    if (complete) return;

    const result = stepLsb(state, level);
    if (!result.ok) {
      failAction(result.reason ?? 'Failed LSB jump.');
      return;
    }

    const nextActions = actions + 1;
    setActions(nextActions);
    setState(result.nextState);
    setError(false);

    if (result.opCompleted) {
      playDojoBisect();
      setMessage(`Operation complete! Collected / updated nodes.`);
    } else {
      playDojoTone(nextActions % 8, { duration: 0.08 });
      setMessage(`Jumped to index ${result.nextState.cursor}.`);
    }

    if (isDone(result.nextState)) {
      finishLevel(nextActions, 'Fenwick tree operations completed!');
    }
  }, [
    actions,
    complete,
    failAction,
    finishLevel,
    level,
    setActions,
    setError,
    setMessage,
    setState,
    state,
  ]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      switch (key) {
        case ' ':
        case 'ArrowRight':
        case 'Enter':
          attemptStep();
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
    [attemptStep, complete, handleCompleteKey, resetLevel, setShowIntro, stepLevel],
  );

  const op = level.ops[state.opIndex];
  const guidedAction = useMemo(() => {
    if (complete) {
      return shell.nextId ? { key: 'Enter', label: '↵', action: 'Advance to next level' } : null;
    }
    return {
      key: ' ',
      label: 'Space',
      action:
        op?.type === 'query' ? 'Hop down LSB (Prefix query)' : 'Propagate up LSB (Point update)',
    };
  }, [complete, op, shell.nextId]);

  const value = useMemo<FenwickGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      guidedAction,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, guidedAction, resetLevel, handleKey],
  );

  return <FenwickGame.Provider value={value}>{children}</FenwickGame.Provider>;
}
