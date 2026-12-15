import { createContext, useContext } from 'react';
import type { AdminInfo } from '@admin/shell/InfoPopover';

/**
 * The open module's "about" card, provided by the route that mounts it so
 * `ModuleHeader` can show it behind its eye button without any workbench
 * importing the registry (that import is a cycle `check:circular` rejects).
 */
export const AdminModuleInfoContext = createContext<AdminInfo | null>(null);

export function useAdminModuleInfo(): AdminInfo | null {
  return useContext(AdminModuleInfoContext);
}
