import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useDojoGameKeys } from '@/surfaces/learning/dojo/ui/useDojoGameKeys';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoError, playDojoFanfare, playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  createState,
  getNode,
  isComplete,
  settleNode,
  shortestPath,
  shortestPathEdges,
  type Relaxation,
  type SignalLevel,
  type SignalState,
} from './engine/signal';

export const SIGNAL_GAME_ID = 'dijkstra';

export interface SignalFlash {
  relaxations: Relaxation[];
  tick: number;
}

export type SignalGameContextValue = DojoGameContextValue<
  SignalLevel,
  {
    state: SignalState;
    flash: SignalFlash | null;
    path: number[];
    pathEdges: Set<string>;
  }
>;

const SignalGame = createDojoGameContext<SignalGameContextValue>(
  'useSignalGame',
  'SignalGameProvider',
);

export const useSignalGame = SignalGame.useGame;
export const useSignalBoard = SignalGame.useBoard;

export function SignalGameProvider({
  children,
  gameId = SIGNAL_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SignalLevel> & { children: ReactNode }) {
  const shell = useDojoGameShell({ gameId, levels: levelList });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    complete,
    finishLevel,
    resetShell,
    triggerShake,
  } = shell;

  const [state, setState] = useLevelScopedState<SignalState>(levelId, () => createState(level));
  const [flash, setFlash] = useLevelScopedState<SignalFlash | null>(levelId, () => null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTick = useRef(0);

  const triggerFlash = useCallback(
    (relaxations: Relaxation[]) => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTick.current += 1;
      setFlash({ relaxations, tick: flashTick.current });
      flashTimer.current = setTimeout(() => setFlash(null), 700);
    },
    [setFlash],
  );

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
    setFlash(null);
  }, [level, resetShell, setFlash, setState]);

  /**
   * A wrong action is a mistake: it still costs an action, per the dojo rules.
   * Only the refused node shakes, so the shell's shake is keyed by node.
   */
  const failAction = useCallback(
    (key: number, msg: string) => {
      playDojoError();
      triggerShake(key);
      setError(true);
      setMessage(msg);
      setActions((a) => a + 1);
    },
    [setActions, setError, setMessage, triggerShake],
  );

  const name = useCallback((key: number) => getNode(level, key)?.name ?? `node ${key}`, [level]);

  const pressNode = useCallback(
    (key: number) => {
      const result = settleNode(level, state, key);
      if (!result.ok) {
        if (result.reason === 'settled') {
          setError(false);
          setMessage(
            `${name(key)} is already settled at distance ${state.dist[key]} — that value is final; pick an unsettled node.`,
          );
        } else if (result.reason === 'unreached') {
          failAction(
            key,
            `dist(${key})=∞ — the signal hasn't reached ${name(key)} yet. The closest unsettled node is ${name(result.minKey)} with dist(${result.minKey})=${result.minDist}.`,
          );
        } else {
          failAction(
            key,
            `dist(${key})=${result.dist} but dist(${result.minKey})=${result.minDist} — settle the closest; no later route can undercut it.`,
          );
        }
        return;
      }

      const spent = actions + 1;
      const nextState = result.state;
      setState(nextState);
      setActions(spent);
      setError(false);
      triggerFlash(result.relaxations);

      if (isComplete(level, nextState)) {
        const path = shortestPath(level, nextState);
        const route = path.map((k) => getNode(level, k)?.name ?? k).join(' → ');
        finishLevel(
          spent,
          `${route} — total ${nextState.dist[level.target]}. Shortest route locked in.`,
          playDojoFanfare,
        );
        return;
      }

      playDojoTone(nextState.settled.length - 1);
      const improved = result.relaxations.filter((r) => r.improved);
      const updates = improved
        .map((r) => `dist(${r.to}) ${r.oldDist === Infinity ? '∞' : r.oldDist}→${r.newDist}`)
        .join(', ');
      setMessage(
        `Settled ${name(key)} at distance ${nextState.dist[key]} — final forever.${
          improved.length > 0 ? ` Relaxed: ${updates}.` : ' No neighbor improved.'
        }`,
      );
    },
    [
      actions,
      failAction,
      finishLevel,
      level,
      name,
      setActions,
      setError,
      setMessage,
      setState,
      state,
      triggerFlash,
    ],
  );

  const handleKey = useDojoGameKeys(shell, resetLevel, (key) => {
    if (/^[1-9]$/.test(key)) {
      const digit = Number(key);
      if (getNode(level, digit)) pressNode(digit);
      else return false;
    } else {
      return false;
    }
    return true;
  });

  const path = useMemo(
    () => (complete ? shortestPath(level, state) : []),
    [complete, level, state],
  );
  const pathEdges = useMemo(
    () => (complete ? shortestPathEdges(level, state) : new Set<string>()),
    [complete, level, state],
  );

  return (
    <SignalGame.Provider
      value={{
        ...shell,
        state,
        flash,
        path,
        pathEdges,
        resetLevel,
        handleKey,
      }}
    >
      {children}
    </SignalGame.Provider>
  );
}
