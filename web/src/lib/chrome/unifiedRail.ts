/**
 * Whether the unified ERP rail is on screen beside the current page.
 *
 * The host (App.tsx) owns that decision; sealed apps such as Jobs read it here
 * to drop navigation the rail already carries, without importing the host.
 */
import { useSyncExternalStore } from 'react';

/** The unified rail's widths, shared by the host's placeholder and the rail's own skeleton. */
export const UNIFIED_RAIL_EXPANDED_W = 'var(--studio-rail-w, 13.5rem)';
export const UNIFIED_RAIL_COLLAPSED_W = 'var(--studio-icon-rail-w, 3rem)';

let visible = false;
let railCollapsed = false;
let headerNavHidden = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

export function setUnifiedRailVisible(next: boolean): void {
  if (visible === next) return;
  visible = next;
  emit();
}

/** The rail reports its own collapse: an icon strip does not carry a module's page links. */
export function setUnifiedRailCollapsed(next: boolean): void {
  if (railCollapsed === next) return;
  railCollapsed = next;
  emit();
}

/** True while the rail is laid out expanded beside the page, with its page links. */
export function isUnifiedRailVisible(): boolean {
  return visible && !railCollapsed;
}

/**
 * Whether the desktop header hides its primary pills because a rail replaces
 * them (the unified rail, Jobs, the ERP home). The account menu then lists the
 * pills' destinations itself, so none of them becomes unreachable.
 */
export function setHeaderNavHidden(next: boolean): void {
  if (headerNavHidden === next) return;
  headerNavHidden = next;
  emit();
}

export function isHeaderNavHidden(): boolean {
  return headerNavHidden;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUnifiedRailVisible(): boolean {
  return useSyncExternalStore(subscribe, isUnifiedRailVisible, isUnifiedRailVisible);
}

export function useHeaderNavHidden(): boolean {
  return useSyncExternalStore(subscribe, isHeaderNavHidden, isHeaderNavHidden);
}
