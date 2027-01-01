import { createContext, createElement, useContext, type ReactNode } from 'react';
import type { ModuleAccess } from '@linearbits/sdk';

export interface ExtensionViewerAccess {
  readonly signedIn: boolean;
  readonly staff: boolean;
  readonly owner?: boolean | undefined;
  readonly adminTier?: boolean | undefined;
  readonly jobs?: boolean | undefined;
}

export interface ExtensionAccessState {
  readonly viewer: ExtensionViewerAccess;
  isFlagEnabled(key: string): boolean;
}

const ExtensionAccessContext = createContext<ExtensionAccessState | null>(null);

/** Evaluates a single `ModuleAccess` gate or `[moduleAccess, itemAccess]` chain. */
export function canAccessExtension(
  access: ModuleAccess | readonly (ModuleAccess | undefined)[] | undefined,
  viewer: ExtensionViewerAccess,
): boolean {
  if (!access) return true;
  if (typeof access !== 'string') {
    return access.every((entry) => canAccessExtension(entry, viewer));
  }
  switch (access) {
    case 'signed-in':
      return viewer.signedIn;
    case 'admin':
      return viewer.staff;
    case 'adminTier':
      return Boolean(viewer.adminTier);
    case 'jobs':
      return Boolean(viewer.jobs);
  }
}

export function ExtensionAccessProvider({
  value,
  children,
}: {
  value: ExtensionAccessState;
  children?: ReactNode;
}) {
  return createElement(ExtensionAccessContext.Provider, { value }, children);
}

export function useExtensionAccessContext(): ExtensionAccessState | null {
  return useContext(ExtensionAccessContext);
}
