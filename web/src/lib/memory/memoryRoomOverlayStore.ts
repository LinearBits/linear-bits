/**
 * A change counter for the two server-supplied overlays on memory rooms:
 * admin publication overrides, and operator dot placements.
 *
 * Both arrive from public mirrors fetched fire-and-forget at boot, and both are
 * read live from plain module maps rather than through React state. That is the
 * right shape — a pure map with no I/O is testable and cheap — but it means
 * nothing tells a mounted component the answer just changed. A page that
 * rendered before the fetch landed keeps showing the pre-fetch answer for as
 * long as it stays mounted: rooms an operator has unpublished stay visible, and
 * dots an operator placed stay at their derived coordinates.
 *
 * This is the missing half. Setters bump the version; components subscribe
 * through {@link useMemoryRoomOverlayVersion} and use it as a memo dependency,
 * so the next paint reads the fresh map. One counter covers both overlays —
 * they land within a few hundred milliseconds of each other at boot, and an
 * extra re-render of a room card is far cheaper than the bookkeeping to tell
 * them apart.
 */
import { useSyncExternalStore } from 'react';

let version = 0;
const listeners = new Set<() => void>();

/** Current overlay generation. Changes whenever either mirror is installed. */
function memoryRoomOverlayVersion(): number {
  return version;
}

/** Called by the overlay setters after they replace their map. */
export function bumpMemoryRoomOverlays(): void {
  version += 1;
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch (error) {
      // A throwing subscriber must not stop the others from learning.
      if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
      else console.error('Memory room overlay listener failed', error);
    }
  }
}

function subscribeMemoryRoomOverlays(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Re-render when an overlay mirror lands. Use the returned value as a memo
 * dependency wherever `memoryRoomOverride` / `memoryRoomPlacements` is read.
 *
 * The server snapshot is the same counter: these maps are module state, not
 * request state, so there is nothing per-request to diverge from.
 */
export function useMemoryRoomOverlayVersion(): number {
  return useSyncExternalStore(
    subscribeMemoryRoomOverlays,
    memoryRoomOverlayVersion,
    memoryRoomOverlayVersion,
  );
}
