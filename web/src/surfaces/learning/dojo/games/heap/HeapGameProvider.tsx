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
  isComplete,
  type HeapLevel,
  type HeapMove,
  type HeapState,
} from './engine/heap';

export const HEAP_GAME_ID = 'heap';

export type HeapGameContextValue = DojoGameContextValue<
  HeapLevel,
  {
    state: HeapState;
  }
>;

const HeapGame = createDojoGameContext<HeapGameContextValue>('useHeapGame', 'HeapGameProvider');

export const useHeapGame = HeapGame.useGame;
export const useHeapBoard = HeapGame.useBoard;

export function HeapGameProvider({
  children,
  gameId = HEAP_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<HeapLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<HeapState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  const playMove = useCallback(
    (move: HeapMove) => {
      const before = state;
      const result = applyMove(before, move);
      if (!result.ok) {
        failAction(result.message);
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);

      const i = before.phase.kind === 'done' ? 0 : before.phase.index;
      const v = before.heap[i]!;
      let msg: string;
      if (result.kind === 'swap') {
        const displaced = before.heap[result.index]!;
        msg =
          move === 'up'
            ? `${v} < ${displaced} — swapped up into slot ${result.index}; keep checking the parent.`
            : `${v} > ${displaced} — swapped down into slot ${result.index}; keep checking the children.`;
      } else if (result.servedNow.length > 0) {
        const served = result.servedNow.join(', then ');
        msg =
          result.state.phase.kind === 'siftDown'
            ? `${v} settles — pop serves ${served} and the last slot's value takes the root.`
            : `${v} settles — pop serves ${served} and the heap runs empty.`;
      } else {
        msg = `${v} settles in slot ${i} — every parent ≤ its children again.`;
      }

      if (isComplete(result.state)) {
        finishLevel(spent, msg);
      } else {
        setMessage(msg);
      }
    },
    [actions, failAction, finishLevel, setActions, setError, setMessage, setState, state],
  );

  const handleKey = useDojoGameKeys(shell, resetLevel, (key) => {
    switch (key) {
      case 'u':
      case 'ArrowUp':
        playMove('up');
        break;
      case 'h':
      case 'ArrowLeft':
        playMove('left');
        break;
      case 'l':
      case 'ArrowRight':
        playMove('right');
        break;
      case 'Enter':
      case ' ':
        playMove('settle');
        break;
      default:
        return false;
    }
    return true;
  });

  return (
    <HeapGame.Provider
      value={{
        ...shell,
        state,
        resetLevel,
        handleKey,
      }}
    >
      {children}
    </HeapGame.Provider>
  );
}
