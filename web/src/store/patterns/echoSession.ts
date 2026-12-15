/**
 * Echo selection store — which code block the learner is currently exploring,
 * keyed by TypeAlong session id.
 *
 * Sibling region nodes (the code Surface and the CodeMenus popover) live as flat
 * canvas siblings and cannot share a React context, so — exactly like
 * {@link ../typealong/typeAlongSession} — selection lives in a module store keyed
 * by session id. Clicking a section band (title, radar badge, or code block) on
 * the Surface sets the selection; the Echoes overlay reads it. A monotonic
 * `tick` lets re-clicking the same band re-notify listeners.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createKeyedStore } from '@/store/createKeyedStore';

export interface EchoSelection {
  /** The `sectionize` section index the learner clicked, or null (use active). */
  section: number | null;
  /** Bumped on every select so identical repeat-clicks still notify. */
  tick: number;
}

const EMPTY: EchoSelection = { section: null, tick: 0 };

const store = createKeyedStore<EchoSelection>();

export function getEchoSelection(sessionId: string): EchoSelection {
  return store.get(sessionId) ?? EMPTY;
}

/** Select a section to explore (null clears the specific pick). */
export function selectEchoSection(sessionId: string, section: number | null): void {
  const prev = getEchoSelection(sessionId);
  store.set(sessionId, { section, tick: prev.tick + 1 });
}

export function clearEchoSelection(sessionId: string): void {
  if (!store.get(sessionId)) return;
  selectEchoSection(sessionId, null);
}

/** Release the selection when its owning TypeAlong session ends. */
export function disposeEchoSelection(sessionId: string): void {
  store.remove(sessionId);
}

export function useEchoSelection(sessionId: string): EchoSelection {
  const sub = useCallback((cb: () => void) => store.subscribe(sessionId, cb), [sessionId]);
  return useSyncExternalStore(
    sub,
    () => getEchoSelection(sessionId),
    () => EMPTY,
  );
}
