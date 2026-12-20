import { useCallback, useEffect, useRef, useState } from 'react';

/** How one kind of viewer copy is kept in this browser. Pass a module constant. */
export interface ViewerCopyStore<T> {
  key: (viewerKey: string) => string;
  read: (viewerKey: string) => T;
  /** False when storage refused the write. */
  write: (viewerKey: string, copy: T) => boolean;
}

/**
 * One viewer's device copy as React state. `syncRequest` moves whenever the
 * copy should be sent to the account again.
 */
export function useViewerCopy<T>(
  viewerKey: string,
  store: ViewerCopyStore<T>,
): {
  local: T;
  updateLocal: (updater: (copy: T) => T) => void;
  refreshLocal: () => void;
  syncRequest: number;
  requestSync: () => void;
} {
  const [state, setState] = useState(() => ({ viewerKey, copy: store.read(viewerKey) }));
  const local = state.viewerKey === viewerKey ? state.copy : store.read(viewerKey);
  const latest = useRef({ viewerKey, copy: local, stored: true });
  if (latest.current.viewerKey !== viewerKey) {
    latest.current = { viewerKey, copy: local, stored: true };
  }
  const [syncRequest, setSyncRequest] = useState(0);
  const requestSync = useCallback(() => setSyncRequest((request) => request + 1), []);

  const updateLocal = useCallback(
    (updater: (copy: T) => T) => {
      const current = latest.current;
      // Storage first, so another tab's edits survive; memory when it is blocked.
      const base =
        current.viewerKey === viewerKey && !current.stored ? current.copy : store.read(viewerKey);
      const copy = updater(base);
      latest.current = { viewerKey, copy, stored: store.write(viewerKey, copy) };
      setState({ viewerKey, copy });
    },
    [store, viewerKey],
  );

  const refreshLocal = useCallback(() => {
    if (latest.current.viewerKey === viewerKey && !latest.current.stored) return;
    const copy = store.read(viewerKey);
    latest.current = { viewerKey, copy, stored: true };
    setState({ viewerKey, copy });
  }, [store, viewerKey]);

  // Sign-in puts this account's set-aside copy back after the page may already
  // have rendered, and another tab can write it too.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== store.key(viewerKey) && event.key !== store.key('guest')) return;
      refreshLocal();
      if (event.newValue !== null) requestSync();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refreshLocal, requestSync, store, viewerKey]);

  return { local, updateLocal, refreshLocal, syncRequest, requestSync };
}
