import { useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type * as Y from 'yjs';
import type { PeerPresence } from '@/surfaces/collaboration/collab/state/collabTypes';
import { commentsMap, readAllComments, type CardThread } from './ideaBoardComments';

export interface RosterEntry {
  id: string;
  authorId: string;
  name: string;
  color: string;
  isSelf: boolean;
  isHost: boolean;
  watching: boolean;
  peer: PeerPresence | null;
}

interface ThreadStore {
  subscribe: (listener: () => void) => () => void;
  get: () => CardThread[];
}

const NO_THREADS: CardThread[] = [];
const NO_THREAD_STORE: ThreadStore = { subscribe: () => () => undefined, get: () => NO_THREADS };
const THREAD_STORES_TOKEN = createRuntimeToken<WeakMap<Y.Doc, Map<Y.Doc | null, ThreadStore>>>(
  'career/idea-board-thread-stores',
);

function threadStoreOf(
  runtime: AppRuntime,
  doc: Y.Doc | null,
  localDoc: Y.Doc | null,
): ThreadStore {
  if (!doc) return NO_THREAD_STORE;
  const threadStores = runtime.get(THREAD_STORES_TOKEN, () => new WeakMap());
  const local = localDoc && localDoc !== doc ? localDoc : null;
  let byLocal = threadStores.get(doc);
  if (!byLocal) threadStores.set(doc, (byLocal = new Map()));
  const known = byLocal.get(local);
  if (known) return known;
  const maps = [commentsMap(doc), ...(local ? [commentsMap(local)] : [])];
  const listeners = new Set<() => void>();
  let threads = readAllComments(doc, local);
  const refresh = () => {
    threads = readAllComments(doc, local);
    for (const listener of listeners) listener();
  };
  const store: ThreadStore = {
    subscribe: (listener) => {
      if (!listeners.size) {
        // Unwatched, the copy may have gone stale.
        threads = readAllComments(doc, local);
        for (const map of maps) map.observeDeep(refresh);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) for (const map of maps) map.unobserveDeep(refresh);
      };
    },
    get: () => threads,
  };
  byLocal.set(local, store);
  return store;
}

/**
 * Live comment threads of a board: the shared document's, plus this browser's
 * local layer (threads on private and host-only cards, which never sync).
 */
export function useCardComments(doc: Y.Doc | null, localDoc: Y.Doc | null = null): CardThread[] {
  const runtime = useAppRuntime();
  const store = threadStoreOf(runtime, doc, localDoc);
  return useSyncExternalStore(store.subscribe, store.get);
}
