import {
  platformAuthRequest,
  platformFetchStatus,
  requireDocument,
  type FetchResult,
} from '@linearbits/shared/api/client';

interface AdminExtensionModuleStatus {
  name: string;
  /** Catalog group; absent from servers older than module categories. */
  category?: string;
  routePrefix: string;
  /** The module switch, if it has one. */
  flag?: string;
  /** False for a registered module that did not mount; absent (mounted) from older servers. */
  mounted?: boolean;
  /** Whether a mounted module's switch chain is on right now. */
  enabled?: boolean;
  /** Why a registered module did not mount. */
  skipReason?: string;
  hasWorkers: boolean;
  hasHealth: boolean;
  healthy?: boolean;
  healthError?: string;
  privacyTables: string[];
  /** Modules this one requires; absent from servers older than the field. */
  requires?: string[];
}

/** One built-in Go subsystem in the core module catalog. */
export interface AdminCoreModuleStatus {
  name: string;
  category: string;
  /** Product flag that switches the whole subsystem, if one does. */
  flag?: string;
  mounted: boolean;
  optional: boolean;
  featureGated: boolean;
  /** Mounted extension modules that require this one. */
  requiredBy: string[];
}

/** One registered embedded ERP domain module reported by `GET /api/admin/modules`. */
export interface AdminErpModuleStatus {
  id: string;
  suite?: string;
  title: string;
  description?: string;
  version?: string;
  core: boolean;
  enabledByDefault: boolean;
  catalogStatus?: string;
  dependsOn?: string[];
  routes?: string[];
  publicRoutes?: string[];
  entityCount: number;
  functionCount: number;
}

interface AdminExtensionFlagState {
  key: string;
  label: string;
  description: string;
  defaultOn: boolean;
  enabled: boolean;
  effective: boolean;
  source: string;
  overridden?: boolean;
  version: number;
  reason?: string;
  updatedAt?: string;
}

export interface AdminExtensionsSnapshot {
  modules: AdminExtensionModuleStatus[];
  /** Absent from servers older than the core module catalog. */
  coreModules?: AdminCoreModuleStatus[];
  /** Embedded ERP runtime mount & health state. */
  erpMounted?: boolean;
  erpHealthy?: boolean;
  /** Registered ERP domain modules grouped by suite. */
  erpModules?: AdminErpModuleStatus[];
  flags: AdminExtensionFlagState[];
  storeAvailable: boolean;
  storeDegraded: boolean;
}

type AdminExtensionFlagChange =
  | { key: string; expectedVersion: number; enabled: boolean }
  | { key: string; expectedVersion: number; reset: true };

const REQUIRED_KEYS: (keyof AdminExtensionsSnapshot)[] = [
  'modules',
  'flags',
  'storeAvailable',
  'storeDegraded',
];

function validateSnapshot(
  result: FetchResult<AdminExtensionsSnapshot>,
): FetchResult<AdminExtensionsSnapshot> {
  const checked = requireDocument(result, REQUIRED_KEYS, 'Platform modules response is invalid.');
  if (!checked.ok) return checked;
  if (
    !Array.isArray(checked.data.modules) ||
    !Array.isArray(checked.data.flags) ||
    (checked.data.coreModules !== undefined && !Array.isArray(checked.data.coreModules)) ||
    (checked.data.erpModules !== undefined && !Array.isArray(checked.data.erpModules))
  ) {
    return { ok: false, status: checked.status, error: 'Platform modules response is invalid.' };
  }
  return checked;
}

export async function fetchAdminExtensions(): Promise<FetchResult<AdminExtensionsSnapshot>> {
  const res = await platformFetchStatus<AdminExtensionsSnapshot>('/api/admin/modules');
  return validateSnapshot(res);
}

export async function patchAdminExtensionFlags(
  reason: string,
  changes: readonly AdminExtensionFlagChange[],
): Promise<FetchResult<AdminExtensionsSnapshot>> {
  const res = await platformAuthRequest<AdminExtensionsSnapshot>('/api/admin/modules/flags', {
    method: 'PATCH',
    body: JSON.stringify({ reason, changes }),
  });
  return validateSnapshot(res);
}
