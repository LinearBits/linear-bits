import { createContext, useContext, type ReactNode } from 'react';
import type { SyncStore } from '@/store/createSyncStore';

const PersonalizationScope = createContext(true);

export function PersonalizationScopeProvider({
  enabled,
  children,
}: Readonly<{ enabled: boolean; children: ReactNode }>) {
  return <PersonalizationScope.Provider value={enabled}>{children}</PersonalizationScope.Provider>;
}

export function usePersonalizationScope(): boolean {
  return useContext(PersonalizationScope);
}

/** The saved store while the viewer may personalize, otherwise the temporary one. */
export function usePersonalizedStore<T>(
  saved: SyncStore<T>,
  temporary: SyncStore<T>,
): [T, SyncStore<T>] {
  const canMark = usePersonalizationScope();
  const active = canMark ? saved : temporary;
  return [active.use(), active];
}
