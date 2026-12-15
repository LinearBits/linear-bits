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
  applyMove,
  createState,
  isDone,
  type PulseLevel,
  type PulseMove,
  type PulseState,
} from './engine/pulse';

export const PULSE_WAVE_GAME_ID = 'pulse-wave';

export type PulseGameContextValue = DojoGameContextValue<
  PulseLevel,
  {
    state: PulseState;
    handleKey: (key: string) => boolean;
  }
>;

const PulseGame = createDojoGameContext<PulseGameContextValue>(
  'usePulseGame',
  'PulseWaveGameProvider',
);

export const usePulseGame = PulseGame.useGame;
export const usePulseBoard = PulseGame.useBoard;

export function PulseWaveGameProvider({
  children,
  gameId = PULSE_WAVE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<PulseLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<PulseState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const attemptMove = useCallback(
    (move: PulseMove) => {
      if (complete) return;

      const result = applyMove(state, level, move);
      if (!result.ok) {
        failAction(result.reason ?? 'Suboptimal decision for Kadane invariant.');
        return;
      }

      const nextActions = actions + 1;
      setActions(nextActions);
      setState(result.nextState);
      setError(false);

      if (result.isNewBest) {
        playDojoBisect();
        setMessage(`New peak! Subarray sum reached ${result.nextState.bestSum}.`);
      } else {
        playDojoTone(nextActions % 8, { duration: 0.08 });
        if (move === 'extend') {
          setMessage(`Extended sum to ${result.nextState.currentSum}.`);
        } else {
          setMessage(`Reset subarray starting at ${result.nextState.currentSum}.`);
        }
      }

      if (isDone(result.nextState, level)) {
        finishLevel(
          nextActions,
          `Kadane pass complete! Peak subarray: ${result.nextState.bestSum}`,
        );
      }
    },
    [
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
    ],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      let handled = true;
      const lower = key.toLowerCase();
      if (lower === 'e' || key === 'ArrowRight') {
        attemptMove('extend');
      } else if (lower === 'r' || key === 'ArrowDown' || key === ' ') {
        attemptMove('reset');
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
    [attemptMove, complete, handleCompleteKey, resetLevel, setShowIntro, stepLevel],
  );

  const value = useMemo<PulseGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, state, resetLevel, handleKey],
  );

  return <PulseGame.Provider value={value}>{children}</PulseGame.Provider>;
}
