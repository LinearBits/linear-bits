package entitlement

import "github.com/LinearBits/linear-bits/internal/platform/entitlementkit"

type FeatureSurface = entitlementkit.FeatureSurface
type FeatureModule = entitlementkit.FeatureModule

var FeatureModules = entitlementkit.FeatureModules

func FeatureModuleRank(module string) int {
	return entitlementkit.FeatureModuleRank(module)
}

func FeatureSurfaceFor(key, serviceID string) FeatureSurface {
	return entitlementkit.FeatureSurfaceFor(key, serviceID)
}
