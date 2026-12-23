/**
 * The frame each replay card on this screen is showing, so a card that reads
 * a replay (the animation-code card) lights the same step. Per viewer: in a
 * room every viewer's replay follows the shared step, so every viewer's code
 * card follows their own replay.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { FocusMove } from '@/surfaces/learning/panels/problem/animationCodeFocus';

export interface LiveReplayFrame {
  animationId: string;
  move: FocusMove | undefined;
  index: number;
  total: number;
}

interface ReplayFramesStore {
  frames: Map<string, LiveReplayFrame>;
  listeners: Set<() => void>;
}

const REPLAY_FRAMES_TOKEN = createRuntimeToken<ReplayFramesStore>('career/idea-replay-frames');

function storeOf(runtime: AppRuntime): ReplayFramesStore {
  return runtime.get(REPLAY_FRAMES_TOKEN, (rt) => {
    const store: ReplayFramesStore = { frames: new Map(), listeners: new Set() };
    rt.onAccountReset(() => {
      store.frames.clear();
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

export function publishReplayFrame(
  noteId: string,
  frame: LiveReplayFrame | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const { frames, listeners } = storeOf(runtime);
  const current = frames.get(noteId);
  if (frame === null) {
    if (!current) return;
    frames.delete(noteId);
  } else {
    if (
      current &&
      current.animationId === frame.animationId &&
      current.move === frame.move &&
      current.index === frame.index &&
      current.total === frame.total
    )
      return;
    frames.set(noteId, frame);
  }
  for (const listener of listeners) listener();
}

/** The frame the replay card `noteId` is on (null when it is not playing here). */
export function useReplayFrame(noteId: string | null): LiveReplayFrame | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(
    () => (noteId ? (storeOf(runtime).frames.get(noteId) ?? null) : null),
    [noteId, runtime],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
