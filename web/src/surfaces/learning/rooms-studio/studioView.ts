import { useCallback, useEffect, useRef, useState } from 'react';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export type StudioDensity = 'compact' | 'comfortable' | 'spacious';
export type GuideLayout = 'cards' | 'column';

/** Presentation choices only: none of them changes which rooms or answers are shown. */
export interface StudioView {
  readonly density: StudioDensity;
  readonly guideLayout: GuideLayout;
  readonly showIndex: boolean;
  readonly showStageMap: boolean;
  readonly showSceneHelp: boolean;
}

export const DEFAULT_STUDIO_VIEW: StudioView = {
  density: 'comfortable',
  guideLayout: 'cards',
  showIndex: true,
  showStageMap: true,
  showSceneHelp: true,
};

const DENSITIES: readonly StudioDensity[] = ['compact', 'comfortable', 'spacious'];
const LAYOUTS: readonly GuideLayout[] = ['cards', 'column'];

function pick<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Keeps every valid stored field and falls back per field, so one stale value never resets the rest. */
export function parseStudioView(value: unknown): StudioView {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return DEFAULT_STUDIO_VIEW;
  const stored = value as Partial<Record<keyof StudioView, unknown>>;
  return {
    density: pick(stored.density, DENSITIES, DEFAULT_STUDIO_VIEW.density),
    guideLayout: pick(stored.guideLayout, LAYOUTS, DEFAULT_STUDIO_VIEW.guideLayout),
    showIndex: flag(stored.showIndex, DEFAULT_STUDIO_VIEW.showIndex),
    showStageMap: flag(stored.showStageMap, DEFAULT_STUDIO_VIEW.showStageMap),
    showSceneHelp: flag(stored.showSceneHelp, DEFAULT_STUDIO_VIEW.showSceneHelp),
  };
}

/** The view this browser remembers, or the defaults. */
export function readStudioView(): StudioView {
  return parseStudioView(readStorageJson<unknown>(STORAGE_KEYS.ROOMS_STUDIO_VIEW, null));
}

/** The studio's remembered view, kept in this browser beside the learner's room state. */
export function useStudioView() {
  const [view, setView] = useState(readStudioView);
  const persisted = useRef(view);
  useEffect(() => {
    if (persisted.current === view) return;
    persisted.current = view;
    writeStorageJson(STORAGE_KEYS.ROOMS_STUDIO_VIEW, view);
  }, [view]);
  const update = useCallback((patch: Partial<StudioView>) => {
    setView((current) => ({ ...current, ...patch }));
  }, []);
  const reset = useCallback(() => setView(DEFAULT_STUDIO_VIEW), []);
  return { view, update, reset } as const;
}
