import { useCallback, type ReactNode } from 'react';
import { useDojoGameKeys } from '@/surfaces/learning/dojo/ui/useDojoGameKeys';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  applyMove,
  createState,
  cursorNode,
  currentOp,
  describeMove,
  describeRefusal,
  isComplete,
  movePick,
  pendingMerge,
  staleCount,
  type SentinelLevel,
  type SentinelMove,
  type SentinelOp,
  type SentinelState,
} from './engine/sentinel';

export const SENTINEL_GAME_ID = 'segment-tree';

export type SentinelGameContextValue = DojoGameContextValue<
  SentinelLevel,
  {
    state: SentinelState;
    op: SentinelOp | null;
    /** Tower the query walk is standing on, or null when no query is open. */
    cursor: number | null;
    /** Tower the merge ring stands on — `u` raises whichever one this is. */
    pick: number;
    /** How many towers still hold a stale total. */
    stale: number;
  }
>;

const SentinelGame = createDojoGameContext<SentinelGameContextValue>(
  'useSentinelGame',
  'SentinelGameProvider',
);

export const useSentinelGame = SentinelGame.useGame;
export const useSentinelBoard = SentinelGame.useBoard;

export function SentinelGameProvider({
  children,
  gameId = SENTINEL_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SentinelLevel> & { children: ReactNode }) {
  const shell = useDojoGameShell({ gameId, levels: levelList });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    failAction,
    finishLevel,
    resetShell,
  } = shell;

  const [state, setState] = useLevelScopedState<SentinelState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  const step = useCallback(
    (move: SentinelMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        failAction(describeRefusal(state, result));
        return;
      }

      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);

      // One line, built before the completion check: an op that settles keeps
      // its own sentence even when it is also the op that ends the level.
      const line = describeMove(level, state, result);
      if (isComplete(result.state)) finishLevel(spent, line);
      else setMessage(line);
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  // Aim is not a move: sliding the ring costs no action and changes no total,
  // so a player may look around freely. Committing with u is what is graded.
  const aim = useCallback(
    (dir: -1 | 1) => {
      setState((current) => movePick(current, dir));
    },
    [setState],
  );

  const handleKey = useDojoGameKeys(shell, resetLevel, (key) => {
    switch (key) {
      case 'h':
      case 'ArrowLeft':
        aim(-1);
        break;
      case 'l':
      case 'ArrowRight':
        aim(1);
        break;
      case 'u':
        step({ kind: 'merge', node: state.pick });
        break;
      case 't':
        step({ kind: 'take' });
        break;
      case 's':
        step({ kind: 'split' });
        break;
      case 'Enter':
      case ' ':
        // Settle only where a merge is on the table at all. Mid-query the
        // choice between take and split is the lesson, so it stays unbound.
        if (pendingMerge(state) === null) return false;
        else step({ kind: 'merge', node: state.pick });
        break;
      default:
        return false;
    }
    return true;
  });

  return (
    <SentinelGame.Provider
      value={{
        ...shell,
        state,
        op: currentOp(level, state),
        cursor: cursorNode(state),
        pick: state.pick,
        stale: staleCount(state),
        resetLevel,
        handleKey,
      }}
    >
      {children}
    </SentinelGame.Provider>
  );
}
