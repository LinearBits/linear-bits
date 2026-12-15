import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * `useState` for game state that belongs to one level.
 *
 * Providers used to rebuild their state in an effect when `levelId` changed.
 * An effect runs after a render, and that render already paired the new level
 * with the previous level's state: a cursor, stack or visit list pointing at
 * cells the new level does not have, which crashed boards, completion cards and
 * engine calls on an ordinary "Next level".
 *
 * This rebuilds during render instead — React's adjust-state-on-prop-change
 * pattern, as FloodGameProvider does by hand: React re-runs the provider before
 * rendering any child, so nothing ever sees the mismatched pair.
 */
export function useLevelScopedState<S>(
  levelId: string,
  init: () => S,
): [S, Dispatch<SetStateAction<S>>] {
  const [scoped, setScoped] = useState(() => ({ levelId, state: init() }));
  let current = scoped;
  if (scoped.levelId !== levelId) {
    current = { levelId, state: init() };
    setScoped(current);
  }
  const setState = useCallback<Dispatch<SetStateAction<S>>>((next) => {
    setScoped((previous) => ({
      levelId: previous.levelId,
      state: typeof next === 'function' ? (next as (prev: S) => S)(previous.state) : (next as S),
    }));
  }, []);
  return [current.state, setState];
}
