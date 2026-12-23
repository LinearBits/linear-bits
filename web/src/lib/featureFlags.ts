import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { isCoreModuleFlag } from '@/lib/extensions/coreModules';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { isPackFeatureFlagEnabled } from './featureFlags/extensions';
import { FEATURE_FLAGS_PART_A } from './featureFlags/flagDefinitionsA';
import { FEATURE_FLAGS_PART_B } from './featureFlags/flagDefinitionsB';
export { FEATURE_FLAG_GROUP_LABELS, type FeatureFlagGroup } from './featureFlags/types';

/**
 * Canonical product-flag registry.
 *
 * A new operational flag starts in `featureFlags/flagDefinitionsA.ts` or
 * `featureFlags/flagDefinitionsB.ts`. Learner defaults, the closed key union,
 * dependency evaluation, the admin catalog, the generated cross-repo contract,
 * and the Go catalog are all derived from this map. After editing, run
 * `npm run build-feature-flags`.
 */
export const FEATURE_FLAGS = {
  ...FEATURE_FLAGS_PART_A,
  ...FEATURE_FLAGS_PART_B,
} as const;

export type FeatureFlagKey = keyof typeof FEATURE_FLAGS;

export type FeatureFlagDefinition = {
  [K in FeatureFlagKey]: (typeof FEATURE_FLAGS)[K] & { key: K };
}[FeatureFlagKey];

export const FEATURE_FLAG_KEYS = Object.keys(FEATURE_FLAGS) as FeatureFlagKey[];

// `dependencies` has to stay `readonly string[]` for `as const` to infer the
// literal keys, so a typo type-checks. Left alone it surfaces as a TypeError
// deep inside a React render (`FEATURE_FLAGS['scenez'].buildAvailability`) — a
// white screen on every gated surface — or as an opaque crash in a generator.
// Checking at module load turns that into one named line, at the first import,
// in every test, build and script alike.
for (const key of FEATURE_FLAG_KEYS) {
  for (const dependency of FEATURE_FLAGS[key].dependencies) {
    if (!hasOwn(FEATURE_FLAGS, dependency)) {
      throw new Error(
        `Feature flag "${key}" depends on "${dependency}", which is not a registered flag.`,
      );
    }
  }
}

export const FEATURE_FLAG_CATALOG: readonly FeatureFlagDefinition[] = FEATURE_FLAG_KEYS.map(
  (key) => ({ key, ...FEATURE_FLAGS[key] }) as FeatureFlagDefinition,
);

export const DEFAULT_FEATURE_FLAGS = Object.fromEntries(
  FEATURE_FLAG_KEYS.map((key) => [key, FEATURE_FLAGS[key].defaultOn]),
) as Record<FeatureFlagKey, boolean>;

/** Every flag this one depends on, transitively, nearest first. */
export function featureFlagAncestors(key: FeatureFlagKey): FeatureFlagKey[] {
  const out: FeatureFlagKey[] = [];
  const walk = (current: FeatureFlagKey) => {
    for (const dependency of FEATURE_FLAGS[current].dependencies as readonly FeatureFlagKey[]) {
      if (out.includes(dependency)) continue;
      out.push(dependency);
      walk(dependency);
    }
  };
  walk(key);
  return out;
}

/** Every flag that would go dark if this one were turned off. */
export function featureFlagDescendants(key: FeatureFlagKey): FeatureFlagKey[] {
  return FEATURE_FLAG_KEYS.filter(
    (candidate) => candidate !== key && featureFlagAncestors(candidate).includes(key),
  );
}

type FeatureFlagDecisionState = 'enabled' | 'disabled' | 'blocked' | 'unavailable';
type FeatureFlagDecisionSource = 'stored' | 'default' | 'dependency' | 'build' | 'failsafe';

export type FeatureFlagDecision = {
  key: FeatureFlagKey;
  enabled: boolean;
  state: FeatureFlagDecisionState;
  source: FeatureFlagDecisionSource;
  configuredValue: boolean;
  blockedBy: readonly FeatureFlagKey[];
  reason: string;
};

export type FeatureFlagEvaluationOptions = {
  /** Test/build override; defaults to Vite's current build mode. */
  development?: boolean;
  /**
   * False once the site config has settled WITHOUT a server answer. Fail-closed
   * flags then resolve off, mirroring what the Go service does when its override
   * store is unreadable. Defaults to true so a missing signal never darkens a
   * surface — the pre-settled window must keep failing open or every gated
   * subtree flickers on first paint.
   */
  configTrusted?: boolean;
};

