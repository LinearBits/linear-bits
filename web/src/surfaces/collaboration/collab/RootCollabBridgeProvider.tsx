import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type Context,
  type ReactNode,
} from 'react';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { defaultSession } from '@/lib/session/types';
import {
  detectAutoCollabFromLocation,
  useCollabBridgeStore,
  type CollabToolkitPanelProps,
} from '@/store/collab';
import type { ComponentType } from 'react';
import {
  CanvasCollabContext,
  CanvasHostActivityContext,
  CanvasPeerSelectionContext,
  CanvasPresenceContext,
  CanvasSubDocsContext,
  type CanvasCollabApi,
  type CanvasPresenceApi,
} from './canvasCollabContext';
import type {
  CanvasHostActivityApi,
  CanvasSubDocsApi,
  SubDocCursorPeers,
} from './state/collabTypes';
import { YjsCollabProvider, type YjsCollabApi } from './yjs/YjsCollabContext';
import type { CollabBridgeSnapshot } from './collabBridgeTypes';

export type { CollabBridgeSnapshot };

const GlobalCollabRuntime = lazy(() => import('./GlobalCollabRuntime'));

const noop = () => {};
const asyncNull = async () => null;
const returnFalse = () => false;
const subscribeNoop = () => noop;
const EMPTY_ARR: readonly never[] = [];
const EMPTY_OBJ: Readonly<Record<string, never>> = {};
const EMPTY_CURSORS: SubDocCursorPeers = {};
const IDLE_SESSION = defaultSession('solo');

const IDLE_COLLAB_API: CanvasCollabApi = {
  isGlobalBridge: true,
  status: 'idle',
  room: null,
  role: null,
  self: null,
  players: [],
  spectators: [],
  error: null,
  seatReplaced: false,
  signInRefused: false,
  ended: false,
  isCollaborating: false,
  isHost: false,
  session: IDLE_SESSION,
  getSessionMeta: () => IDLE_SESSION,
  getPlayback: () => undefined,
  subscribePlayback: subscribeNoop,
  getRoomState: () => null,
  subscribeRoomState: subscribeNoop,
  publishRoomState: returnFalse,
  startSession: (name) => useCollabBridgeStore.getState().startSession(name),
  startInterviewSession: (problemId, name, config, board) =>
    useCollabBridgeStore.getState().startInterviewSession(problemId, name, config, board),
  joinSession: (code, name, board) =>
    useCollabBridgeStore.getState().joinSession(code, name, board),
  leaveSession: () => useCollabBridgeStore.getState().leaveSession(),
  updateInterviewSettings: noop,
  resumeInterviewSession: (_row, _name) => {
    useCollabBridgeStore.getState().requestRuntime();
  },
  startTimer: noop,
  pauseTimer: noop,
  resumeTimer: noop,
  resetTimer: noop,
  setLocked: (locked) => useCollabBridgeStore.getState().setLocked(locked),
  publishInterviewEnded: returnFalse,
  setHostFollow: (on) => useCollabBridgeStore.getState().setHostFollow(on),
  setHostFrameFollow: (on) => useCollabBridgeStore.getState().setHostFrameFollow(on),
  patchInterviewRuntime: noop,
  retry: () => useCollabBridgeStore.getState().requestRuntime(),
  backendDegraded: false,
  dismissBackendBanner: noop,
  setSessionIdentity: noop,
  broadcastCursor: noop,
  broadcastSelection: noop,
  broadcastViewport: noop,
  broadcastDrag: noop,
  broadcastPing: noop,
  broadcastChat: (text) => useCollabBridgeStore.getState().sendRoomChat(text),
  broadcastReaction: noop,
  broadcastEditing: noop,
  broadcastSummon: (on) => useCollabBridgeStore.getState().broadcastSummon(on),
  broadcastLaser: noop,
  broadcastConnecting: noop,
  broadcastLocation: noop,
  comments: [],
  addComment: noop,
  replyComment: noop,
  resolveComment: noop,
  removeComment: noop,
  broadcastCandidateActivity: noop,
  subDocs: EMPTY_OBJ,
  updateSubDocPayload: noop,
  emit: noop,
  setComments: noop,
};

const IDLE_PRESENCE_API: CanvasPresenceApi = {
  peers: [],
  pings: [],
  followId: null,
  setFollowId: (action) => {
    const next =
      typeof action === 'function'
        ? action(useCollabBridgeStore.getState().summary.followId)
        : action;
    useCollabBridgeStore.getState().setFollowPeer(next);
  },
  broadcastPing: noop,
  reactions: [],
  summonedBy: null,
};

const IDLE_SUBDOCS_API: CanvasSubDocsApi = {
  getSubDocs: () => EMPTY_OBJ,
  subscribeSubDocs: subscribeNoop,
  setSubDocs: noop,
  updateSubDocPayload: noop,
  getSubDocCursors: () => EMPTY_CURSORS,
  subscribeSubDocCursors: subscribeNoop,
  emitSubDoc: noop,
  registerRelayFlush: subscribeNoop,
};

const IDLE_HOST_ACTIVITY_API: CanvasHostActivityApi = {
  hostCandidateActivity: [],
};

const IDLE_YJS_API: YjsCollabApi = {
  doc: null,
  mode: 'off',
  status: 'idle',
  synced: false,
  persistenceError: null,
  retry: asyncNull as unknown as () => void,
  mirrorSnapshots: noop,
  writeGraph: noop,
};

type BridgeKey = keyof CollabBridgeSnapshot;

