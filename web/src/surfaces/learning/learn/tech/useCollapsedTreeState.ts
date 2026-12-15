import { useCallback, useEffect, useMemo, useState } from 'react';
import { readStorageJson, writeStorageJson } from '@/store/persistence';
import { toggleSetMember } from '@/lib/utils/setUtils';
import type { TechTreeGroup } from './TechSkillTree';

const COLLAPSE_KEY = 'learn:tech-tree:collapsed';

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((item) => typeof item === 'string');
}

function readCollapsed(): string[] {
  return readStorageJson<string[]>(COLLAPSE_KEY, [], isStringArray);
}

function writeCollapsed(ids: Iterable<string>): void {
  writeStorageJson(COLLAPSE_KEY, [...ids]);
}

export function nodeIdOf(group: TechTreeGroup): string {
  return group.category?.id ?? 'other';
}

/**
 * Owns the Tech Encyclopedia tree's collapse/expand state — persisted to
 * localStorage, auto-revealing the branch that owns a deep-linked/selected
 * skill — so TechSkillTree stays focused on rendering and keyboard nav.
 */
export function useCollapsedTreeState(
  groups: readonly TechTreeGroup[],
  selectedId: string,
  searching: boolean,
) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(readCollapsed()));

  const isOpen = useCallback(
    (id: string) => searching || !collapsed.has(id),
    [collapsed, searching],
  );

  const toggleNode = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = toggleSetMember(prev, id);
      writeCollapsed(next);
      return next;
    });
  }, []);

  const allCollapsed = useMemo(
    () => groups.length > 0 && groups.every((g) => collapsed.has(nodeIdOf(g))),
    [groups, collapsed],
  );

  const toggleAll = useCallback(() => {
    setCollapsed(() => {
      const next = allCollapsed ? new Set<string>() : new Set(groups.map(nodeIdOf));
      writeCollapsed(next);
      return next;
    });
  }, [allCollapsed, groups]);

  // A deep link (or a related-tech jump) must reveal its row, not hide it
  // inside a node the reader collapsed three visits ago.
  useEffect(() => {
    if (!selectedId) return;
    setCollapsed((prev) => {
      if (prev.size === 0) return prev;
      const owning = groups
        .filter((g) => g.items.some((item) => item.id === selectedId))
        .map(nodeIdOf)
        .filter((id) => prev.has(id));
      if (owning.length === 0) return prev;
      const next = new Set(prev);
      for (const id of owning) next.delete(id);
      writeCollapsed(next);
      return next;
    });
  }, [selectedId, groups]);

  return { collapsed, isOpen, toggleNode, toggleAll, allCollapsed };
}
