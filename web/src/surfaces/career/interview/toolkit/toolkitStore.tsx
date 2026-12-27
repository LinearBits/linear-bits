/**
 * Session Toolkit shared store — one host-folded state tree for every tool.
 *
 * The realtime room only lets the host publish shared state and relays every
 * other frame to the whole room, so each tool is written as a pure reducer:
 *
 *   solo   : no room — actions reduce locally and persist to localStorage.
 *   host   : actions reduce locally, then the whole tree is published under
 *            `RoomState.tk`. Guest actions arrive as `{ __tk: slot, a }` relay
 *            frames and are folded through the same reducer, so permission
 *            rules live in one place (`ctx.role`, `ctx.fromId`).
 *   guest  : the tree is read from the room's shared state; `dispatch` sends a
 *            frame to the host alone (`to: 'host'`, so a blind ballot never
 *            crosses the room) and waits for the host to publish the result.
 *
 * What the host publishes is each tool's `publish` projection of its state:
 * unrevealed scores, blind cards and anonymous voters stay on the host.
 * Spectators watch; their frames are never folded.
 *
 * The provider is mounted once for the whole Tools surface, so the host folds
 * frames for every tool even while it is looking at a different one. A host
 * that (re)joins a room with state already published adopts the room until its
 * first own commit — the same rule Planning Poker uses — and leaving a room
 * keeps the last snapshot as the solo session.
 *
 * A tool reads only its own slot (`useToolkitTool` subscribes to that slot),
 * so a vote in a poll never re-renders an open retro or the timer. A guest's
 * mirror keeps a slot's object while its content is unchanged, because every
 * frame from the host carries the whole tree freshly parsed.
 */
import { isRecord } from '@/lib/utils/isRecord';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useGameRoom } from '@/surfaces/collaboration/realtime';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import { hiddenToolkitSlots } from '../board/boardSharePolicy';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { readPlayerName, subscribePlayerName } from '../planning-poker/playerName';
import { LOCAL_SELF_ID } from './shared';

import {
  adoptAsHost,
  adoptTree,
  buildConnToStableMap,
  buildGuestMirrorTree,
  buildToolkitPeers,
  extractTree,
  mergeTree,
  NO_TOOLKIT_SLOTS,
  pendingFlushesOf,
  PERSIST_MS,
  publishedTree,
  readStored,
  rekeyPeer,
  rekeyTree,
  TOOLKIT_STATE_KEY,
  writeStored,
  type AnyToolDef,
  type ToolContext,
  type ToolDef,
  type ToolHandle,
  type ToolkitLocalScope,
  type ToolkitPeer,
  type ToolkitRoomFacts,
  type ToolkitSlots,
  type ToolkitStoreValue,
  type ToolRole,
} from './toolkitTreeStorage';

export { rekeyPeer };
export type {
  AnyToolDef,
  ToolContext,
  ToolDef,
  ToolHandle,
  ToolkitLocalScope,
  ToolkitPeer,
  ToolkitRoomFacts,
  ToolkitStoreValue,
};

const ToolkitStoreContext = createContext<ToolkitStoreValue | null>(null);

/** Stable for the provider's life: one slot's state and a change signal. */
const ToolkitSlotsContext = createContext<ToolkitSlots | null>(null);
const ToolkitRoomContext = createContext<ToolkitRoomFacts | null>(null);

