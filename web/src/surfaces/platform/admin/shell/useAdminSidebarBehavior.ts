import { useCallback, useState } from 'react';
import {
  DEFAULT_SIDEBAR_BEHAVIOR,
  isSidebarBehavior,
  type SidebarBehavior,
} from '@linearbits/design/ui/SidebarControl';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';

const RAIL_STORAGE_KEY = 'linear-pad.admin.sidebar.rail.v1';
const BEHAVIOR_STORAGE_KEY = 'linear-pad.admin.sidebar.behavior.v1';

function readAdminSidebarBehavior(): SidebarBehavior {
  try {
    const store = safeLocalStorage();
    const saved = store?.getItem(BEHAVIOR_STORAGE_KEY);
    if (isSidebarBehavior(saved)) return saved;
    if (store?.getItem(RAIL_STORAGE_KEY) === '1') return 'closed';
  } catch {
    // Storage blocked: fall back to default.
  }
  return DEFAULT_SIDEBAR_BEHAVIOR;
}

export function useAdminSidebarBehavior(): [SidebarBehavior, (next: SidebarBehavior) => void] {
  const [behavior, setBehaviorState] = useState<SidebarBehavior>(readAdminSidebarBehavior);
  const setBehavior = useCallback((next: SidebarBehavior) => {
    setBehaviorState(next);
    try {
      const store = safeLocalStorage();
      store?.setItem(BEHAVIOR_STORAGE_KEY, next);
      if (next === 'closed') store?.setItem(RAIL_STORAGE_KEY, '1');
      else store?.removeItem(RAIL_STORAGE_KEY);
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
  }, []);
  return [behavior, setBehavior];
}

/** Lives inside the guard, so a ⌥digit jump prompts for unsaved edits like a sidebar click. */
