export type FeatureFlagGroup =
  'core' | 'learning' | 'interviews' | 'jobs' | 'commerce' | 'platform' | 'labs' | 'external';

/**
 * Release stage. Shared vocabulary with the Go catalog — `internal/platform/featureflags`
 * generates its `Lifecycle` from this exact set, so do not add a value here
 * without regenerating (`npm run build-feature-flags`).
 */
export type FeatureFlagLifecycle = 'ga' | 'preview' | 'development' | 'external';
export type FeatureFlagBuildAvailability = 'all' | 'development';
/** Which product owns the surface. Distinct from `enforcement` — see below. */
export type FeatureFlagApp = 'learn' | 'suite' | 'games';
/**
 * Which side actually enforces the flag. `client` flags only decide what the UI
 * paints; `server` and `client_server` flags are also checked by the API, so
 * turning one off is a real capability change rather than a cosmetic one.
 */
export type FeatureFlagEnforcement = 'client' | 'server' | 'client_server';
/**
 * What to do when the flag's value cannot be read.
 *
 * `open` keeps the surface up (a cosmetic flag going dark during an outage is
 * worse than leaving it on); `closed` takes it down, because the surface is
 * unsafe or useless without the server enforcement that is currently missing.
 */
export type FeatureFlagFailureMode = 'open' | 'closed';

export type FeatureFlagDefinitionShape = {
  label: string;
  description: string;
  defaultOn: boolean;
  group: FeatureFlagGroup;
  /**
   * Flags that must be effective for this one to be. Transitive: a child does
   * not repeat its parent's parents. `check:flag-invariants` asserts that this
   * closure covers every `requiredFlags` set in the route table, so the admin
   * console can never report "Effective on" for a route that answers
   * "unavailable".
   */
  dependencies: readonly string[];
  lifecycle: FeatureFlagLifecycle;
  buildAvailability: FeatureFlagBuildAvailability;
  app: FeatureFlagApp;
  enforcement: FeatureFlagEnforcement;
  failureMode: FeatureFlagFailureMode;
  /**
   * Backed by a server capability (a configured secret, a reachable runtime).
   * An operator can only ever kill a derived flag, never force it on, so the
   * admin console sends `{reset: true}` instead of `{enabled: true}` for it.
   */
  derived: boolean;
};

export const flag = <const T extends FeatureFlagDefinitionShape>(definition: T) => definition;

export const FEATURE_FLAG_GROUP_LABELS: Readonly<Record<FeatureFlagGroup, string>> = {
  core: 'Core product',
  learning: 'Learning tools',
  interviews: 'Interviews',
  jobs: 'Jobs',
  commerce: 'Commerce',
  platform: 'Platform controls',
  labs: 'Internal labs',
  external: 'External apps',
};
