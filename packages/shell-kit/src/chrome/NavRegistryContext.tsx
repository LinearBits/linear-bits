import { createContext, useContext } from 'react';
import type { NavRegistry } from './navTypes';

export const NavRegistryContext = createContext<NavRegistry | null>(null);

const EMPTY_NAV_REGISTRY: NavRegistry = { primary: [], sidebar: [], groups: [] };

export function useNavRegistry(): NavRegistry {
  return useContext(NavRegistryContext) ?? EMPTY_NAV_REGISTRY;
}
