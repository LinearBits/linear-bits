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
import { playDojoTone, playDojoBisect, playDojoFanfare } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  applyNeedleMove,
  createState,
  isDone,
  type NeedleLevel,
  type NeedleMove,
  type NeedleState,
} from './engine/needle';

export const HASH_NEEDLE_GAME_ID = 'hash-needle';

export type NeedleGameContextValue = DojoGameContextValue<
  NeedleLevel,
  {
    state: NeedleState;
    handleKey: (key: string) => boolean;
  }
>;

const NeedleGame = createDojoGameContext<NeedleGameContextValue>(
  'useNeedleGame',
  'HashNeedleGameProvider',
);

export const useNeedleGame = NeedleGame.useGame;
export const useNeedleBoard = NeedleGame.useBoard;

export function HashNeedleGameProvider({
  children,
  gameId = HASH_NEEDLE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<NeedleLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<NeedleState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const attemptMove = useCallback(
    (move: NeedleMove) => {
      if (complete) return;

      const result = applyNeedleMove(state, level, move);
      if (!result.ok) {
        failAction(result.reason ?? 'Invalid move for Rabin-Karp search.');
        return;
      }

      const nextActions = actions + 1;
      setActions(nextActions);
      setState(result.nextState);
      setError(false);

      if (move === 'verify') {
        if (result.isMatch) {
          setMessage(
            `Match confirmed! Found "${level.pattern}" at index ${result.nextState.windowIndex}.`,
          );
        } else if (result.isCollision) {
          playDojoBisect();
          setMessage(
            `Hash collision! Hashes matched (#${result.nextState.patternHash}) but characters differ. Spurious hit resolved.`,
          );
        }
      } else {
        playDojoTone(nextActions % 8, { duration: 0.08 });
        setMessage(
          `Window rolled to index ${result.nextState.windowIndex}. Hash #${result.nextState.windowHash}.`,
        );
      }

      if (isDone(result.nextState)) {
        finishLevel(
          nextActions,
          `Needle locked on at index ${result.nextState.windowIndex}!`,
          playDojoFanfare,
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
      if (lower === 's' || key === 'ArrowRight') {
        attemptMove('slide');
      } else if (lower === 'v' || key === 'Enter') {
        attemptMove('verify');
      } else if (key === 'Escape' || lower === 'r') {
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

  const value = useMemo<NeedleGameContextValue>(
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

  return <NeedleGame.Provider value={value}>{children}</NeedleGame.Provider>;
}
