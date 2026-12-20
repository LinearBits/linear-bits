import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { DojoGameShell } from './useDojoGameShell';

/**
 * What a dojo game publishes to its board, cards and page: the shared shell, the
 * two entry points the page calls, and in `Own` whatever the game itself keeps.
 */
export type DojoGameContextValue<
  L extends { id: string; par: number },
  Own = unknown,
> = DojoGameShell<L> & {
  /** Restart this level: shell state plus the game's own board. */
  resetLevel: () => void;
  /** True when the game consumed the key; see `useDojoGameKeyboard`. */
  handleKey: (key: string) => boolean;
} & Own;

/**
 * Fields a refused key changes: the shell's action count, message and error, and
 * the node shake toposort keeps in state. The board view leaves them out.
 */
const VOLATILE_FIELDS = ['actions', 'message', 'error', 'shake'] as const;
const VOLATILE = new Set<string>(VOLATILE_FIELDS);

/** What a board reads: the whole value minus the volatile shell fields. */
type DojoGameBoardValue<V> = Omit<V, (typeof VOLATILE_FIELDS)[number]>;

interface DojoKeyedValue {
  handleKey: (key: string) => boolean;
}

/** A game's context: the provider to wrap its subtree, and the hooks to read it. */
export interface DojoGameContext<V extends DojoKeyedValue> {
  Provider: (props: { value: V; children?: ReactNode }) => ReactElement;
  /** The whole value; re-renders on every key. For the page, status line and cards. */
  useGame: () => V;
  /**
   * The board view. Its identity holds until a non-volatile field changes, and
   * `handleKey` is a stable forwarder to the latest handler, so a memoized board
   * skips the render a refused key used to cost it.
   */
  useBoard: () => DojoGameBoardValue<V>;
}

function sameFields(prev: Record<string, unknown>, next: Record<string, unknown>): boolean {
  const fields = Object.keys(next);
  if (Object.keys(prev).length !== fields.length) return false;
  return fields.every((field) => field in prev && Object.is(prev[field], next[field]));
}

/**
 * Keep the previous board view while every field it carries is unchanged.
 * `handleKey` is recreated by every move (it closes over the action count), so
 * the view carries a stable forwarder instead; boards only call it from events.
 */
function useBoardView<V extends DojoKeyedValue>(value: V): DojoGameBoardValue<V> {
  const latest = useRef(value);
  latest.current = value;
  const handleKey = useCallback((key: string) => latest.current.handleKey(key), []);
  const cache = useRef<{ value: V; view: Record<string, unknown> } | null>(null);

  const prev = cache.current;
  if (prev?.value !== value) {
    const view: Record<string, unknown> = { handleKey };
    for (const [field, fieldValue] of Object.entries(value)) {
      if (field !== 'handleKey' && !VOLATILE.has(field)) view[field] = fieldValue;
    }
    cache.current = { value, view: prev && sameFields(prev.view, view) ? prev.view : view };
  }
  return cache.current!.view as DojoGameBoardValue<V>;
}

/** The previous object while every field is unchanged, so consumers can skip. */
function useStableFields<V extends object>(value: V): V {
  const stable = useRef(value);
  if (!sameFields(stable.current as Record<string, unknown>, value as Record<string, unknown>)) {
    stable.current = value;
  }
  return stable.current;
}

/**
 * One dojo game's React context: the provider plus the reading hooks. Games pass
 * a plain object literal; the provider keeps its identity while no field changed.
 */
export function createDojoGameContext<V extends DojoKeyedValue>(
  hookName: string,
  providerName: string,
): DojoGameContext<V> {
  const Context = createContext<V | null>(null);
  Context.displayName = providerName;
  const BoardContext = createContext<DojoGameBoardValue<V> | null>(null);
  BoardContext.displayName = `${providerName}Board`;

  function Provider(props: { value: V; children?: ReactNode }): ReactElement {
    const value = useStableFields(props.value);
    const board = useBoardView(value);
    return createElement(
      Context.Provider,
      { value },
      createElement(BoardContext.Provider, { value: board }, props.children),
    );
  }

  function useGame(): V {
    const value = useContext(Context);
    if (!value) throw new Error(`${hookName} must be used within ${providerName}`);
    return value;
  }

  function useBoard(): DojoGameBoardValue<V> {
    const value = useContext(BoardContext);
    if (!value) throw new Error(`${hookName} must be used within ${providerName}`);
    return value;
  }

  return { Provider, useGame, useBoard };
}
