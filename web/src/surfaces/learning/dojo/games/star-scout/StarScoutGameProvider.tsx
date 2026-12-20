import { useCallback, type ReactNode } from 'react';
import { useDojoGameKeys } from '@/surfaces/learning/dojo/ui/useDojoGameKeys';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoTone, playDojoFanfare } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  expandNextNode,
  createState,
  isDone,
  type ScoutLevel,
  type ScoutState,
} from './engine/scout';

export const STAR_SCOUT_GAME_ID = 'star-scout';

export type ScoutGameContextValue = DojoGameContextValue<
  ScoutLevel,
  {
    state: ScoutState;
    handleKey: (key: string) => boolean;
  }
>;

const ScoutGame = createDojoGameContext<ScoutGameContextValue>(
  'useScoutGame',
  'StarScoutGameProvider',
);

export const useScoutGame = ScoutGame.useGame;
export const useScoutBoard = ScoutGame.useBoard;

export function StarScoutGameProvider({
  children,
  gameId = STAR_SCOUT_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<ScoutLevel> & { children: ReactNode }) {
  const shell = useDojoGameShell({ gameId, levels: levelList });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    complete,
    failAction,
    finishLevel,
    resetShell,
  } = shell;

  const [state, setState] = useLevelScopedState<ScoutState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  const attemptExpand = useCallback(() => {
    if (complete) return;

    const result = expandNextNode(state, level);
    if (!result.ok) {
      failAction(result.reason ?? 'Failed to expand node.');
      return;
    }

    const nextActions = actions + 1;
    setActions(nextActions);
    setState(result.nextState);
    setError(false);

    if (result.reachedGoal) {
      setMessage(`Goal extracted! Optimal path traced in ${nextActions} expansions.`);
    } else {
      playDojoTone(nextActions % 8, { duration: 0.08 });
      setMessage(`Expanded lowest-f candidate. ${result.nextState.open.length} in open queue.`);
    }

    if (isDone(result.nextState)) {
      finishLevel(nextActions, `Goal reached in ${nextActions} expansions!`, playDojoFanfare);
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

  const handleKey = useDojoGameKeys(shell, resetLevel, (key) => {
    const lower = key.toLowerCase();
    if (lower === 'e' || key === ' ' || key === 'Enter') {
      attemptExpand();
    } else {
      return false;
    }
    return true;
  });

  return (
    <ScoutGame.Provider
      value={{
        ...shell,
        state,
        resetLevel,
        handleKey,
      }}
    >
      {children}
    </ScoutGame.Provider>
  );
}
