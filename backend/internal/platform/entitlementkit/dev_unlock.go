package entitlementkit

import "github.com/LinearBits/linear-bits/internal/platform/config"

// DevUnlockActive reports whether local development should treat every caller
// as fully entitled (Pro flags + unlimited meters). Requires BILLING_DEV_UNLOCK
// plus an explicit development/dev/local APP_ENV (or GO_ENV/ENVIRONMENT), and
// never arms in production / Railway-hosted runtimes.
func DevUnlockActive() bool {
	if !config.Enabled("BILLING_DEV_UNLOCK") {
		return false
	}
	if config.IsProduction() {
		return false
	}
	return config.IsDevelopment()
}

// Bypass reports whether entitlement checks should be skipped for opts.
func Bypass(opts ResolveOptions) bool {
	return opts.IsAdmin || DevUnlockActive()
}
