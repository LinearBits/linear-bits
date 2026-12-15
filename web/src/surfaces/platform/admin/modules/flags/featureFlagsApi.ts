import {
  platformAuthRequest,
  platformFetchStatus,
  requireDocument,
  type FetchResult,
} from '@linearbits/shared/api/client';
import type { FeatureFlagKey } from '@/lib/featureFlags';

/**
 * One flag as the server sees it.
 *
 * The definition half mirrors `internal/featureflags.Definition`, which is
 * generated from the same registry this console imports — so a field here that
 * disagrees with `FEATURE_FLAG_CATALOG` is real deployed drift, not a naming
 * accident, and the console says so out loud.
 */
export type AdminFeatureFlagState = {
  key: FeatureFlagKey;
  label: string;
  description: string;
  defaultOn: boolean;
  dependencies: FeatureFlagKey[];
  group: string;
  app: string;
  enforcement: string;
  lifecycle: string;
  buildAvailability: string;
  failureMode: string;
  derived: boolean;
  /** The operator's stored choice, or the shipped default when there is none. */
  enabled: boolean;
  /** What the server actually enforces, after dependencies and capabilities. */
  effective: boolean;
  /** `default` | `override` | `capability` | `store_unavailable` | `dependency:<key>` */
  source: string;
  available: boolean;
  /** A live operator choice. A reset leaves a tombstone, so `version` cannot say this. */
  overridden: boolean;
  /**
   * The version every change must quote. 0 means the flag was never
   * overridden; a reset keeps counting, so a flag back on its default can
   * carry any version — `version > 0` does NOT mean "overridden".
   */
  version: number;
  reason?: string;
  /** A profile UUID, not an email. */
  updatedBy?: string;
  updatedAt?: string;
};

export type AdminFeatureFlagSnapshot = {
  flags: AdminFeatureFlagState[];
  etag: string;
  /**
   * The availability the server RESOLVED these values against. When it is
   * false every fail-closed flag is already reported off, so this is what
   * gates publishing — not `storeDegraded`.
   */
  storeAvailable: boolean;
  /** The newest override read failed, so these are last-known values. */
  storeDegraded: boolean;
};

/** healthy | degraded (stale snapshot) | unavailable — never two states. */
export type FlagStoreHealth = 'healthy' | 'degraded' | 'unavailable';

/**
 * Collapse the two server markers into the three states an operator acts on.
 *
 * Every console surface used to key off `storeAvailable` alone, so an outage
 * that left a usable cached snapshot behind rendered as healthy storage while
 * the service served stale overrides.
 */
export function flagStoreHealth(
  snapshot: Pick<AdminFeatureFlagSnapshot, 'storeAvailable' | 'storeDegraded'> | null | undefined,
): FlagStoreHealth {
  if (snapshot?.storeAvailable !== true) return 'unavailable';
  return snapshot.storeDegraded === true ? 'degraded' : 'healthy';
}

export type AdminFeatureFlagChange =
  | { key: FeatureFlagKey; expectedVersion: number; enabled: boolean }
  | { key: FeatureFlagKey; expectedVersion: number; reset: true };

const REQUIRED_FLAG_SNAPSHOT_KEYS: (keyof AdminFeatureFlagSnapshot)[] = [
  'flags',
  'etag',
  'storeAvailable',
  'storeDegraded',
];

/** Reject partial snapshots before they replace the live switchboard. */
function requireFlagSnapshot(
  result: FetchResult<AdminFeatureFlagSnapshot>,
): FetchResult<AdminFeatureFlagSnapshot> {
  const checked = requireDocument(
    result,
    REQUIRED_FLAG_SNAPSHOT_KEYS,
    'Feature flag response is invalid.',
  );
  if (!checked.ok) return checked;
  const { flags, etag, storeAvailable, storeDegraded } = checked.data;
  if (
    !Array.isArray(flags) ||
    typeof etag !== 'string' ||
    typeof storeAvailable !== 'boolean' ||
    typeof storeDegraded !== 'boolean'
  ) {
    return { ok: false, status: checked.status, error: 'Feature flag response is invalid.' };
  }
  return checked;
}

export async function fetchAdminFeatureFlags(): Promise<FetchResult<AdminFeatureFlagSnapshot>> {
  const res = await platformFetchStatus<AdminFeatureFlagSnapshot>('/api/admin/feature-flags');
  return requireFlagSnapshot(res);
}

export async function patchAdminFeatureFlags(
  reason: string,
  changes: readonly AdminFeatureFlagChange[],
): Promise<FetchResult<AdminFeatureFlagSnapshot>> {
  const res = await platformAuthRequest<AdminFeatureFlagSnapshot>('/api/admin/feature-flags', {
    method: 'PATCH',
    body: JSON.stringify({ reason, changes }),
  });
  return requireFlagSnapshot(res);
}

/**
 * Whether an operator choice is in force for this flag. A reset leaves a
 * tombstone whose version keeps counting (so a stale console cannot overwrite a
 * newer change), so only the server's `overridden` says this.
 */
export function hasOverride(state: Pick<AdminFeatureFlagState, 'overridden'>): boolean {
  return state.overridden;
}

/** When the override was last written, or null if no override is in force. */
export function overrideChangedAt(state: AdminFeatureFlagState): string | null {
  return hasOverride(state) && state.updatedAt ? state.updatedAt : null;
}
