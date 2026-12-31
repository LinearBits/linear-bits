import { safeSession } from '@linearbits/shared/safeStorage';
import type { PlatformModule } from '@linearbits/sdk';

export type ActiveProductMode = 'learn' | 'jobs' | 'erp';

const PROFILE_ORIGIN_MODE_KEY = 'lb:profile-origin-mode';
const EXCLUDED_PLATFORM_MODULE_IDS = new Set(['company', 'starter']);

export function normalizeProductMode(raw: string | null | undefined): ActiveProductMode | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'erp' || trimmed === 'jobs' || trimmed === 'learn') return trimmed;
  return null;
}

export function resolveProfileOriginMode(search?: string): ActiveProductMode {
  const query = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  if (query) {
    const param = normalizeProductMode(new URLSearchParams(query).get('mode'));
    if (param) return param;
  }
  return normalizeProductMode(safeSession.getItem(PROFILE_ORIGIN_MODE_KEY)) ?? 'learn';
}

export function rememberProfileOriginMode(mode: ActiveProductMode): void {
  safeSession.setItem(PROFILE_ORIGIN_MODE_KEY, mode);
}

export function productModeForPathname(pathname: string, search?: string): ActiveProductMode {
  const raw = pathname || '/';
  const queryStart = raw.indexOf('?');
  const path = (queryStart >= 0 ? raw.slice(0, queryStart) : raw).split('#', 1)[0] || '/';
  const resolvedSearch = search ?? (queryStart >= 0 ? raw.slice(queryStart) : undefined);

  if (path === '/erp' || path.startsWith('/erp/')) return 'erp';
  if (path === '/jobs' || path.startsWith('/jobs/') || path.startsWith('/r/')) return 'jobs';
  if (path === '/profile' || path.startsWith('/profile/')) {
    return resolveProfileOriginMode(resolvedSearch);
  }
  return 'learn';
}

export function isExplicitModePathname(pathname: string): boolean {
  const path = (pathname || '/').split(/[?#]/, 1)[0] || '/';
  return (
    path !== '/profile' &&
    !path.startsWith('/profile/') &&
    path !== '/admin' &&
    !path.startsWith('/admin/') &&
    path !== '/auth' &&
    !path.startsWith('/auth/')
  );
}

export function productModeForModule(
  mod: Pick<PlatformModule, 'id' | 'category'>,
): ActiveProductMode | null {
  if (EXCLUDED_PLATFORM_MODULE_IDS.has(mod.id)) return null;
  if (mod.category === 'Learning' || mod.id === 'games') return 'learn';
  if (mod.category === 'Career') return 'jobs';
  return 'erp';
}

export function isModuleInProductMode(
  mod: Pick<PlatformModule, 'id' | 'category'>,
  mode: ActiveProductMode,
): boolean {
  return productModeForModule(mod) === mode;
}

export function filterModulesForProductMode<T extends Pick<PlatformModule, 'id' | 'category'>>(
  modules: readonly T[],
  mode: ActiveProductMode,
): T[] {
  return modules.filter((mod) => productModeForModule(mod) === mode);
}

export function productModeHomePath(mode: ActiveProductMode): string {
  switch (mode) {
    case 'erp':
      return '/erp/workspace';
    case 'jobs':
      return '/jobs';
    case 'learn':
      return '/learn';
  }
}

export function profilePathForMode(mode: ActiveProductMode): string {
  return mode === 'learn' ? '/profile' : `/profile?mode=${mode}`;
}
