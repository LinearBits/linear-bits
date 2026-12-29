package entitlementkit

import "maps"

var meterDefaults = map[string]map[string]int{}

// Product modules register their metadata during initialization, before the
// host serves requests. Live grant rules take precedence over these defaults.
func RegisterFeatureSurface(key string, feature FeatureSurface) {
	featureSurfaces[key] = feature
}

func RegisterUsageLimitSurface(key string, meter UsageLimitSurface) {
	usageLimitSurfaces[key] = meter
}

func RegisterMeterDefaults(plan string, limits map[string]int) {
	if meterDefaults[plan] == nil {
		meterDefaults[plan] = make(map[string]int)
	}
	maps.Copy(meterDefaults[plan], limits)
}

func DefaultMeterLimit(plan, key string) int {
	return meterDefaults[plan][key]
}
