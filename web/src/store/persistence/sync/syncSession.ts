/**
 * Module-level sync session state, shared between the (module-singleton) sync
 * engines and the React `useLearningSync` hook that drives them. Kept outside React
 * so a store's synchronous `save` can cheaply ask "is sync active right now?" without
 * reaching into context.
 */

import { useSyncExternalStore } from 'react';
import { replayOversizedUnloadFlushes } from '@/platform/api/platformClient';

export interface SyncEngineHandle {
  /**
   * Guest → account: merge local into the account and converge-push.
   * `false` means the merge did not land — caller must not mark the migration
   * complete, or the next load takes the hydrateReplace path and overwrites the
   * guest's still-unmigrated local work with the account's empty state.
   */
  hydrate: () => Promise<boolean>;
  /**
   * Account load / switch: replace local with the server value.
   * `false` means the pull failed — caller must not mark hydrate complete.
   */
  hydrateReplace: () => Promise<boolean>;
  /** Sign-out: clear the store to empty. */
  reset: () => void;
  /**
   * Sync came back on for an already-hydrated account: schedule a push for
   * local revisions saved while it was off (they were never marked dirty).
   */
  resumeUnpushed?: () => void;
  /**
   * Drain any pending debounced push immediately (tab close / visibility change).
   * Pass `final` on unmount / pagehide only: it also abandons the retry backoff,
   * which a mere tab switch must not do.
   */
  flush: (final?: boolean) => void;
  /** Optional for legacy/test handles; production engines await this before logout. */
  flushAndWait?: () => Promise<boolean>;
  /** Check if the engine currently has dirty unpushed work or in-flight writes. */
  hasPendingWrites?: () => boolean;
  /** Lower runs first. Progress/SRS/activity are 0–2; everything else is deferred. */
  hydratePriority?: number;
  /** Bookmarks and tags sync for every signed-in account, not only Pro. */
  lane?: 'marks';
  /** Land coalesced local writes now (a Free sign-out sets the stored copy aside). */
  flushPersist?: () => void;
}

let active = false;
/** Bookmark and tag sync for a signed-in account that does not have Pro personalization. */
let marksActive = false;
const activeListeners = new Set<() => void>();
const engines = new Set<SyncEngineHandle>();
const priorities = new WeakMap<SyncEngineHandle, number>();

/** True only when a signed-in, non-anonymous user has a reachable backend and Pro personalization. */
export function isSyncActive(): boolean {
  return active;
}

/** Bookmark and tag writes sync under either the full learning session or marks-only. */
export function isAccountMarksSyncActive(): boolean {
  return active || marksActive;
}

export function subscribeSyncActive(listener: () => void): () => void {
  activeListeners.add(listener);
  return () => activeListeners.delete(listener);
}

export function useSyncActive(): boolean {
  return useSyncExternalStore(subscribeSyncActive, isSyncActive, isSyncActive);
}

export function useAccountMarksSyncActive(): boolean {
  return useSyncExternalStore(
    subscribeSyncActive,
    isAccountMarksSyncActive,
    isAccountMarksSyncActive,
  );
}

export function setSyncActive(next: boolean): void {
  if (next === active) return;
  active = next;
  for (const listener of activeListeners) listener();
  // Sends only what this account stashed; any other account's rows are dropped.
  if (next) void replayOversizedUnloadFlushes();
}

export function setMarksSyncActive(next: boolean): void {
  if (next === marksActive) return;
  marksActive = next;
  for (const listener of activeListeners) listener();
}

export function registerSync(engine: SyncEngineHandle, hydratePriority = 100): void {
  engine.hydratePriority = hydratePriority;
  engines.add(engine);
  priorities.set(engine, hydratePriority);
}

export function allSyncs(): SyncEngineHandle[] {
  return [...engines].sort((a, b) => (priorities.get(a) ?? 100) - (priorities.get(b) ?? 100));
}

export function marksSyncs(): SyncEngineHandle[] {
  return allSyncs().filter((engine) => engine.lane === 'marks');
}
