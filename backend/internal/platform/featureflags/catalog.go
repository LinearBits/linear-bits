// Package featureflags owns global release controls. These flags are distinct
// from billing entitlements: a release flag is an operator kill switch above
// any per-account entitlement check.
//
// The catalog itself is NOT written here. `catalog_generated.go` and
// `catalog.json` are generated from linear-learn's `src/lib/featureFlags.ts` by
// `npm run build-feature-flags`; this file holds only the types and the
// resolution helpers. Two hand-maintained copies drifted twice before the
// contract existed — see `contract_test.go`, which asserts the generated Go
// slice against the embedded JSON without needing the sibling checkout.
package featureflags

import (
	"context"
	"slices"
)

type Key string

// Enforcement records which side actually applies the gate. A `client` flag
// only decides what the UI paints; `server` and `client_server` flags are also
// checked by handlers here, so turning one off is a real capability change.
type Enforcement string

const (
	EnforcementClient Enforcement = "client"
	EnforcementServer Enforcement = "server"
	EnforcementBoth   Enforcement = "client_server"
)

type Lifecycle string

const (
	LifecycleGA          Lifecycle = "ga"
	LifecyclePreview     Lifecycle = "preview"
	LifecycleDevelopment Lifecycle = "development"
	LifecycleExternal    Lifecycle = "external"
)

// FailureMode decides what happens to a flag whose stored value cannot be read.
// `open` keeps a cosmetic surface up through an outage; `closed` takes down a
// surface that is unsafe or useless without the enforcement that is missing.
type FailureMode string

const (
	FailOpen   FailureMode = "open"
	FailClosed FailureMode = "closed"
)

type Definition struct {
	Key         Key    `json:"key"`
	Label       string `json:"label"`
	Description string `json:"description"`
	// DefaultEnabled is the shipped default. It must match the TS registry's
	// `defaultOn`; the generator is what guarantees that, and a mismatch is how
	// the sitemapped /learn/pattern-verse once went dark in production.
	DefaultEnabled bool `json:"defaultOn"`
	// Dependencies must all be effective for this flag to be. A list rather
	// than a single parent because route gates are sets: /learn/memory-rooms
	// needs learn AND memory_rooms.
	Dependencies      []Key       `json:"dependencies"`
	Group             string      `json:"group"`
	App               string      `json:"app"`
	Enforcement       Enforcement `json:"enforcement"`
	Lifecycle         Lifecycle   `json:"lifecycle"`
	BuildAvailability string      `json:"buildAvailability"`
	FailureMode       FailureMode `json:"failureMode"`
	// Derived flags are backed by a server capability (a configured secret, a
	// reachable runtime). An operator can only ever kill one, never force it on.
	Derived bool `json:"derived"`
}

var definitionByKey = func() map[Key]Definition {
	out := make(map[Key]Definition, len(definitions))
	for _, def := range definitions {
		out[def.Key] = def
	}
	return out
}()

func Catalog() []Definition {
	out := make([]Definition, len(definitions))
	for i, def := range definitions {
		out[i] = cloneDefinition(def)
	}
	return out
}

func cloneDefinition(def Definition) Definition {
	def.Dependencies = slices.Clone(def.Dependencies)
	return def
}

func DefinitionFor(key Key) (Definition, bool) {
	def, ok := definitionByKey[key]
	return cloneDefinition(def), ok
}

func defaultEffective(key Key) bool {
	return defaultEffectiveFrom(key, map[Key]bool{})
}

// defaultEffectiveFrom reads a flag's default through its dependencies. A
// dependency cycle reads as off rather than recursing forever; startup
// rejects one through ValidateExtensionFlags anyway.
func defaultEffectiveFrom(key Key, visiting map[Key]bool) bool {
	if visiting[key] {
		return false
	}
	def, ok := AnyDefinitionFor(key)
	if !ok || !def.DefaultEnabled {
		return false
	}
	visiting[key] = true
	defer delete(visiting, key)
	for _, dependency := range def.Dependencies {
		if !defaultEffectiveFrom(dependency, visiting) {
			return false
		}
	}
	return true
}

// Gate is the narrow dependency injected into feature-owning handlers.
type Gate interface {
	FeatureEnabled(context.Context, Key) bool
}

// Enabled keeps standalone handlers on catalog defaults while production uses
// Service. Default-off preview features therefore fail closed even if a caller
// forgets to inject a gate.
//
// Never guard a call to this with `if gate != nil` — that inverts the contract,
// skipping the release check on exactly the handlers whose gate was forgotten.
// Three run-attestation endpoints did, which made the kill switch on the one
// capability-backed, fail-closed, default-off flag the only one that could
// silently stop applying.
func Enabled(ctx context.Context, gate Gate, key Key) bool {
	var on bool
	if gate == nil {
		on = defaultEffective(key)
	} else {
		on = gate.FeatureEnabled(ctx, key)
	}
	if !on {
		noteClosed(ctx)
	}
	return on
}

// StaticGate is a focused-test gate. Missing keys use the catalog default.
type StaticGate map[Key]bool

func (g StaticGate) FeatureEnabled(_ context.Context, key Key) bool {
	if value, ok := g[key]; ok {
		return value
	}
	return defaultEffective(key)
}
