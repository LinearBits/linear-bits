import type { ReactNode } from 'react';
import { useNavItems } from './navItems';
import { NavRegistryContext } from '@/shell/navRegistryContext';

/**
 * Builds the nav registry once for the whole app (see navRegistryContext).
 *
 * `children` arrives as a prop, so the subtree is the same element on every
 * re-render of this host and React bails out of it: the optimistic-selection
 * state inside `useNavItems` re-renders the context consumers only, not the app.
 */
export function NavRegistryHost({ children }: { children: ReactNode }) {
  const registry = useNavItems();
  return <NavRegistryContext.Provider value={registry}>{children}</NavRegistryContext.Provider>;
}
