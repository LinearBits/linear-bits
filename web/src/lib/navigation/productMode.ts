import type { PlatformModule } from '@linearbits/sdk';

/**
 * The three primary workspace product modes. Strict isolation keeps launchers,
 * search, notifications, account menus, profiles, and home dashboards scoped to
 * the active mode.
 */
export type ActiveProductMode = 'learn' | 'jobs' | 'erp';

const PROFILE_ORIGIN_MODE_KEY = 'lb:profile-origin-mode';

const EXCLUDED_PLATFORM_MODULE_IDS = new Set(['company', 'starter']);

/** Normalize any raw mode token to one of the three workspace modes, or null. */
export function normalizeProductMode(raw: string | null | undefined): ActiveProductMode | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'erp' || trimmed === 'jobs' || trimmed === 'learn') {
    return trimmed;
  }
  return null;
}

/**
 * Derive the active product mode from a router pathname (and optional search string).
 * `/erp*` -> `'erp'`, `/jobs*` and `/r/*` -> `'jobs'`, `/profile*` uses the
 * originating mode (`?mode=` or session memory), and everything else defaults to `'learn'`.
 */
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

/** True when visiting `pathname` establishes a concrete mode context to carry into `/profile`. */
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

/**
 * Classify which product mode owns a declared PlatformModule.
 * Returns `null` for marketing/starter manifests (`company`, `starter`) that do
 * not belong inside a workspace mode's launcher or module catalog.
 */
export function productModeForModule(
  mod: Pick<PlatformModule, 'id' | 'category'>,
): ActiveProductMode | null {
  if (EXCLUDED_PLATFORM_MODULE_IDS.has(mod.id)) return null;
  if (mod.category === 'Learning' || mod.id === 'games') return 'learn';
  if (mod.category === 'Career') return 'jobs';
  return 'erp';
}

/** True when `mod` belongs in `mode`'s launcher, catalog, and module directory. */
export function isModuleInProductMode(
  mod: Pick<PlatformModule, 'id' | 'category'>,
  mode: ActiveProductMode,
): boolean {
  return productModeForModule(mod) === mode;
}

/** Filter a module list down to the modules owned by `mode`. */
export function filterModulesForProductMode<T extends Pick<PlatformModule, 'id' | 'category'>>(
  modules: readonly T[],
  mode: ActiveProductMode,
): T[] {
  return modules.filter((mod) => productModeForModule(mod) === mode);
}

/** Canonical landing path for each product mode. */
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

/** Build a `/profile` URL carrying the originating product mode when non-default. */
export function profilePathForMode(mode: ActiveProductMode): string {
  return mode === 'learn' ? '/profile' : `/profile?mode=${mode}`;
}

/** Persist the last workspace mode visited before opening shared routes such as `/profile`. */
export function rememberProfileOriginMode(mode: ActiveProductMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PROFILE_ORIGIN_MODE_KEY, mode);
  } catch {
    // Ignore storage quota or private-browsing failures.
  }
}

/**
 * Resolve which mode owns `/profile` using `?mode=...` first, then the remembered
 * origin mode from the active browser session, defaulting to `'learn'`.
 */
export function resolveProfileOriginMode(search?: string): ActiveProductMode {
  const query = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  if (query) {
    const param = normalizeProductMode(new URLSearchParams(query).get('mode'));
    if (param) return param;
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = normalizeProductMode(window.sessionStorage.getItem(PROFILE_ORIGIN_MODE_KEY));
      if (stored) return stored;
    } catch {
      // Ignore storage access failures.
    }
  }
  return 'learn';
}
