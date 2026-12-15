import type { Frame } from '@linear-anim/runtime/core/types';
import type { Player } from '@linear-anim/runtime/core/usePlayer';
import { isRecord } from '@/lib/utils/isRecord';

/** Placeholder frame when no algorithm replay is active (standalone freeform canvas). */
export const EMPTY_FRAME: Frame = Object.freeze({
  move: { type: 'init', note: '', caption: '' },
  state: {},
}) as Frame;

/**
 * Structural equality without JSON.stringify — cycles / deep nests treated as unequal.
 *
 * `seen` holds only the objects on the CURRENT comparison path (entered before
 * recursing, removed after), so it detects a real cycle. A set that kept every
 * object ever visited also failed shared references: a state like
 * `{ row: [cell, cell] }` compared its second `cell` against a set that already
 * held it and reported an unchanged key as changed.
 */
function valuesEqual(a: unknown, b: unknown, depth = 0, seen: Set<object> = new Set()): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== typeof b) return false;
  if (typeof a !== 'object') return false;
  if (depth > 6) return false;
  const objA = a as object;
  const objB = b as object;
  if (seen.has(objA) || seen.has(objB)) return false;
  seen.add(objA);
  seen.add(objB);
  try {
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (!valuesEqual(a[i], b[i], depth + 1, seen)) return false;
      }
      return true;
    }

    const aKeys = Object.keys(objA);
    const bObj = b as Record<string, unknown>;
    if (aKeys.length !== Object.keys(bObj).length) return false;
    for (const key of aKeys) {
      if (!Object.prototype.hasOwnProperty.call(bObj, key)) return false;
      if (!valuesEqual((a as Record<string, unknown>)[key], bObj[key], depth + 1, seen)) {
        return false;
      }
    }
    return true;
  } finally {
    seen.delete(objA);
    seen.delete(objB);
  }
}

/** Keys whose values differ between consecutive frame states. */
export function diffFrameStates(
  prev: Record<string, unknown> | null | undefined,
  cur: Record<string, unknown> | null | undefined,
): string[] {
  if (!prev || !cur) return [];
  const keys = new Set([...Object.keys(prev), ...Object.keys(cur)]);
  const changed: string[] = [];
  for (const k of keys) {
    if (!valuesEqual(prev[k], cur[k])) changed.push(k);
  }
  return changed;
}

/** True when move caption/note or any state key differs from the previous frame. */
export function frameChangedFromPrevious(
  prev: Frame | null | undefined,
  cur: Frame | null | undefined,
): boolean {
  if (!prev || !cur) return false;
  if (prev.move.caption !== cur.move.caption || prev.move.note !== cur.move.note) return true;
  const prevState = isRecord(prev.state) ? prev.state : undefined;
  const curState = isRecord(cur.state) ? cur.state : undefined;
  return diffFrameStates(prevState, curState).length > 0;
}

function clampFrameIndex(index: number, frames: readonly Frame[]): number {
  if (frames.length === 0) return 0;
  return Number.isFinite(index) ? Math.max(0, Math.min(Math.round(index), frames.length - 1)) : 0;
}

export function buildFrameContextValue(
  frames: readonly Frame[],
  player: Player,
  frame: Frame | undefined,
) {
  const index = clampFrameIndex(player.index, frames);
  const resolved = frame ?? frames[index] ?? frames[0] ?? EMPTY_FRAME;
  const prevFrame = index > 0 ? frames[index - 1] : undefined;
  const prevState = prevFrame && isRecord(prevFrame.state) ? prevFrame.state : undefined;
  const curState = isRecord(resolved.state) ? resolved.state : undefined;
  return {
    frames,
    player,
    frame: resolved,
    changedKeys: diffFrameStates(prevState, curState),
  };
}