export function ToolkitStoreProvider({
  tools,
  localScope = null,
  children,
}: {
  tools: readonly AnyToolDef[];
  /** Keep these slots' solo state per board variant (read once, at mount). */
  localScope?: ToolkitLocalScope | null;
  children: ReactNode;
}) {
  const runtime = useAppRuntime();
  const {
    sharedState,
    publishState,
    send,
    subscribe,
    subscribeState,
    self,
    role,
    players,
    spectators,
    room,
    connected,
    serverClockOffset,
  } = useGameRoom();
  const serverClockOffsetRef = useRef(serverClockOffset);
  serverClockOffsetRef.current = serverClockOffset;
  const defs = useMemo(() => new Map(tools.map((def) => [def.slot, def] as const)), [tools]);

  const solo = self === null;
  const isHost = solo || role === 'host';
  const [localName, setLocalName] = useState(() => readPlayerName());
  useEffect(() => subscribePlayerName(() => setLocalName(readPlayerName())), []);

  const [scope] = useState(localScope);
  const statesRef = useRef<Record<string, unknown> | null>(null);
  /** The tree as stored at mount, before `adopt` — for a host reclaiming its room. */
  const heldRef = useRef<Record<string, unknown> | null>(null);
  if (statesRef.current === null) {
    const held: Record<string, unknown> = {};
    statesRef.current = readStored(defs, scope, held, runtime);
    heldRef.current = held;
  }
  const [version, bump] = useReducer((n: number) => n + 1, 0);
  const hostOwns = useRef(false);

  const sharedTree = useMemo(() => extractTree(sharedState), [sharedState]);

  // Latest shared envelope, kept fresh outside the render cycle so a publish
  // never clobbers a sibling key (Planning Poker's `poker`) with a stale base.
  const latestShared = useRef<unknown>(sharedState);
  latestShared.current = sharedState;
  useEffect(
    () =>
      subscribeState((next) => {
        latestShared.current = next;
      }),
    [subscribeState],
  );

  // The seat we last held, so leaving a room can hand its state back to the
  // local identity (self is already null by the time we notice).
  const liveSelfId = self ? peerAuthorId(self) : LOCAL_SELF_ID;
  const lastSeat = useRef<{ id: string; name: string } | null>(null);
  if (self) lastSeat.current = { id: liveSelfId, name: self.name };
  const lastServerOffset = useRef<number | null>(null);
  if (!solo) {
    const offset = serverClockOffsetRef.current();
    if (offset !== null) lastServerOffset.current = offset;
  }

  // Joining a room: the solo identity becomes this seat. A host's local
  // session is about to seed the room, so its cards, votes and check-ins must
  // belong to the real peer id, not the placeholder.
  const wasSolo = useRef(solo);
  if (!solo && wasSolo.current) {
    lastServerOffset.current = serverClockOffsetRef.current();
    hostOwns.current = false;
    statesRef.current = rekeyTree(statesRef.current, LOCAL_SELF_ID, liveSelfId, self.name);
    if (heldRef.current) {
      heldRef.current = rekeyTree(heldRef.current, LOCAL_SELF_ID, liveSelfId, self.name);
    }
  }

  // A guest promoted to host (the host left and the hub handed the seat on)
  // holds the room's copy: each tool's `publish` projection, on the last
  // host's clock. Taken as the truth, unrevealed scores read 0 and anonymous
  // votes count twice. Adopt it the way a host adopts a room it did not write,
  // own it from here, and republish it once (the effect below).
  const wasHost = useRef(isHost);
  const promotedRef = useRef(false);
  // Handing the seat on ends ownership. A host demoted in place (a relay blip
  // let the hub promote someone else) mirrors that host's projection from
  // here; promoted again later, it must adopt it, not take it as its own.
  if (!isHost) hostOwns.current = false;
  if (!solo && isHost && !wasHost.current && !hostOwns.current && sharedTree) {
    const mirrored = mergeTree(statesRef.current, sharedTree, defs);
    const offset = serverClockOffsetRef.current();
    const now = Date.now();
    const tree: Record<string, unknown> = { ...mirrored };
    for (const def of defs.values()) {
      // Only what came from the room: a slot the room never held is this seat's own.
      if (mirrored[def.slot] === sharedTree[def.slot]) {
        tree[def.slot] = adoptAsHost(def, mirrored[def.slot], offset, now);
      }
    }
    statesRef.current = tree;
    hostOwns.current = true;
    promotedRef.current = true;
  }
  wasHost.current = isHost;

  // Room authority until the host commits something itself; guests mirror
  // the room the whole time so leaving keeps the last snapshot.
  if (!solo && sharedTree && (!isHost || !hostOwns.current)) {
    const adoption = { changed: false };
    statesRef.current = mergeTree(
      statesRef.current,
      sharedTree,
      defs,
      isHost,
      isHost ? heldRef.current : null,
      isHost
        ? (def, value) => {
            adoption.changed = true;
            return adoptAsHost(def, value, serverClockOffsetRef.current(), Date.now());
          }
        : null,
    );
    // A returning host whose stored tree was out of step with the room took a
    // slot it did not write (an anonymous poll closes as carried). Until it was
    // republished the room still showed the poll open and guests' votes were
    // dropped, and each render adopted it again. Own it and republish once,
    // as a promotion does.
    if (adoption.changed) {
      hostOwns.current = true;
      promotedRef.current = true;
    }
  }

  // Leaving a room: keep the last snapshot as the solo session.
  if (solo && !wasSolo.current) {
    // A tree this seat did not write is the room's copy, on the last host's
    // clock: frozen as is, a guest's running stage kept the clock gap between
    // the two devices (2 min behind froze 1 min into 10 at 11:00).
    const roomCopy = !hostOwns.current;
    hostOwns.current = false;
    heldRef.current = null;
    const seat = lastSeat.current;
    let tree = seat
      ? rekeyTree(statesRef.current, seat.id, LOCAL_SELF_ID, localName || 'You')
      : statesRef.current;
    if (roomCopy) {
      const offset = serverClockOffsetRef.current() ?? lastServerOffset.current;
      lastServerOffset.current = null;
      tree = { ...tree };
      for (const def of defs.values()) {
        const value = tree[def.slot];
        if (def.localize && def.isState(value)) tree[def.slot] = def.localize(value, offset);
      }
    } else {
      lastServerOffset.current = null;
    }
    statesRef.current = adoptTree(tree, defs);
    writeStored(statesRef.current, scope);
  }
  wasSolo.current = solo;

  const soloRef = useRef(solo);
  soloRef.current = solo;
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;

  const connToStable = useMemo(
    () => buildConnToStableMap(self, players, spectators),
    [self, players, spectators],
  );
  const connToStableRef = useRef(connToStable);
  connToStableRef.current = connToStable;

  const peers = useMemo<ToolkitPeer[]>(
    () => buildToolkitPeers(solo, localName, self, players, spectators, liveSelfId),
    [solo, localName, self, players, spectators, liveSelfId],
  );
  const peersRef = useRef(peers);
  peersRef.current = peers;

  const selfId = solo ? LOCAL_SELF_ID : liveSelfId;
  const selfName = solo ? localName || 'You' : self.name;
  const selfRole: ToolRole = isHost ? 'host' : role === 'spectator' ? 'spectator' : 'player';

  // Tools the host keeps from guests (board share settings): their state is
  // never published and guest actions on them are dropped.
  const boardSession = useCanvasCollabOptional()?.session;
  const hiddenKey = [...hiddenToolkitSlots(boardSession)].sort().join(',');
  const hiddenRef = useRef<ReadonlySet<string>>(new Set());
  hiddenRef.current = new Set(hiddenKey ? hiddenKey.split(',') : []);

  const publishAll = useCallback(() => {
    const base = isRecord(latestShared.current) ? latestShared.current : {};
    const tree = publishedTree(statesRef.current ?? {}, defs);
    for (const slot of hiddenRef.current) delete tree[slot];
    publishState({ ...base, [TOOLKIT_STATE_KEY]: tree });
  }, [publishState, defs]);

  // Typing in a tool commits per keystroke: the tree reaches storage once the
  // burst settles (and on unmount or page hide), not on every key.
  const pendingSlots = useRef(new Set<string>());
  const persistTimer = useRef<number | null>(null);
  const flushStored = useCallback(() => {
    if (persistTimer.current !== null) window.clearTimeout(persistTimer.current);
    persistTimer.current = null;
    pendingFlushesOf(runtime).delete(flushStored);
    const slots = [...pendingSlots.current];
    pendingSlots.current.clear();
    const tree = statesRef.current;
    if (!slots.length || !tree) return;
    if (!scope) {
      writeStored(tree, null);
      return;
    }
    // One write for the board's own slots, one for the shared ones.
    const own = slots.find((slot) => scope.slots.includes(slot));
    const shared = slots.find((slot) => !scope.slots.includes(slot));
    if (own !== undefined) writeStored(tree, scope, own);
    if (shared !== undefined) writeStored(tree, scope, shared);
  }, [runtime, scope]);
  useEffect(() => {
    window.addEventListener('pagehide', flushStored);
    return () => {
      window.removeEventListener('pagehide', flushStored);
      flushStored();
    };
  }, [flushStored]);

  const commit = useCallback(
    (slot: string, next: unknown) => {
      const current = statesRef.current ?? {};
      if (current[slot] === next) return;
      statesRef.current = { ...current, [slot]: next };
      pendingSlots.current.add(slot);
      if (persistTimer.current === null) {
        persistTimer.current = window.setTimeout(flushStored, PERSIST_MS);
        pendingFlushesOf(runtime).add(flushStored);
      }
      bump();
      if (!soloRef.current) {
        hostOwns.current = true;
        publishAll();
      }
    },
    [publishAll, flushStored, runtime],
  );

  const contextFor = useCallback((fromId: string): ToolContext => {
    const stableId = connToStableRef.current.get(fromId) ?? fromId;
    const peer = peersRef.current.find((item) => item.id === stableId);
    return {
      fromId: stableId,
      fromName: peer?.name ?? 'Someone',
      // A frame from someone not on the roster is treated as a watcher's.
      role: peer?.role ?? 'spectator',
      now: Date.now(),
      serverOffset: serverClockOffsetRef.current(),
    };
  }, []);

  const fold = useCallback(
    (slot: string, action: unknown, ctx: ToolContext) => {
      const def = defs.get(slot);
      // Watch-only seats never write, whatever a hand-built frame says.
      if (!def || ctx.role === 'spectator' || !def.isAction(action)) return;
      const current = statesRef.current?.[slot];
      const state = def.isState(current) ? current : def.initial();
      commit(slot, def.reduce(state, action, ctx));
    },
    [defs, commit],
  );

  // Host folds guest frames.
  useEffect(
    () =>
      subscribe((data, fromId) => {
        if (!isHostRef.current || soloRef.current) return;
        if (!isRecord(data) || typeof data.__tk !== 'string') return;
        if (hiddenRef.current.has(data.__tk)) return;
        fold(data.__tk, data.a, contextFor(fromId));
      }),
    [subscribe, fold, contextFor],
  );

  // A fresh room gets the host's local session as its opening state, only once
  // a welcome has delivered `sharedState` (never on transient null pre-sync).
  const seeded = sharedTree !== null;
  const welcomed = connected && self !== null;
  useEffect(() => {
    if (solo || !isHost || !welcomed || seeded) return;
    hostOwns.current = true;
    publishAll();
  }, [solo, isHost, welcomed, seeded, publishAll]);

  // A promotion or a returning host's adoption (above) republishes what it
  // adopted, so the room sees the closed carried-over polls and the timer on
  // this host's clock at once. The flag clears before the publish, and the
  // adoption is not repeated once the host owns the tree, so this sends once.
  useEffect(() => {
    if (!promotedRef.current || solo || !isHost) return;
    promotedRef.current = false;
    publishAll();
  }, [solo, isHost, sharedTree, publishAll]);

  // Hiding or showing a tool republishes the room's tree at once.
  const publishedHidden = useRef(hiddenKey);
  useEffect(() => {
    if (publishedHidden.current === hiddenKey) return;
    publishedHidden.current = hiddenKey;
    if (!solo && isHost && connected && seeded) publishAll();
  }, [hiddenKey, solo, isHost, connected, seeded, publishAll]);

  // Host-side clocks (stage timer, spinner…) wake at the next deadline a tool
  // reports, so an idle board schedules nothing.
  let nextDue = Infinity;
  if (isHost) {
    for (const def of defs.values()) {
      if (!def.tick || !def.due) continue;
      const current = statesRef.current?.[def.slot];
      if (!def.isState(current)) continue;
      const due = def.due(current);
      if (due !== null) nextDue = Math.min(nextDue, due);
    }
  }
  useEffect(() => {
    if (nextDue === Infinity) return;
    let timer = 0;
    const run = () => {
      const now = Date.now();
      let changed = false;
      for (const def of defs.values()) {
        if (!def.tick) continue;
        const current = statesRef.current?.[def.slot];
        if (!def.isState(current)) continue;
        const next = def.tick(current, now);
        if (next && next !== current) {
          changed = true;
          commit(def.slot, next);
        }
      }
      // A commit re-renders and re-arms; a wake that changed nothing tries again.
      if (!changed) timer = window.setTimeout(run, 1000);
    };
    timer = window.setTimeout(run, Math.min(Math.max(0, nextDue - Date.now()), 2 ** 31 - 1));
    return () => window.clearTimeout(timer);
  }, [nextDue, defs, commit]);

  const dispatch = useCallback(
    (slot: string, action: unknown) => {
      if (soloRef.current || isHostRef.current) {
        const ctx = contextFor(
          soloRef.current ? LOCAL_SELF_ID : self ? peerAuthorId(self) : LOCAL_SELF_ID,
        );
        fold(slot, action, { ...ctx, role: 'host' });
        return;
      }
      const def = defs.get(slot);
      if (!def || !def.isAction(action)) return;
      send({ __tk: slot, a: action }, { to: 'host' });
    },
    [contextFor, fold, defs, send, self],
  );

  // A guest's previous mirror and each slot's JSON, so an unchanged slot keeps
  // its object (and its readers stay put) across the host's frames.
  const mirrorRef = useRef<{ tree: Record<string, unknown>; json: Map<string, string> } | null>(
    null,
  );
  const states = useMemo(() => {
    if (!solo && !isHost) {
      const mirrored = buildGuestMirrorTree(
        mirrorRef.current,
        sharedTree,
        defs,
        serverClockOffsetRef.current(),
      );
      mirrorRef.current = mirrored;
      return mirrored.tree;
    }
    mirrorRef.current = null;
    return statesRef.current ?? {};
    // `version` is the host/solo commit counter — the ref is the source of truth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solo, isHost, sharedTree, defs, version]);

  const roomFacts = useMemo<ToolkitRoomFacts>(
    () => ({
      solo,
      live: !solo,
      isHost,
      role: selfRole,
      selfId,
      selfName,
      peers,
      roomCode: solo ? null : room,
    }),
    [solo, isHost, selfRole, selfId, selfName, peers, room],
  );

  // Per-slot reads: the tree on screen is set during render (so readers in this
  // render see it) and readers are told after commit, each re-rendering only
  // when its own slot changed.
  const slotTree = useRef(states);
  slotTree.current = states;
  const dispatchRef = useRef(dispatch);
  dispatchRef.current = dispatch;
  const slotListeners = useRef(new Set<() => void>());
  const slots = useMemo<ToolkitSlots>(
    () => ({
      get: (slot) => slotTree.current[slot],
      subscribe: (listener) => {
        slotListeners.current.add(listener);
        return () => slotListeners.current.delete(listener);
      },
      dispatch: (slot, action) => dispatchRef.current(slot, action),
    }),
    [],
  );
  useLayoutEffect(() => {
    for (const listener of slotListeners.current) listener();
  }, [states]);

  const value = useMemo<ToolkitStoreValue>(
    () => ({ states, dispatch: slots.dispatch, room: roomFacts }),
    [states, slots, roomFacts],
  );

  return (
    <ToolkitSlotsContext.Provider value={slots}>
      <ToolkitRoomContext.Provider value={roomFacts}>
        <ToolkitStoreContext.Provider value={value}>{children}</ToolkitStoreContext.Provider>
      </ToolkitRoomContext.Provider>
    </ToolkitSlotsContext.Provider>
  );
}

/**
 * Mounts a store unless an ancestor already did, so the Tools view and the
 * pinned HUD beside it fold one tree instead of two that drift apart.
 */
export function ToolkitStoreScope({
  tools,
  children,
}: {
  tools: readonly AnyToolDef[];
  children: ReactNode;
}) {
  const existing = useContext(ToolkitStoreContext);
  if (existing) return <>{children}</>;
  return <ToolkitStoreProvider tools={tools}>{children}</ToolkitStoreProvider>;
}

/** One tool's state: re-renders when that tool's slot or the room changes, not for other tools. */
export function useToolkitTool<S, A>(def: ToolDef<S, A>): ToolHandle<S, A> {
  const slots = useContext(ToolkitSlotsContext);
  const room = useContext(ToolkitRoomContext);
  const source = slots ?? NO_TOOLKIT_SLOTS;
  const read = () => source.get(def.slot);
  const raw = useSyncExternalStore(source.subscribe, read, read);
  const state = useMemo(() => (def.isState(raw) ? raw : def.initial()), [def, raw]);
  const slotDispatch = source.dispatch;
  const dispatch = useCallback(
    (action: A) => slotDispatch(def.slot, action),
    [slotDispatch, def.slot],
  );
  if (!slots || !room) throw new Error('useToolkitTool must be used within a ToolkitStoreProvider');
  return { state, dispatch, room };
}

/**
 * Every tool's state plus raw slot dispatch, for bridges that route board
 * actions into tools and views that show every tool at once (the rail). It
 * re-renders on any tool's change: a single tool reads `useToolkitTool`.
 */
export function useToolkitStoreOptional(): ToolkitStoreValue | null {
  return useContext(ToolkitStoreContext);
}

export function useToolkitRoom(): ToolkitRoomFacts {
  const room = useContext(ToolkitRoomContext);
  if (!room) throw new Error('useToolkitRoom must be used within a ToolkitStoreProvider');
  return room;
}

/** The toolkit's room facts, or null outside a store (changes with the room, not with tools). */
export function useToolkitRoomOptional(): ToolkitRoomFacts | null {
  return useContext(ToolkitRoomContext);
}
