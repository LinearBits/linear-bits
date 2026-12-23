/**
 * The audience side of a live show: watch the room's show record and, while
 * following, fit the presenter's frame to this screen. A show on another
 * board page turns this screen to it (once per page the show moves to, so
 * someone who turns away is not pulled back), and the camera follows only
 * once both are on the same page. Taking the camera (a wheel turn or a drag
 * on the stage) stops following, as does the "Stop following" button;
 * "Follow" picks the show back up.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type * as Y from 'yjs';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { boardSharePolicyOf } from './boardSharePolicy';
import { fitRect, type Insets } from './ideaBoardCamera';
import {
  audienceMode,
  observeLive,
  presenterIds,
  readLive,
  type AudienceMode,
  type PresentLive,
} from './ideaBoardPresentLive';
import type { BoardCamera } from './useIdeaBoardCamera';

/** Followers keep the banner above and a little room below clear. */
const AUDIENCE_INSETS: Insets = { top: 64, right: 16, bottom: 24, left: 16 };

const DRAG_SLOP = 6;

/**
 * The show each board's screen stopped following ("Stop following"), kept per
 * room document so the collab layer's follow banners read the same choice.
 */
interface OptedOutStore {
  shows: WeakMap<Y.Doc, string>;
  listeners: Set<() => void>;
}

const OPTED_OUT_TOKEN = createRuntimeToken<OptedOutStore>('career/board-opted-out-shows');

function optedOutStoreOf(runtime: AppRuntime): OptedOutStore {
  return runtime.get(OPTED_OUT_TOKEN, (rt) => {
    const store: OptedOutStore = { shows: new WeakMap(), listeners: new Set() };
    rt.onAccountReset(() => {
      store.shows = new WeakMap();
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

function setOptedOutShow(runtime: AppRuntime, doc: Y.Doc | null, show: string | null): void {
  const store = optedOutStoreOf(runtime);
  if (!doc || (store.shows.get(doc) ?? null) === show) return;
  if (show) store.shows.set(doc, show);
  else store.shows.delete(doc);
  for (const listener of store.listeners) listener();
}

/** The show id this screen stopped following on `doc`'s board, if any. */
export function useOptedOutShow(doc: Y.Doc | null): string | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = optedOutStoreOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(
    () => (doc ? (optedOutStoreOf(runtime).shows.get(doc) ?? null) : null),
    [doc, runtime],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export interface BoardAudience {
  mode: AudienceMode;
  live: PresentLive | null;
  /** This screen shows the page the show is on (the frame and spotlight apply). */
  samePage: boolean;
  follow: () => void;
  stop: () => void;
}

export function useBoardAudience({
  doc,
  selfId,
  rosterIds,
  presenting,
  active,
  stageRef,
  camera,
  minZoom,
  page,
  onPage,
}: {
  doc: Y.Doc | null;
  selfId: string;
  rosterIds: readonly string[];
  presenting: boolean;
  active: boolean;
  stageRef: React.RefObject<HTMLDivElement | null>;
  /** The board camera: flights share its one motion (a zoom cancels a flight). */
  camera: Pick<BoardCamera, 'fly' | 'cancelFlight'>;
  minZoom: number;
  /** The board page this screen shows. */
  page?: string;
  /** Turn this screen to the show's page. */
  onPage?: (page: string) => void;
}): BoardAudience {
  const [live, setLive] = useState<PresentLive | null>(null);
  useEffect(() => {
    if (!doc) {
      setLive(null);
      return;
    }
    const refresh = () => setLive(readLive(doc));
    refresh();
    return observeLive(doc, refresh);
  }, [doc]);

  const runtime = useAppRuntime();
  const optedOut = useOptedOutShow(doc);
  const setOptedOut = useCallback(
    (next: string | null) => setOptedOutShow(runtime, doc, next),
    [doc, runtime],
  );
  const collab = useCanvasCollabOptional();
  const guestsMayPresent = boardSharePolicyOf(collab?.session).guestAccess === 'edit';
  const hostKey = guestsMayPresent ? null : presenterIds(collab?.players ?? [], false).join('\n');
  const rosterKey = (
    hostKey === null ? rosterIds : rosterIds.filter((id) => hostKey.split('\n').includes(id))
  ).join('\n');
  const roster = useMemo(() => new Set(rosterKey ? rosterKey.split('\n') : []), [rosterKey]);
  const mode = active ? audienceMode({ live, selfId, roster, presenting, optedOut }) : 'none';
  const following = mode === 'follow';
  const show = live?.show ?? null;
  const livePage = live?.page;
  const samePage = !livePage || page === undefined || livePage === page;
  const framing = following && samePage;

  // Turn to the show's page once each time the show lands on a page; a page
  // this screen already shows (or was already turned to) counts as handled.
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;
  const turnedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!following || !livePage || page === undefined) {
      if (!following) turnedRef.current = null;
      return;
    }
    const key = `${show}\n${livePage}`;
    if (turnedRef.current === key) return;
    turnedRef.current = key;
    if (livePage !== page) onPageRef.current?.(livePage);
  }, [following, show, livePage, page]);

  const { fly, cancelFlight: cancel } = camera;
  const frame = live?.frame;
  const frameKey = frame ? `${frame.x},${frame.y},${frame.width},${frame.height}` : '';
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const zoomedRef = useRef(live?.zoomed);
  zoomedRef.current = live?.zoomed;
  const frameNow = useCallback(
    (animate: boolean) => {
      const target = frameRef.current;
      const rect = stageRef.current?.getBoundingClientRect();
      if (!target || !rect || rect.width < 100 || rect.height < 100) return;
      fly(
        fitRect(target, rect, {
          insets: AUDIENCE_INSETS,
          minZoom,
          maxZoom: zoomedRef.current ? 2.4 : 1.6,
        }),
        animate,
      );
    },
    [fly, minZoom, stageRef],
  );
  // Only a follow that ends stops the glide: the camera is shared, so a new
  // frame while not following (the presenter's own record, a show sat out)
  // must not cut short this screen's own flight.
  const flewRef = useRef(false);
  useEffect(() => {
    if (framing && frameKey) {
      flewRef.current = true;
      frameNow(true);
    } else if (flewRef.current) {
      flewRef.current = false;
      cancel();
    }
  }, [framing, frameKey, frameNow, cancel]);

  // A resize (or this screen going full screen) re-fits the frame.
  useEffect(() => {
    const stage = stageRef.current;
    if (!framing || !stage || typeof ResizeObserver === 'undefined') return;
    let first = true;
    const observer = new ResizeObserver(() => {
      if (first) first = false;
      else frameNow(false);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [framing, frameNow, stageRef]);

  const stop = useCallback(() => {
    cancel();
    setOptedOut(show);
  }, [cancel, show, setOptedOut]);
  const follow = useCallback(() => setOptedOut(null), [setOptedOut]);

  // Taking the camera stops following.
  useEffect(() => {
    const stage = stageRef.current;
    if (!following || !stage) return;
    let down: { x: number; y: number } | null = null;
    const onDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY };
    };
    const onMove = (event: PointerEvent) => {
      if (!down || !event.buttons) return;
      if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > DRAG_SLOP) {
        down = null;
        stop();
      }
    };
    const onUp = () => {
      down = null;
    };
    const onWheel = () => stop();
    stage.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    stage.addEventListener('wheel', onWheel, { capture: true, passive: true });
    return () => {
      stage.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      stage.removeEventListener('wheel', onWheel, true);
    };
  }, [following, stageRef, stop]);

  return { mode, live: mode === 'none' ? null : live, samePage, follow, stop };
}
