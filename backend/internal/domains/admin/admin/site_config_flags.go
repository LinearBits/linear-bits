package admin

import (
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// publicFeatureFlags narrows the effective flag map to the keys a learner build
// reads from GET /api/config/site. The admin config and flag routes keep the
// whole map; this response is public and on every visitor's boot path, so it
// carries only what the client resolves:
//
//   - a key the registry does not define never ships, whatever reached the map;
//   - a `server`-enforced flag is decided by handlers alone and stays here;
//   - a `development`-build flag (Experiments Lab, Animation Hub) is compiled out
//     of production bundles, which resolve it off before reading any value, so a
//     production API has no client to send it to.
//
// Dropping a key the client does read would be worse than publishing it: the
// client falls back to the registry default, so a kill switch that is off (for
// example `ai_coach`, default on) would read as on in every open tab.
func publicFeatureFlags(effective map[string]bool, production bool) map[string]bool {
	out := make(map[string]bool, len(effective))
	for key, value := range effective {
		def, ok := featureflags.AnyDefinitionFor(featureflags.Key(key))
		if !ok || !clientReadsFlag(def, production) {
			continue
		}
		out[key] = value
	}
	return out
}

// clientReadsFlag reports whether a learner build resolves this flag from the
// public site config.
func clientReadsFlag(def featureflags.Definition, production bool) bool {
	if def.Enforcement == featureflags.EnforcementServer {
		return false
	}
	if production && def.BuildAvailability == "development" {
		return false
	}
	return true
}

// publicFlagsForRuntime is publicFeatureFlags for the running process.
func publicFlagsForRuntime(effective map[string]bool) map[string]bool {
	return publicFeatureFlags(effective, config.IsProduction())
}
