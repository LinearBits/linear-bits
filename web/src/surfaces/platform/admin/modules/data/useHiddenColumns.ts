import { useCallback, useEffect, useState } from 'react';
import type { ResourceMeta } from './resourceApi';

// Per-resource hidden-column preference, persisted so an operator's chosen
// column set survives reloads and navigation.
const colKey = (res: string) => `admin:cols:${res}`;

type ColumnPreferenceMeta = Pick<ResourceMeta, 'name' | 'fields' | 'pk'>;

function allowedColumns(meta: ColumnPreferenceMeta): Set<string> {
  return new Set(
    meta.fields
      .filter((field) => !field.heavy && field.name !== meta.pk)
      .map((field) => field.name),
  );
}

function loadHiddenCols(meta: ColumnPreferenceMeta): Set<string> {
  try {
    const raw = localStorage.getItem(colKey(meta.name));
    const arr: unknown = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(arr)) return new Set();
    const allowed = allowedColumns(meta);
    const next = new Set(
      arr.filter((value): value is string => typeof value === 'string' && allowed.has(value)),
    );
    if (next.size !== arr.length) saveHiddenCols(meta.name, next);
    return next;
  } catch {
    return new Set();
  }
}

function saveHiddenCols(res: string, cols: Set<string>) {
  try {
    localStorage.setItem(colKey(res), JSON.stringify([...cols]));
  } catch {
    /* ignore quota / disabled storage */
  }
}

/** Owns ResourceExplorer's per-resource hidden-column set and its localStorage persistence. */
export function useHiddenColumns(meta: ColumnPreferenceMeta | undefined) {
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(new Set());

  useEffect(() => {
    setHiddenCols(meta ? loadHiddenCols(meta) : new Set());
  }, [meta]);

  const toggleCol = useCallback(
    (name: string) => {
      if (!meta || !allowedColumns(meta).has(name)) return;
      setHiddenCols((prev) => {
        const next = new Set(prev);
        if (next.has(name)) next.delete(name);
        else next.add(name);
        saveHiddenCols(meta.name, next);
        return next;
      });
    },
    [meta],
  );

  const showAllCols = useCallback(() => {
    if (!meta) return;
    const empty = new Set<string>();
    saveHiddenCols(meta.name, empty);
    setHiddenCols(empty);
  }, [meta]);

  /** Replaces the whole set (a saved view); unknown or no-longer-allowed columns are dropped. */
  const setHiddenColumns = useCallback(
    (cols: Iterable<string>) => {
      if (!meta) return;
      const allowed = allowedColumns(meta);
      const next = new Set([...cols].filter((name) => allowed.has(name)));
      saveHiddenCols(meta.name, next);
      setHiddenCols(next);
    },
    [meta],
  );

  return { hiddenCols, toggleCol, showAllCols, setHiddenColumns };
}
