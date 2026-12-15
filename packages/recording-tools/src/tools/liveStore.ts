import { useSyncExternalStore } from 'react';
import type { Point, Rect, Stroke } from './recordingTypes';

/**
 * Pointer-rate state: the cursor and what follows it (laser, comet trail, DOM
 * snap box) and the gesture in progress (the stroke being drawn, the shape or
 * region being dragged). It lives outside React state, so a pointer move
 * re-renders only the small live layers that read it — never the overlay root,
 * its toolbar or the committed ink. Event handlers read it with `get()`.
 */
export type LiveGesture = {
  cursor: Point | null;
  laser: Point | null;
  comet: Point[];
  domHover: { rect: Rect; label: string } | null;
  draft: Stroke | null;
  draftPointsAttr: string;
  start: Point | null;
  end: Point | null;
};

export const EMPTY_LIVE: LiveGesture = {
  cursor: null,
  laser: null,
  comet: [],
  domHover: null,
  draft: null,
  draftPointsAttr: '',
  start: null,
  end: null,
};

export type LiveStore = {
  get: () => LiveGesture;
  set: (patch: Partial<LiveGesture>) => void;
  subscribe: (listener: () => void) => () => void;
};

/** Creates an external store isolating high-frequency pointer gesture updates. */
export function createLiveStore(): LiveStore {
  let state = EMPTY_LIVE;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (patch) => {
      const keys = Object.keys(patch) as Array<keyof LiveGesture>;
      if (keys.every((key) => patch[key] === state[key])) return;
      state = { ...state, ...patch };
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Subscribes a live overlay component to pointer-rate updates (optionally sliced by `selector`). */
export function useLiveGesture(store: LiveStore): LiveGesture;
export function useLiveGesture<T>(store: LiveStore, selector: (state: LiveGesture) => T): T;
export function useLiveGesture<T = LiveGesture>(
  store: LiveStore,
  selector?: (state: LiveGesture) => T,
): T {
  const getSnapshot = () => (selector ? selector(store.get()) : (store.get() as unknown as T));
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}
