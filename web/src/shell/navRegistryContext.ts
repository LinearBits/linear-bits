import { createContext, useContext } from 'react';
import type { NavRegistry } from '@/lib/chrome/navTypes';

/**
 * The one nav registry per app, built by {@link NavRegistryHost}.
 *
 * Header, sidebar and account menu all read it from here, so the registry build
 * and its optimistic selection run once and a click in one surface lights the
 * row in the others. It is also the seam that lets the account menu (shell/auth)
 * paint the destination map without importing `navItems`, which reaches the
 * route-prefetch graph and back into shell/auth. The type import above is
 * erased, so this module's only runtime dependency is React.
 */
export const NavRegistryContext = createContext<NavRegistry | null>(null);

const EMPTY_NAV_REGISTRY: NavRegistry = { primary: [], sidebar: [], groups: [] };

/** Outside the host (a standalone route, a test) the chrome renders an empty map. */
export function useNavRegistry(): NavRegistry {
  return useContext(NavRegistryContext) ?? EMPTY_NAV_REGISTRY;
}
