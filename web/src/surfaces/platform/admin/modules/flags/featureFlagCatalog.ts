import {
  FEATURE_FLAG_CATALOG as REGISTRY_CATALOG,
  type FeatureFlagDefinition,
} from '@/lib/featureFlags';

/**
 * Admin projection of the canonical learner/runtime registry.
 *
 * It is a straight alias today — `derived` used to be inferred here from the
 * lifecycle, and is now a registry field so the generated Go catalog carries the
 * same value instead of re-deriving it. Kept as its own module so console code
 * has one import to change if the projection ever needs to narrow again.
 */
export type FeatureFlagCatalogEntry = FeatureFlagDefinition;

export const FEATURE_FLAG_CATALOG: readonly FeatureFlagCatalogEntry[] = REGISTRY_CATALOG;
