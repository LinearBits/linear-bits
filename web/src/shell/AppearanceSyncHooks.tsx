/**
 * Always-on appearance sync for every route (including landing), so theme /
 * palette toggles persist to the signed-in profile and are not clobbered when
 * the first product route mounts learning sync.
 */
import { useUserSettingsSync } from '@/surfaces/account/settings/useUserSettingsSync';

export function AppearanceSyncHooks() {
  useUserSettingsSync({ enabled: true });
  return null;
}
