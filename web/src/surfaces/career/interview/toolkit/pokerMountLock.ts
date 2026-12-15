/**
 * Planning Poker keeps its state in the component that runs it (a host folds
 * votes there, a solo table persists on write), so two mounted tables drift
 * apart. Every place that can show the table claims it here with a priority
 * and only the owner mounts it: the Tools view while it shows poker, then a
 * board card, then the Tools view kept in the background (so a host still
 * folds votes while looking at the board). The rest show where the table is.
 */
import { useEffect, useSyncExternalStore } from 'react';

export const POKER_TOOLS_VIEW_ID = 'tools-view';
/** The board tool rail's side panel, which outranks a board card while open. */
export const POKER_RAIL_ID = 'rail';

interface Claim {
  id: string;
  priority: number;
}

let claims: Claim[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function owner(): string | null {
  let best: Claim | null = null;
  for (const claim of claims) if (!best || claim.priority > best.priority) best = claim;
  return best?.id ?? null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function claim(id: string, priority: number): () => void {
  claims = [...claims.filter((entry) => entry.id !== id), { id, priority }];
  emit();
  return () => {
    claims = claims.filter((entry) => entry.id !== id);
    emit();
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
  useEffect(() => (claiming ? claim(id, priority) : undefined), [id, claiming, priority]);
  const current = useSyncExternalStore(subscribe, owner, owner);
  if (!claiming) return null;
  if (current === null) return 'pending';
  if (current === id) return 'self';
  if (current === POKER_TOOLS_VIEW_ID) return 'tools-view';
  return current === POKER_RAIL_ID ? 'rail' : 'card';
}

/** Test seam: forget every claim. */
export function resetPokerMounts(): void {
  claims = [];
  emit();
}
