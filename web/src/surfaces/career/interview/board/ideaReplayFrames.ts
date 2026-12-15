/**
 * The frame each replay card on this screen is showing, so a card that reads
 * a replay (the animation-code card) lights the same step. Per viewer: in a
 * room every viewer's replay follows the shared step, so every viewer's code
 * card follows their own replay.
 */
import { useSyncExternalStore } from 'react';
import type { FocusMove } from '@/surfaces/learning/panels/problem/animationCodeFocus';

export interface LiveReplayFrame {
  animationId: string;
  move: FocusMove | undefined;
  index: number;
  total: number;
}

const frames = new Map<string, LiveReplayFrame>();
const listeners = new Set<() => void>();

export function publishReplayFrame(noteId: string, frame: LiveReplayFrame | null): void {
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

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The frame the replay card `noteId` is on (null when it is not playing here). */
export function useReplayFrame(noteId: string | null): LiveReplayFrame | null {
  return useSyncExternalStore(
    subscribe,
    () => (noteId ? (frames.get(noteId) ?? null) : null),
    () => null,
  );
}
