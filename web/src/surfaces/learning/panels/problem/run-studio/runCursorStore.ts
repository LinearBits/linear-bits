import { useSyncExternalStore } from 'react';

export interface RunCursor {
  line: number;
  column: number;
}

/**
 * Caret position outside React state: it changes on every keystroke, and only the
 * status bar's readout may re-render for it.
 */
export function createRunCursorStore() {
  let cursor: RunCursor = { line: 1, column: 1 };
  const listeners = new Set<() => void>();
  return {
    get: () => cursor,
    set: (line: number, column: number) => {
      if (cursor.line === line && cursor.column === column) return;
      cursor = { line, column };
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type RunCursorStore = ReturnType<typeof createRunCursorStore>;

export function useRunCursor(store: RunCursorStore): RunCursor {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
