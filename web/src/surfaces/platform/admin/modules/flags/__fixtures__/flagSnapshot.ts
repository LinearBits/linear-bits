import { vi } from 'vitest';
import { FEATURE_FLAG_CATALOG } from '@admin/modules/flags/featureFlagCatalog';
import {
  fetchAdminFeatureFlags,
  patchAdminFeatureFlags,
  type AdminFeatureFlagSnapshot,
  type AdminFeatureFlagState,
} from '@admin/modules/flags/featureFlagsApi';

/**
 * A server snapshot built from this build's registry.
 *
 * Shared by the Feature Flags and Site Config suites so the two cannot disagree
 * about what the API returns. Pass per-key overrides to model an override row,
 * a missing capability, or — by omitting a key — a server that has never heard
 * of a flag this build gates on.
 */
export function makeFlagSnapshot(
  overrides: Partial<Record<string, Partial<AdminFeatureFlagState>>> = {},
  options: { storeAvailable?: boolean; storeDegraded?: boolean; omit?: readonly string[] } = {},
): AdminFeatureFlagSnapshot {
  const omit = new Set(options.omit ?? []);
  const storeAvailable = options.storeAvailable ?? true;
  return {
    etag: 'flags-1',
    storeAvailable,
    storeDegraded: options.storeDegraded ?? false,
    flags: FEATURE_FLAG_CATALOG.filter((entry) => !omit.has(entry.key)).map((entry) => {
      const override = overrides[entry.key];
      const enabled = override?.enabled ?? entry.defaultOn;
      // What `buildSnapshot` really sends during an outage — internal/
      // featureflags/service.go:372. `enabled` keeps the stored/default value
      // (an outage does not rewrite anyone's choice); only `effective` and
      // `source` move, and only for the fail-closed half of the catalog. The
      // fixture used to leave `effective: enabled` and `source: 'default'`
      // here, so every outage assertion ran against a payload the server cannot
      // produce and the console's fail-closed rendering went untested.
      const failsafe = !storeAvailable && entry.failureMode === 'closed';
      return {
        key: entry.key,
        label: entry.label,
        description: entry.description,
        defaultOn: entry.defaultOn,
        dependencies: [...entry.dependencies],
        group: entry.group,
        app: entry.app,
        enforcement: entry.enforcement,
        lifecycle: entry.lifecycle,
        buildAvailability: entry.buildAvailability,
        failureMode: entry.failureMode,
        derived: entry.derived,
        enabled,
        effective: override?.effective ?? (failsafe ? false : enabled),
        source: override?.source ?? (failsafe ? 'store_unavailable' : 'default'),
        available: override?.available ?? !entry.derived,
        overridden: false,
        version: override?.version ?? 1,
        ...override,
      };
    }),
  };
}

export type FlagServer = { snapshot: AdminFeatureFlagSnapshot };

/**
 * Wire the mocked API to a stateful fake that bumps versions the way the server
 * does. A mock that echoed the request back would hide every optimistic-
 * concurrency bug this module exists to handle.
 */
export function serveFlagSnapshot(initial: AdminFeatureFlagSnapshot): FlagServer {
  const server: FlagServer = { snapshot: initial };
  vi.mocked(fetchAdminFeatureFlags).mockImplementation(async () => ({
    ok: true,
    status: 200,
    data: server.snapshot,
  }));
  vi.mocked(patchAdminFeatureFlags).mockImplementation(async (_reason, changes) => {
    server.snapshot = {
      ...server.snapshot,
      etag: 'flags-2',
      flags: server.snapshot.flags.map((state) => {
        const change = changes.find((candidate) => candidate.key === state.key);
        if (!change) return state;
        const enabled =
          'reset' in change ? (state.derived ? state.available : state.defaultOn) : change.enabled;
        return {
          ...state,
          enabled,
          effective: enabled && state.available,
          source: 'reset' in change ? 'default' : 'override',
          // A reset is a write like any other: the server keeps a tombstone and
          // the version keeps counting (migration 261).
          overridden: !('reset' in change),
          version: state.version + 1,
        };
      }),
    };
    return { ok: true, status: 200, data: server.snapshot };
  });
  return server;
}
