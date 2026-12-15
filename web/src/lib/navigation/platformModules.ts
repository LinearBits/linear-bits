import { isPersonalReady, moduleSuite, type PlatformModule } from '@linearbits/sdk';
import { inTreeNativeModules } from '@/lib/extensions/inTreeModules';

/**
 * Auto-discovers built-in Personal/Learning vertical modules from
 * `src/modules/<domain>/<id>/module.ts` without any hardcoded ID allowlist:
 * any non-workspace `'kernel'` module automatically mounts across nav,
 * commands, and the `@linearbits/sdk` catalog.
 */
export function selectNativePlatformModules(
  declaredModules: readonly PlatformModule[],
): readonly PlatformModule[] {
  return declaredModules.filter((mod) => isPersonalReady(mod) && moduleSuite(mod) === 'kernel');
}

/**
 * Native LinearBits vertical modules sourced canonically from
 * `src/modules/<domain>/<id>/module.ts` so the sidebar and `@linearbits/sdk`
 * catalog share a single source of truth with zero `/erp/*` redirect shims.
 */
export const NATIVE_PLATFORM_MODULES: readonly PlatformModule[] =
  selectNativePlatformModules(inTreeNativeModules);
