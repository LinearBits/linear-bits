import { createMemoryStore } from '@/store/createSyncStore';

/**
 * Bridges problem-canvas layout tools to Learning Studio chrome.
 * When the Brief (problem) header is mounted it hosts Fit / Reset / Unlock
 * (`hostsChrome: true`). Otherwise the shell top bar falls back to those controls.
 * Catalog pager lives in the aside-widget deck footer on Understand.
 */

export interface StudioCanvasToolsApi {
  layoutUnlocked: boolean;
  onToggleLayout: () => void;
  onResetLayout: () => void;
  onFit: () => void;
  /** True when the problem Brief header is visible and owns Fit / Reset / Unlock. */
  hostsChrome: boolean;
}

const store = createMemoryStore<StudioCanvasToolsApi | null>(null);

export function setStudioCanvasToolsApi(next: StudioCanvasToolsApi | null): void {
  store.set(next);
}

export function useStudioCanvasToolsApi(): StudioCanvasToolsApi | null {
  return store.use();
}
