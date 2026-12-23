package config

import (
	"fmt"
	"os"
	"strings"

	sharedconfig "github.com/LinearBits/linear-bits/shared/config"
)

// Lookup returns the value of one variable, "" when unset. Load uses
// os.Getenv; tests pass a map's lookup to LoadFrom.
type Lookup = sharedconfig.Lookup

// Environment is the deployment classification Load records once at boot.
type Environment struct {
	sharedconfig.Environment
	// AppEnv is APP_ENV as set, trimmed ("" when unset).
	AppEnv string
	// RailwayServiceName and RailwayEnvironmentName name the Railway service
	// and environment in boot refusals ("" off Railway).
	RailwayServiceName     string
	RailwayEnvironmentName string
}

func loadEnvironment(get Lookup) Environment {
	return Environment{
		Environment:            sharedconfig.Classify(get),
		AppEnv:                 strings.TrimSpace(get("APP_ENV")),
		RailwayServiceName:     strings.TrimSpace(get("RAILWAY_SERVICE_NAME")),
		RailwayEnvironmentName: strings.TrimSpace(get("RAILWAY_ENVIRONMENT_NAME")),
	}
}

// Location names where this process runs, for messages that tell an operator
// which service to fix.
func (e Environment) Location() string {
	switch {
	case e.RailwayServiceName != "" && e.RailwayEnvironmentName != "":
		return fmt.Sprintf("Railway service %q, environment %q", e.RailwayServiceName, e.RailwayEnvironmentName)
	case e.RailwayServiceName != "":
		return fmt.Sprintf("Railway service %q", e.RailwayServiceName)
	case e.RailwayEnvironmentName != "":
		return fmt.Sprintf("Railway environment %q", e.RailwayEnvironmentName)
	}
	return "this production runtime"
}

// The functions below classify the process environment as it is now. Code
// that holds a Config should read cfg.Env instead; these serve packages the
// boot Config does not reach yet.

// IsProduction: APP_ENV, GO_ENV or ENVIRONMENT is production or prod, or the
// process runs on Railway.
func IsProduction() bool { return sharedconfig.IsProduction() }

// IsNamedProduction: an environment that names itself production, which
// Railway's development environment does not.
func IsNamedProduction() bool { return sharedconfig.IsNamedProduction() }

// IsDevelopment: an explicit development marker; unset is not development.
func IsDevelopment() bool { return sharedconfig.IsDevelopment() }

// IsRailway: the process runs inside a Railway deployment.
func IsRailway() bool { return sharedconfig.IsRailway() }

// IsSingleUnit: productionServer.mjs supervises every subsystem in one
// container (SINGLE_UNIT=true).
func IsSingleUnit() bool { return sharedconfig.IsSingleUnit() }

// Enabled reports name set to 1 or true (lower, upper or title case).
func Enabled(name string) bool { return sharedconfig.Enabled(name) }

// Environ returns a copy of strings representing the process environment in
// "key=value" form.
func Environ() []string { return sharedconfig.Environ() }

// IsReferenceDeployment reports whether this process is the reference
// linearbits.com deployment. Set REFERENCE_DEPLOYMENT=true|false to override
// the APP_URL check explicitly on custom domains or preview hosts.
func IsReferenceDeployment() bool {
	switch strings.ToLower(strings.TrimSpace(processEnv("REFERENCE_DEPLOYMENT"))) {
	case "1", "true", "yes":
		return true
	case "0", "false", "no":
		return false
	}
	return strings.TrimRight(LoadOrigins().AppURL, "/") == "https://linearbits.com"
}

// processEnv is the process environment as a Lookup.
func processEnv(name string) string { return os.Getenv(name) }

// processLookup is os.LookupEnv for section loaders in this package.
func processLookup(name string) (string, bool) { return os.LookupEnv(name) }