/**
 * The registry default is the ONLY fallback.
 *
 * A per-call-site override used to be accepted here, and it quietly became a
 * second source of truth: `debug_trace` shipped `defaultOn: true` while both of
 * its call sites asked for `false`. Inert, because the merge materialises every
 * key — but one merge change away from a surface that ships on and renders off.
 */
function flagValue(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: FeatureFlagKey,
): { value: boolean; source: 'stored' | 'default' } {
  const value = config.featureFlags?.[key];
  if (typeof value === 'boolean') return { value, source: 'stored' };
  return { value: FEATURE_FLAGS[key].defaultOn, source: 'default' };
}

export { getExtendedFeatureFlags } from './featureFlags/extensions';

/**
 * Reads an extension feature flag, or the switch of a core module (`jobs`,
 * `billing`, …) so a pack that requires one turns off with it. Any other key
 * reads as off. Pass the site config's `configTrusted` so a fail-closed core
 * switch reads off exactly when its own routes do.
 */
export function isExtendedFeatureFlagEnabled(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: string,
  options?: FeatureFlagEvaluationOptions,
): boolean {
  if (isCoreModuleFlag(key)) return isFeatureFlagEnabled(config, key, options);
  return isPackFeatureFlagEnabled(config, key);
}

/** Resolve build availability, dependencies, and the stored/default value together. */
export function featureFlagDecision(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: FeatureFlagKey,
  options: FeatureFlagEvaluationOptions = {},
): FeatureFlagDecision {
  const definition = FEATURE_FLAGS[key];
  const development = options.development ?? import.meta.env.DEV;
  const configTrusted = options.configTrusted ?? true;
  const configured = flagValue(config, key);

  if (definition.buildAvailability === 'development' && !development) {
    return {
      key,
      enabled: false,
      state: 'unavailable',
      source: 'build',
      configuredValue: configured.value,
      blockedBy: [],
      reason: 'Not included in this production build.',
    };
  }

  // Before dependencies, so a fail-closed parent reports its own reason rather
  // than leaving a child to blame a dependency that is only off by failsafe.
  if (!configTrusted && definition.failureMode === 'closed') {
    return {
      key,
      enabled: false,
      state: 'disabled',
      source: 'failsafe',
      configuredValue: configured.value,
      blockedBy: [],
      reason: 'Site configuration is unavailable and this surface fails closed.',
    };
  }

  const blockedBy = definition.dependencies.filter(
    (dependency) =>
      !featureFlagDecision(config, dependency as FeatureFlagKey, { development, configTrusted })
        .enabled,
  ) as FeatureFlagKey[];
  if (blockedBy.length > 0) {
    return {
      key,
      enabled: false,
      state: 'blocked',
      source: 'dependency',
      configuredValue: configured.value,
      blockedBy,
      reason: `Requires ${blockedBy.map((dependency) => FEATURE_FLAGS[dependency].label).join(', ')}.`,
    };
  }

  return {
    key,
    enabled: configured.value,
    state: configured.value ? 'enabled' : 'disabled',
    source: configured.source,
    configuredValue: configured.value,
    blockedBy: [],
    reason: configured.value
      ? configured.source === 'stored'
        ? 'Enabled by stored configuration.'
        : 'Enabled by the shipped default.'
      : configured.source === 'stored'
        ? 'Disabled by stored configuration.'
        : 'Disabled by the shipped default.',
  };
}

/**
 * Answers per flag map. `useFeatureFlag` asks on every render at dozens of call
 * sites, and each ask walked the dependency tree and built decision objects and
 * reason strings, while the answer only moves when the site config does — and a
 * config change arrives as a new `featureFlags` object, never an in-place edit.
 */
const enabledMemo = new WeakMap<object, Map<string, boolean>>();

export function isFeatureFlagEnabled(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: FeatureFlagKey,
  options?: FeatureFlagEvaluationOptions,
): boolean {
  const flags = config.featureFlags;
  if (!flags) return featureFlagDecision(config, key, options).enabled;
  const development = options?.development ?? import.meta.env.DEV;
  const configTrusted = options?.configTrusted ?? true;
  const memoKey = `${key}|${development ? 1 : 0}${configTrusted ? 1 : 0}`;
  let answers = enabledMemo.get(flags);
  const hit = answers?.get(memoKey);
  if (hit !== undefined) return hit;
  const enabled = featureFlagDecision(config, key, { development, configTrusted }).enabled;
  if (!answers) enabledMemo.set(flags, (answers = new Map()));
  answers.set(memoKey, enabled);
  return enabled;
}
