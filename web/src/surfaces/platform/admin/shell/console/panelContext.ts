import { createContext, useContext, type ReactNode } from 'react';

/** Hands every panel the module's renderer without re-rendering memoised panels on layout changes. */
export type AdminPanelContextValue = {
  renderPanel: (kind: string) => ReactNode;
};

export const AdminPanelContext = createContext<AdminPanelContextValue | null>(null);

export function useAdminPanel(): AdminPanelContextValue {
  const ctx = useContext(AdminPanelContext);
  if (!ctx) {
    if (import.meta.env.DEV) {
      throw new Error('useAdminPanel must be used within AdminPanelContext.Provider');
    }
    return { renderPanel: () => null };
  }
  return ctx;
}
