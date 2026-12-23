/**
 * Live presence on the Ideas board: teammates' cursors in board coordinates,
 * and Figma-style follow. Presence is the room's one channel (the retired
 * interview canvas used it too), so on this board a cursor is a world point and
 * a "viewport" is the world point at the middle of someone's screen plus their
 * zoom — screens differ in size, so followers centre on the same spot instead
 * of copying a pan offset.
 *
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  useCanvasCollab,
  useCanvasPresence,
} from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { boardSharePolicyOf } from './boardSharePolicy';

type Viewport = { x: number; y: number; zoom: number };

/** Wheel inside these scrolls them, not the board. */
const FOLLOW_KEEP_TARGETS = '.idea-tool, .idea-interview, .idea-collab, [role="dialog"]';
/** Board keys that move the camera: zoom, fit, the next or previous card, a pinned card. */
const CAMERA_KEYS = /^[-+=_0f.<1-9]$/i;
/** ⌘/Ctrl with these zooms or fits the board. */
const CAMERA_MOD_KEYS = /^[-+=_0]$/;

// ---- Spotlight: this screen asks the room to follow it ---------------------

interface SpotlightStore {
  on: boolean;
  listeners: Set<() => void>;
}

const SPOTLIGHT_STORE_TOKEN = createRuntimeToken<SpotlightStore>('career/idea-board-spotlight');

