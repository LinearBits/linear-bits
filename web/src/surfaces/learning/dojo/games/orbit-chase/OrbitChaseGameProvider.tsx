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
  advanceOrbit,
  createState,
  isDone,
  type OrbitLevel,
  type OrbitState,
} from './engine/orbit';

export const ORBIT_CHASE_GAME_ID = 'orbit-chase';

export type OrbitGameContextValue = DojoGameContextValue<
  OrbitLevel,
  {
    state: OrbitState;
    handleKey: (key: string) => boolean;
  }
>;

const OrbitGame = createDojoGameContext<OrbitGameContextValue>(
  'useOrbitGame',
  'OrbitChaseGameProvider',
);

export const useOrbitGame = OrbitGame.useGame;
export const useOrbitBoard = OrbitGame.useBoard;

export function OrbitChaseGameProvider({
  children,
  gameId = ORBIT_CHASE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<OrbitLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<OrbitState>(levelId, () => createState(level));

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

    const result = advanceOrbit(state, level);
    if (!result.ok) {
      failAction(result.reason ?? 'Failed to advance pointers.');
      return;
    }

    const nextActions = actions + 1;
    setActions(nextActions);
    setState(result.nextState);
    setError(false);

    if (result.phaseChanged) {
      if (result.nextState.phase === 'locate') {
        playDojoBisect();
        setMessage(
          `Collision! Met at node ${result.nextState.rendezvousNode}. Slow reset to head; both move at 1x speed to find entrance!`,
        );
      } else if (result.nextState.phase === 'done') {
        setMessage(
          `Success! Both pointers met at cycle entrance node ${result.nextState.cycleEntrance}!`,
        );
      }
    } else {
      playDojoTone(nextActions % 8, { duration: 0.1 });
      if (result.nextState.phase === 'rendezvous') {
        setMessage(`Slow at ${result.nextState.slow}, Fast at ${result.nextState.fast}.`);
      } else {
        setMessage(
          `Both advancing 1x: Slow at ${result.nextState.slow}, Fast at ${result.nextState.fast}.`,
        );
      }
    }

    if (isDone(result.nextState)) {
      finishLevel(
        nextActions,
        `Cycle entrance solved at node ${result.nextState.cycleEntrance}!`,
        playDojoFanfare,
      );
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

  const value = useMemo<OrbitGameContextValue>(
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

  return <OrbitGame.Provider value={value}>{children}</OrbitGame.Provider>;
}
