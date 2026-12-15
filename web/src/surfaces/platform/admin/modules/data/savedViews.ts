import { useCallback, useEffect, useState } from 'react';
import { isSupportedFilter, type ColumnFilter } from './ResourceFilters';

/**
 * A named snapshot of one table's list state. Views live in this browser only
 * (per resource) and are applied on demand: a deep link or the state on screen
 * is never replaced by a view the operator did not pick.
 */
export type SavedView = {
  id: string;
  name: string;
  q: string;
  filters: ColumnFilter[];
  sort: string;
  order: 'asc' | 'desc';
  hiddenCols: string[];
  pageSize: number;
  savedAt: string;
};

export type SavedViewState = Omit<SavedView, 'id' | 'name' | 'savedAt'>;

const MAX_SAVED_VIEWS = 30;
export const MAX_VIEW_NAME = 60;

export const savedViewsKey = (resource: string) => `admin:views:${resource}`;

function isFilter(value: unknown): value is ColumnFilter {
  if (!value || typeof value !== 'object') return false;
  const f = value as Record<string, unknown>;
  return (
    typeof f.col === 'string' &&
    typeof f.op === 'string' &&
    typeof f.value === 'string' &&
    isSupportedFilter({ col: f.col, op: f.op, value: f.value })
  );
}

function parseView(value: unknown): SavedView | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || typeof v.name !== 'string' || !v.name.trim()) return null;
  return {
    id: v.id,
    name: v.name.slice(0, MAX_VIEW_NAME),
    q: typeof v.q === 'string' ? v.q : '',
    filters: Array.isArray(v.filters) ? v.filters.filter(isFilter) : [],
    sort: typeof v.sort === 'string' ? v.sort : '',
    order: v.order === 'asc' ? 'asc' : 'desc',
    hiddenCols: Array.isArray(v.hiddenCols)
      ? v.hiddenCols.filter((c): c is string => typeof c === 'string')
      : [],
    pageSize: typeof v.pageSize === 'number' && v.pageSize > 0 ? v.pageSize : 0,
    savedAt: typeof v.savedAt === 'string' ? v.savedAt : '',
  };
}

export function loadSavedViews(resource: string): SavedView[] {
  try {
    const raw = localStorage.getItem(savedViewsKey(resource));
    const arr: unknown = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(arr)) return [];
    return arr.map(parseView).filter((v): v is SavedView => v !== null);
  } catch {
    return [];
  }
}

function persist(resource: string, views: SavedView[]) {
  try {
    if (views.length === 0) localStorage.removeItem(savedViewsKey(resource));
    else localStorage.setItem(savedViewsKey(resource), JSON.stringify(views));
  } catch {
    /* quota / disabled storage: the views still work for this session */
  }
}

function newViewId(): string {
  return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** One table's saved views, read from and written to localStorage. */
export function useSavedViews(resource: string | undefined) {
  const [views, setViews] = useState<SavedView[]>([]);

  useEffect(() => {
    setViews(resource ? loadSavedViews(resource) : []);
  }, [resource]);

  const update = useCallback(
    (fn: (current: SavedView[]) => SavedView[]) => {
      if (!resource) return;
      setViews((current) => {
        const next = fn(current);
        persist(resource, next);
        return next;
      });
    },
    [resource],
  );

  /** Saves the state under `name`; a view with the same name (any case) is overwritten. */
  const saveView = useCallback(
    (name: string, state: SavedViewState) => {
      const clean = name.trim().slice(0, MAX_VIEW_NAME);
      if (!clean) return;
      update((current) => {
        const existing = current.find((v) => v.name.toLowerCase() === clean.toLowerCase());
        const view: SavedView = {
          ...state,
          filters: state.filters.map((f) => ({ ...f })),
          hiddenCols: [...state.hiddenCols],
          id: existing?.id ?? newViewId(),
          name: clean,
          savedAt: new Date().toISOString(),
        };
        const rest = current.filter((v) => v.id !== view.id);
        return [view, ...rest].slice(0, MAX_SAVED_VIEWS);
      });
    },
    [update],
  );

  const renameView = useCallback(
    (id: string, name: string) => {
      const clean = name.trim().slice(0, MAX_VIEW_NAME);
      if (!clean) return;
      update((current) => current.map((v) => (v.id === id ? { ...v, name: clean } : v)));
    },
    [update],
  );

  const deleteView = useCallback(
    (id: string) => update((current) => current.filter((v) => v.id !== id)),
    [update],
  );

  return { views, saveView, renameView, deleteView };
}
