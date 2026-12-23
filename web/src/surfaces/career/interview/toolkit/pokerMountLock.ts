/**
 * Planning Poker keeps its state in the component that runs it (a host folds
 * votes there, a solo table persists on write), so two mounted tables drift
 * apart. Every place that can show the table claims it here with a priority
 * and only the owner mounts it: the Tools view while it shows poker, then a
 * board card, then the Tools view kept in the background (so a host still
 * folds votes while looking at the board). The rest show where the table is.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

export const POKER_TOOLS_VIEW_ID = 'tools-view';
/** The board tool rail's side panel, which outranks a board card while open. */
export const POKER_RAIL_ID = 'rail';

interface Claim {
  id: string;
  priority: number;
}

interface PokerMountStore {
  claims: Claim[];
  listeners: Set<() => void>;
}

const POKER_MOUNT_TOKEN = createRuntimeToken<PokerMountStore>('career/poker-mount-lock');

function storeOf(runtime: AppRuntime): PokerMountStore {
  return runtime.get(POKER_MOUNT_TOKEN, (rt) => {
    const store: PokerMountStore = { claims: [], listeners: new Set() };
    onAccountDeparture(rt, () => {
      store.claims = [];
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

function emit(store: PokerMountStore) {
  for (const listener of store.listeners) listener();
}

function ownerOf(store: PokerMountStore): string | null {
  let best: Claim | null = null;
  for (const claim of store.claims) if (!best || claim.priority > best.priority) best = claim;
  return best?.id ?? null;
}

function claim(runtime: AppRuntime, id: string, priority: number): () => void {
  const store = storeOf(runtime);
  store.claims = [...store.claims.filter((entry) => entry.id !== id), { id, priority }];
  emit(store);
  return () => {
    store.claims = store.claims.filter((entry) => entry.id !== id);
    emit(store);
  };
}

export type PokerMount = 'self' | 'tools-view' | 'rail' | 'card' | 'pending';

/**
 * Who shows the table now, from `id`'s side: 'self', 'tools-view', 'rail'
 * (the board rail's panel) or 'card' (another board card), or 'pending' for
 * the first commit before any claim lands (so two claimers never both mount a
 * table for a frame). Null while `id` is not claiming. Only 'self' mounts it.
 */
export function usePokerMount(id: string, claiming: boolean, priority = 1): PokerMount | null {
  const runtime = useAppRuntime();
  useEffect(
    () => (claiming ? claim(runtime, id, priority) : undefined),
    [runtime, id, claiming, priority],
  );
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
  const read = useCallback(() => ownerOf(storeOf(runtime)), [runtime]);
  const current = useSyncExternalStore(subscribe, read, read);
  if (!claiming) return null;
  if (current === null) return 'pending';
  if (current === id) return 'self';
  if (current === POKER_TOOLS_VIEW_ID) return 'tools-view';
  return current === POKER_RAIL_ID ? 'rail' : 'card';
}

/** Test seam: forget every claim. */
export function resetPokerMounts(runtime: AppRuntime = currentAppRuntime()): void {
  const store = storeOf(runtime);
  store.claims = [];
  emit(store);
}
