import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { DojoLevelSet } from './dojoLevelSet';
import type { DojoGameShell } from './useDojoGameShell';

/**
 * What a dojo game publishes to its own boards, cards and page: the shared
 * shell exactly as `useDojoGameShell` returns it, the two level-set fields the
 * frame and the cards read, the progress namespace this instance plays under,
 * the two entry points the page frame calls — and, in `Own`, whatever that one
 * game keeps for itself (its engine state and any derived board data).
 *
 * Every game used to restate the shell's members three times over: once in a
 * hand-written context interface, once in the destructure off the hook, and
 * once in the context memo's dependency array. Three copies of one list drift
 * in three different ways — a member added to the shell reached a game's board
 * only if someone edited all three places in all 58 games; a member left out of
 * one game's interface was still readable off the object at runtime, so the
 * type said less than the value; and a dependency array that fell one name
 * short of the object it built handed stale closures to the boards. Naming the
 * shell once as an intersection makes all three impossible to disagree.
 */
export type DojoGameContextValue<
  L extends { id: string; par: number },
  Own = unknown,
> = DojoGameShell<L> &
  Pick<DojoLevelSet<L>, 'levels' | 'levelIds'> & {
    /** Progress namespace: the catalog id, or one problem's arcade id. */
    gameId: string;
    /** Restart this level — shell state plus the game's own board. */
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

/**
 * One dojo game's React context: the provider plus the reading hooks.
 *
 * The three pieces this replaces — `createContext(null)`, a `useContext` call,
 * and the `if (!ctx) throw` that turns the null default into a usable message —
 * were copied into all 58 games, and a copied throw is only as good as the copy:
 * a hook that forgets it hands `null` to a board, which then fails somewhere
 * far away with `Cannot read properties of null`, naming neither the game nor
 * the missing provider. Both names are arguments so the message stays the one
 * each game already printed.
 */
export function createDojoGameContext<V extends DojoKeyedValue>(
  hookName: string,
  providerName: string,
): DojoGameContext<V> {
  const Context = createContext<V | null>(null);
  Context.displayName = providerName;
  const BoardContext = createContext<DojoGameBoardValue<V> | null>(null);
  BoardContext.displayName = `${providerName}Board`;

  function Provider({ value, children }: { value: V; children?: ReactNode }): ReactElement {
    const board = useBoardView(value);
    return createElement(
      Context.Provider,
      { value },
      createElement(BoardContext.Provider, { value: board }, children),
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
