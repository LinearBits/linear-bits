import { clamp } from '@/lib/utils/clamp';
import type { DockTabSpec } from './boardModeRegistry';

export const DOCK_DEFAULT_EXPANDED_H = 360;
export const DOCK_MIN_H = 200;
export const DOCK_MAX_H = 700;

export function clampDockHeight(val: number): number {
  return Math.round(clamp(val, DOCK_MIN_H, DOCK_MAX_H));
}

export function dockHeightKey(modeId: string): string {
  return `linear-pad:dock-height:${modeId}`;
}

export function dockCollapsedKey(modeId: string): string {
  return `linear-pad:dock-collapsed:${modeId}`;
}

export function dockTabKey(modeId: string): string {
  return `linear-pad:dock-tab:${modeId}`;
}

export function readStoredDockHeight(modeId: string): number {
  if (typeof window === 'undefined') return DOCK_DEFAULT_EXPANDED_H;
  try {
    const raw = window.localStorage.getItem(dockHeightKey(modeId));
    if (raw) {
      const val = parseInt(raw, 10);
      if (Number.isFinite(val)) return clampDockHeight(val);
    }
  } catch {
    // Ignore storage issues.
  }
  return DOCK_DEFAULT_EXPANDED_H;
}

export function readStoredDockTab(modeId: string, tabs: readonly DockTabSpec[]): string {
  const fallback = tabs[0]?.id ?? '';
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(dockTabKey(modeId));
    return raw && tabs.some((tab) => tab.id === raw) ? raw : fallback;
  } catch {
    return fallback;
  }
}

export function readStoredDockCollapsed(modeId: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(dockCollapsedKey(modeId));
    if (raw !== null) return raw === 'true';
    return true;
  } catch {
    return true;
  }
}

export function storeDockPref(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage issues.
  }
}
