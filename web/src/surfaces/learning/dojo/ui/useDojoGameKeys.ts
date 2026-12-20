import { useCallback, useRef } from 'react';
import type { DojoGameShell } from './useDojoGameShell';

/**
 * A dojo game's key handler: its own moves first, then the keys every game
 * shares (`r`/Escape restart, `[`/`]` change level).
 *
 * The game is asked first because several bind `r` as a move, so a shared key
 * applies only when `onMove` returns false. After a win only the completion keys
 * act. The returned handler never changes identity.
 */
export function useDojoGameKeys(
  shell: Pick<
    DojoGameShell<{ id: string; par: number }>,
    'complete' | 'handleCompleteKey' | 'stepLevel'
  >,
  resetLevel: () => void,
  onMove: (key: string) => boolean,
): (key: string) => boolean {
  const latest = useRef({ shell, resetLevel, onMove });
  latest.current = { shell, resetLevel, onMove };

  return useCallback((key: string): boolean => {
    const { shell: current, resetLevel: reset, onMove: move } = latest.current;
    if (current.complete) return current.handleCompleteKey(key, reset);
    if (move(key)) return true;
    if (key === 'r' || key === 'Escape') reset();
    else if (key === '[') current.stepLevel(-1);
    else if (key === ']') current.stepLevel(1);
    else return false;
    return true;
  }, []);
}