function createBridgeContextStore() {
  let state: CollabBridgeSnapshot = {
    collab: IDLE_COLLAB_API,
    presence: IDLE_PRESENCE_API,
    peerSelections: EMPTY_ARR,
    subDocs: IDLE_SUBDOCS_API,
    hostActivity: IDLE_HOST_ACTIVITY_API,
    yjs: IDLE_YJS_API,
  };
  const listenersByKey: Record<BridgeKey, Set<() => void>> = {
    collab: new Set(),
    presence: new Set(),
    peerSelections: new Set(),
    subDocs: new Set(),
    hostActivity: new Set(),
    yjs: new Set(),
  };

  return {
    getSnapshot<K extends BridgeKey>(key: K): CollabBridgeSnapshot[K] {
      return state[key];
    },
    subscribe(key: BridgeKey, listener: () => void): () => void {
      const set = listenersByKey[key];
      set.add(listener);
      return () => set.delete(listener);
    },
    setSlot<K extends BridgeKey>(key: K, value: CollabBridgeSnapshot[K]): void {
      if (Object.is(state[key], value)) return;
      state = { ...state, [key]: value };
      listenersByKey[key].forEach((fn) => fn());
    },
    reset(): void {
      this.setSlot('collab', IDLE_COLLAB_API);
      this.setSlot('presence', IDLE_PRESENCE_API);
      this.setSlot('peerSelections', EMPTY_ARR);
      this.setSlot('subDocs', IDLE_SUBDOCS_API);
      this.setSlot('hostActivity', IDLE_HOST_ACTIVITY_API);
      this.setSlot('yjs', IDLE_YJS_API);
    },
  };
}

type BridgeStore = ReturnType<typeof createBridgeContextStore>;

function ContextSlotProvider<T>({
  store,
  slot,
  ContextObj,
  children,
}: {
  store: BridgeStore;
  slot: BridgeKey;
  ContextObj: Context<T>;
  children: ReactNode;
}) {
  const value = useSyncExternalStore(
    useCallback((cb) => store.subscribe(slot, cb), [store, slot]),
    () => store.getSnapshot(slot) as T,
    () => store.getSnapshot(slot) as T,
  );
  return <ContextObj.Provider value={value}>{children}</ContextObj.Provider>;
}

function YjsSlotProvider({ store, children }: { store: BridgeStore; children: ReactNode }) {
  const yjs = useSyncExternalStore(
    useCallback((cb) => store.subscribe('yjs', cb), [store]),
    () => store.getSnapshot('yjs'),
    () => store.getSnapshot('yjs'),
  );
  return <YjsCollabProvider value={yjs}>{children}</YjsCollabProvider>;
}

const BridgeSlots = memo(function BridgeSlots({
  store,
  children,
}: {
  store: BridgeStore;
  children: ReactNode;
}) {
  return (
    <ContextSlotProvider store={store} slot="collab" ContextObj={CanvasCollabContext}>
      <ContextSlotProvider store={store} slot="presence" ContextObj={CanvasPresenceContext}>
        <ContextSlotProvider
          store={store}
          slot="peerSelections"
          ContextObj={CanvasPeerSelectionContext}
        >
          <ContextSlotProvider store={store} slot="subDocs" ContextObj={CanvasSubDocsContext}>
            <ContextSlotProvider
              store={store}
              slot="hostActivity"
              ContextObj={CanvasHostActivityContext}
            >
              <YjsSlotProvider store={store}>{children}</YjsSlotProvider>
            </ContextSlotProvider>
          </ContextSlotProvider>
        </ContextSlotProvider>
      </ContextSlotProvider>
    </ContextSlotProvider>
  );
});

/**
 * Root-mounted zero-remount collaboration bridge. Keeps idle context values
 * mounted on cold boot with zero Yjs/realtime weight, and lazily loads
 * `GlobalCollabRuntime` as a sibling whenever collaboration is used or in URL.
 */
export function RootCollabBridgeProvider({
  children,
  toolkitPanelLoader,
}: {
  children: ReactNode;
  toolkitPanelLoader?: () => Promise<{
    default: ComponentType<CollabToolkitPanelProps>;
    AdmissionQueue?: ComponentType<{ compact?: boolean }>;
  }>;
}) {
  const [store] = useState(createBridgeContextStore);
  const runtimeRequested = useCollabBridgeStore((s) => s.runtimeRequested);

  useEffect(() => {
    if (runtimeRequested && toolkitPanelLoader) {
      useCollabBridgeStore.getState().registerToolkitPanelLoader(toolkitPanelLoader);
    }
  }, [runtimeRequested, toolkitPanelLoader]);

  // Auto-activate when an SPA navigation enters `/interview` or carries `?room=`/`?guestToken=`/`?canvas=`/`?poker=`.
  useEffect(() => {
    const check = () => {
      if (detectAutoCollabFromLocation()) {
        useCollabBridgeStore.getState().requestRuntime();
      }
    };
    check();
    const unsub = subscribeAppUrl(check);
    window.addEventListener('popstate', check);
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        (e.code === 'KeyL' || e.key.toLowerCase() === 'l')
      ) {
        e.preventDefault();
        const st = useCollabBridgeStore.getState();
        if (st.hubOpen) st.closeHub();
        else st.openHub();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsub();
      window.removeEventListener('popstate', check);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const syncSlot = useCallback(
    <K extends BridgeKey>(key: K, value: CollabBridgeSnapshot[K]) => {
      store.setSlot(key, value);
    },
    [store],
  );

  const resetAll = useCallback(() => {
    store.reset();
  }, [store]);

  return (
    <BridgeSlots store={store}>
      {children}
      {runtimeRequested ? (
        <Suspense fallback={null}>
          <GlobalCollabRuntime syncSlot={syncSlot} resetAll={resetAll} />
        </Suspense>
      ) : null}
    </BridgeSlots>
  );
}