function spotlightStoreOf(runtime: AppRuntime): SpotlightStore {
  return runtime.get(SPOTLIGHT_STORE_TOKEN, (rt) => {
    const store: SpotlightStore = { on: false, listeners: new Set() };
    rt.onAccountReset(() => {
      store.on = false;
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

/** Turn this screen's spotlight on or off (the follow bridge tells the room). */
export function setBoardSpotlight(on: boolean, runtime: AppRuntime = currentAppRuntime()): void {
  const store = spotlightStoreOf(runtime);
  if (store.on === on) return;
  store.on = on;
  for (const listener of store.listeners) listener();
}

export function useBoardSpotlight(): boolean {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = spotlightStoreOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(() => spotlightStoreOf(runtime).on, [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/**
 * Shares this board's viewport and follows the followed peer's. A guest whose
 * host turned on "follow me" is pinned to the host until it is turned off
 * (when it goes off, a manual follow of someone else is left alone). Any
 * other follow — a click on an avatar or someone's spotlight — ends as soon
 * as this screen pans or zooms on its own, the way design tools do.
 */
export function IdeaBoardFollowBridge({
  active,
  viewport,
  stageRef,
  setViewport,
  presenting = false,
  page,
  onFollowPage,
  onFollowingChange,
}: {
  active: boolean;
  viewport: Viewport;
  /** The board page on screen, shared with the view so peers know where everyone is. */
  page?: string | undefined;
  /** Following someone on another page brings this screen to that page. */
  onFollowPage?: ((page: string) => void) | undefined;
  /** Whether this screen follows someone (the board then leaves the camera to the follow). */
  onFollowingChange?: ((following: boolean) => void) | undefined;
  stageRef: { current: HTMLElement | null };
  setViewport: (next: Viewport) => void;
  /** Presenting drives this screen's camera: still shared, never followed. */
  presenting?: boolean;
}): null {
  const { isCollaborating, isHost, players, session, broadcastViewport, broadcastSummon } =
    useCanvasCollab();
  const { followId, setFollowId, peers } = useCanvasPresence();
  const hostFollow = session?.interviewRuntime?.hostFollow === true;
  const hostId = players?.find((player) => player.role === 'host')?.id ?? null;
  const autoPinned = useRef(false);
  const runtime = useAppRuntime();
  const spotlight = useBoardSpotlight();

  useEffect(() => {
    if (isHost) return;
    if (hostFollow && hostId) {
      autoPinned.current = true;
      // Held on the host: anything that let go (a summons, a click on someone
      // else) is undone, except this screen's own spotlight while it lasts.
      if (!spotlight && followId !== hostId) setFollowId(hostId);
    } else if (autoPinned.current) {
      autoPinned.current = false;
      setFollowId((current) => (hostId == null || current === hostId ? null : current));
    }
  }, [hostFollow, hostId, isHost, setFollowId, followId, spotlight]);

  // Share where this screen is looking. The presence pace always sends the
  // last step of a pan; a newcomer gets the view straight away (the roster is
  // in the deps). The visible world size rides along for everyone's minimap.
  const { x, y, zoom } = viewport;
  const rosterSize = players?.length ?? 0;
  // With presence off only a view someone asked the room to follow is sent:
  // the host's follow-me, or this screen's spotlight.
  const sendViewport = boardSharePolicyOf(session).presence || (isHost && hostFollow) || spotlight;
  useEffect(() => {
    if (!isCollaborating || !active || !broadcastViewport || !sendViewport) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 1) return;
    broadcastViewport({
      x: Math.round((rect.width / 2 - x) / zoom),
      y: Math.round((rect.height / 2 - y) / zoom),
      zoom,
      w: Math.round(rect.width / zoom),
      h: Math.round(rect.height / zoom),
      ...(page ? { page } : {}),
    });
  }, [
    isCollaborating,
    active,
    sendViewport,
    x,
    y,
    zoom,
    page,
    rosterSize,
    stageRef,
    broadcastViewport,
  ]);

  // Spotlight: tell the room (again for late joiners), and let it go on leave.
  useEffect(() => {
    if (!isCollaborating || !broadcastSummon) return;
    if (spotlight) broadcastSummon(true);
    return () => {
      if (spotlight) broadcastSummon(false);
    };
  }, [isCollaborating, spotlight, rosterSize, broadcastSummon]);
  useEffect(() => {
    if (!isCollaborating && spotlight) setBoardSpotlight(false, runtime);
  }, [isCollaborating, spotlight, runtime]);
  // The spotlight is this board's: the next board this tab opens starts without it.
  useEffect(() => () => setBoardSpotlight(false, runtime), [runtime]);
  // Spotlighting and following someone else at once would fight over the camera.
  useEffect(() => {
    if (spotlight) setFollowId(null);
  }, [spotlight, setFollowId]);

  const followed = followId ? peers?.find((peer) => peer.id === followId)?.viewport : undefined;
  const fx = followed?.x;
  const fy = followed?.y;
  const fzoom = followed?.zoom;
  const fpage = followed?.page ?? (followed ? 'main' : undefined);
  const setViewportRef = useRef(setViewport);
  setViewportRef.current = setViewport;
  const followingChangeRef = useRef(onFollowingChange);
  followingChangeRef.current = onFollowingChange;
  useEffect(() => {
    followingChangeRef.current?.(!!followId);
  }, [followId]);
  const onFollowPageRef = useRef(onFollowPage);
  onFollowPageRef.current = onFollowPage;
  // Go where the followed person goes: once per page they move to, so picking
  // a page yourself is not undone until they move again.
  const pageRef = useRef(page);
  pageRef.current = page;
  useEffect(() => {
    if (!active || presenting || !followId || !fpage || fpage === pageRef.current) return;
    onFollowPageRef.current?.(fpage);
  }, [active, presenting, followId, fpage]);
  useEffect(() => {
    if (!active || presenting || !followId || fx == null || fy == null || fzoom == null) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 1) return;
    setViewportRef.current({
      zoom: fzoom,
      x: rect.width / 2 - fx * fzoom,
      y: rect.height / 2 - fy * fzoom,
    });
    // Again on a page change: the followed view applies to the new page too.
  }, [active, presenting, followId, fx, fy, fzoom, stageRef, page]);

  // Panning or zooming here ends a follow (not the host's "follow me" pin).
  useEffect(() => {
    const stage = stageRef.current;
    if (!active || !followId || !stage) return;
    const release = () => {
      if (!autoPinned.current) setFollowId(null);
    };
    // A press on the empty board is a pan; on a card or a control it is a click.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target === stage || target?.classList.contains('idea-board__grid')) release();
    };
    // Scrolling inside a tool or a panel is not a camera move.
    const onWheel = (event: WheelEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest(FOLLOW_KEEP_TARGETS)) release();
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const keys = event.metaKey || event.ctrlKey ? CAMERA_MOD_KEYS : CAMERA_KEYS;
      if (event.key === 'Escape' || (!event.altKey && keys.test(event.key))) release();
    };
    stage.addEventListener('wheel', onWheel, { passive: true });
    stage.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      stage.removeEventListener('wheel', onWheel);
      stage.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [active, followId, stageRef, setFollowId]);

  return null;
}
