import { useCallback, useState } from 'react';

function storageKey(moduleId: string) {
  return `linear-pad.admin.console.${moduleId}`;
}

/**
 * The view a module last showed, from the record the console has always kept
 * under this key. Older records also carry panel visibility, order and
 * collapse state from when panels could be rearranged; only the view survives.
 */
export function parseAdminConsoleView(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    const presetId = (value as Record<string, unknown>).presetId;
    return typeof presetId === 'string' && presetId ? presetId : null;
  } catch {
    return null;
  }
}

function read(moduleId: string): string | null {
  try {
    return parseAdminConsoleView(localStorage.getItem(storageKey(moduleId)));
  } catch {
    return null;
  }
}

/**
 * Remembers which view of a console module is open, per module. A stored id
 * that is no longer a view — a retired arrangement preset — opens the default.
 */
export function useAdminConsoleView(
  moduleId: string,
  viewIds: readonly string[],
  defaultViewId: string,
): [string, (id: string) => void] {
  const [stored, setStored] = useState(() => read(moduleId));
  const viewId = stored && viewIds.includes(stored) ? stored : defaultViewId;
  const setViewId = useCallback(
    (id: string) => {
      setStored(id);
      try {
        localStorage.setItem(storageKey(moduleId), JSON.stringify({ version: 1, presetId: id }));
      } catch {
        // Storage blocked or full: the choice lasts for this page only.
      }
    },
    [moduleId],
  );
  return [viewId, setViewId];
}
