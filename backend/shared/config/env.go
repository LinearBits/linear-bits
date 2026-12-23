// Package config classifies the runtime environment for the packages of the
// shared module (clientip, jobcontract, migrate) and the sibling repositories
// that import them.
//
// The core backend reads its configuration through
// internal/platform/config, which builds on Classify; only that package may
// import this one from core (internal/archtest enforces it).
package config

import (
	"os"
	"strings"
)

// Lookup returns the value of one variable, "" when unset. os.Getenv is one.
type Lookup func(name string) string

// Environment is what a process's deployment markers say about it.
type Environment struct {
	// Production: APP_ENV, GO_ENV or ENVIRONMENT is production or prod, or
	// RAILWAY_ENVIRONMENT_ID is set (every Railway environment).
	Production bool
	// NamedProduction: APP_ENV, GO_ENV, ENVIRONMENT or RAILWAY_ENVIRONMENT_NAME
	// is production or prod. Railway's development environment has an
	// environment id too, so this is the stricter "is this the production
	// deployment" question (migration approval, seeded test users).
	NamedProduction bool
	// Development: APP_ENV, GO_ENV or ENVIRONMENT is development, dev or local.
	// Unset does NOT count: staging and preview hosts must not inherit the
	// development unlocks.
	Development bool
	// Railway: RAILWAY_ENVIRONMENT_ID is set.
	Railway bool
	// SingleUnit: SINGLE_UNIT is enabled (productionServer.mjs supervises every
	// subsystem in one container).
	SingleUnit bool
}

// Classify reads the deployment markers through get.
func Classify(get Lookup) Environment {
	env := Environment{
		Railway:    strings.TrimSpace(get("RAILWAY_ENVIRONMENT_ID")) != "",
		SingleUnit: EnabledIn(get, "SINGLE_UNIT"),
	}
	for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT"} {
		v := strings.TrimSpace(get(name))
		if strings.EqualFold(v, "production") || strings.EqualFold(v, "prod") {
			env.Production = true
			env.NamedProduction = true
		}
		if strings.EqualFold(v, "development") || strings.EqualFold(v, "dev") || strings.EqualFold(v, "local") {
			env.Development = true
		}
	}
	if v := strings.TrimSpace(get("RAILWAY_ENVIRONMENT_NAME")); strings.EqualFold(v, "production") || strings.EqualFold(v, "prod") {
		env.NamedProduction = true
	}
	if env.Railway {
		env.Production = true
	}
	return env
}

// Get returns the value of name from the process environment ("" when unset).
func Get(name string) string { return os.Getenv(name) }

// String returns name trimmed from the process environment.
func String(name string) string { return strings.TrimSpace(os.Getenv(name)) }

// Environ returns a copy of strings representing the process environment in
// "key=value" form.
func Environ() []string { return os.Environ() }

// EnabledIn reports whether name is set to a truthy value (1 or true, in
// lower, upper or title case) according to get.
func EnabledIn(get Lookup, name string) bool {
	v := get(name)
	return v == "1" || v == "true" || v == "TRUE" || v == "True"
}

// Enabled reports whether name is set to a truthy value (1 or true, any case).
func Enabled(name string) bool {
	return EnabledIn(os.Getenv, name)
}

// IsProduction reports whether the process is a production / Railway-hosted
// runtime (APP_ENV/GO_ENV/ENVIRONMENT = production|prod, or Railway env id set).
func IsProduction() bool {
	return Classify(os.Getenv).Production
}

// IsNamedProduction reports an environment that names itself production; see
// Environment.NamedProduction.
func IsNamedProduction() bool {
	return Classify(os.Getenv).NamedProduction
}

// IsRailway reports whether the process is running inside a Railway deployment.
func IsRailway() bool {
	return Classify(os.Getenv).Railway
}

// IsSingleUnit reports whether all runtime subsystems are deployed together in
// one single-unit container managed by productionServer.mjs (SINGLE_UNIT=true).
func IsSingleUnit() bool {
	return Classify(os.Getenv).SingleUnit
}

// IsDevelopment reports an explicit local/dev marker. Unset env does NOT count
// as development — staging/preview hosts must not inherit "dev unlock" defaults.
func IsDevelopment() bool {
	return Classify(os.Getenv).Development
}
