import { useCallback } from 'react';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from '@/store/user-prefs/personalizationScope';
import { DEFAULT_ASIDE_WIDGET_ORDER } from './resolveAsideWidgets';
import { SAMPLE_CODE_WIDGET_ID } from './widgetIds';
import type { AsideWidgetPrefs } from './types';

export type { AsideWidgetPrefs };

const KEY = STORAGE_KEYS.ASIDE_WIDGETS;

const DEFAULTS: AsideWidgetPrefs = {
  order: [...DEFAULT_ASIDE_WIDGET_ORDER],
  hidden: [],
};

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function normalizeWidgetIds(values: readonly string[]): string[] {
  const ids: string[] = [];
  for (const id of values) {
    if (!id.trim() || ids.includes(id)) continue;
    ids.push(id);
  }
  return ids;
}

/** Place sample-code under the memory scene when older prefs omit it. */
function ensureSampleCodeOrder(order: readonly string[]): string[] {
  if (order.includes(SAMPLE_CODE_WIDGET_ID)) return [...order];
  const next = [...order];
  const afterMemory = next.indexOf('memory-scene');
  if (afterMemory >= 0) {
    next.splice(afterMemory + 1, 0, SAMPLE_CODE_WIDGET_ID);
    return next;
  }
  next.push(SAMPLE_CODE_WIDGET_ID);
  return next;
}

export function clampAsideWidgetPrefs(data: Partial<AsideWidgetPrefs>): AsideWidgetPrefs {
  const normalizedOrder = isStringArray(data.order) ? normalizeWidgetIds(data.order) : null;
  const order =
    normalizedOrder && normalizedOrder.length > 0
      ? ensureSampleCodeOrder(normalizedOrder)
      : [...DEFAULTS.order];
  const hidden = isStringArray(data.hidden) ? normalizeWidgetIds(data.hidden) : DEFAULTS.hidden;
  return {
    order,
    hidden,
  };
}

function load(): AsideWidgetPrefs {
  const data = readStorageJson(
    KEY,
    null as Partial<AsideWidgetPrefs> | null,
    (value): value is Partial<AsideWidgetPrefs> => value !== null && typeof value === 'object',
  );
  return data ? clampAsideWidgetPrefs(data) : { ...DEFAULTS, order: [...DEFAULTS.order] };
}

const store = createSyncStore<AsideWidgetPrefs>(KEY, load);
const temporary = createMemoryStore<AsideWidgetPrefs>(DEFAULTS);

export function useAsideWidgetPrefs(): [
  AsideWidgetPrefs,
  (patch: Partial<AsideWidgetPrefs>) => void,
] {
  const [current, target] = usePersonalizedStore(store, temporary);
  const set = useCallback(
    (patch: Partial<AsideWidgetPrefs>) => {
      target.set(clampAsideWidgetPrefs({ ...target.get(), ...patch }));
    },
    [target],
  );
  return [current, set];
}

/** Test helper — reset prefs without touching other stores. */
export function __resetAsideWidgetPrefsForTests(): void {
  store.set({ order: [...DEFAULT_ASIDE_WIDGET_ORDER], hidden: [] });
}

/** Test helper — seed prefs before render. */
export function __setAsideWidgetPrefsForTests(prefs: Partial<AsideWidgetPrefs>): void {
  store.set(clampAsideWidgetPrefs({ ...store.get(), ...prefs }));
}
