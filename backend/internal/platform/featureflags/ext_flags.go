package featureflags

import (
	"fmt"
	"reflect"
	"regexp"
	"sort"
	"strings"
	"sync"
)

var extFlagKeyPattern = regexp.MustCompile(`^ext_[a-z0-9]+(?:_[a-z0-9]+)*$`)

type extFlagRegistry struct {
	mu   sync.RWMutex
	defs map[Key]Definition
}

var extFlags = extFlagRegistry{defs: map[Key]Definition{}}

// RegisterExtensionFlag registers a drop-in extension feature flag (`ext_*`) so
// backend modules, GET /api/config/site, and Admin → Platform → Extensions can
// evaluate and toggle it without editing core catalog_generated.go.
func RegisterExtensionFlag(def Definition) error {
	key := Key(strings.TrimSpace(string(def.Key)))
	if !extFlagKeyPattern.MatchString(string(key)) {
		return fmt.Errorf("featureflags: extension flag key %q must match ext_<lower_snake_case>", def.Key)
	}
	if _, coreConflict := definitionByKey[key]; coreConflict {
		return fmt.Errorf("featureflags: extension flag %q collides with core catalog", key)
	}
	normalized := Definition{
		Key:               key,
		Label:             strings.TrimSpace(def.Label),
		Description:       strings.TrimSpace(def.Description),
		DefaultEnabled:    def.DefaultEnabled,
		Dependencies:      append([]Key{}, def.Dependencies...),
		Group:             def.Group,
		App:               def.App,
		Enforcement:       def.Enforcement,
		Lifecycle:         def.Lifecycle,
		BuildAvailability: def.BuildAvailability,
		FailureMode:       def.FailureMode,
		Derived:           def.Derived,
	}
	if normalized.Label == "" {
		normalized.Label = string(key)
	}
	if normalized.Group == "" {
		normalized.Group = "external"
	}
	if normalized.App == "" {
		normalized.App = "learn"
	}
	if normalized.Enforcement == "" {
		normalized.Enforcement = EnforcementBoth
	}
	if normalized.Lifecycle == "" {
		normalized.Lifecycle = LifecycleExternal
	}
	if normalized.BuildAvailability == "" {
		normalized.BuildAvailability = "all"
	}
	if normalized.FailureMode == "" {
		normalized.FailureMode = FailClosed
	}

	extFlags.mu.Lock()
	defer extFlags.mu.Unlock()
	if existing, exists := extFlags.defs[key]; exists {
		if reflect.DeepEqual(existing, normalized) {
			return nil
		}
		return fmt.Errorf("featureflags: duplicate extension flag registration for %q", key)
	}
	extFlags.defs[key] = normalized
	return nil
}

// ValidateExtensionFlags reports an extension flag whose Dependencies name an
// unknown flag or form a cycle. Flags register from init() in any order, so
// this runs at startup, once every flag is in; a typo would otherwise leave a
// flag off forever with nothing saying why.
func ValidateExtensionFlags() error {
	defs := ExtensionDefinitions()
	byKey := make(map[Key]Definition, len(defs))
	for _, def := range defs {
		byKey[def.Key] = def
	}
	state := map[Key]int{} // 1 visiting, 2 done
	var visit func(def Definition, path []Key) error
	visit = func(def Definition, path []Key) error {
		switch state[def.Key] {
		case 2:
			return nil
		case 1:
			return fmt.Errorf("featureflags: extension flag dependencies form a cycle (%v → %s)", path, def.Key)
		}
		state[def.Key] = 1
		for _, dependency := range def.Dependencies {
			if dep, isExt := byKey[dependency]; isExt {
				if err := visit(dep, append(path, def.Key)); err != nil {
					return err
				}
			} else if _, isCore := DefinitionFor(dependency); !isCore {
				return fmt.Errorf("featureflags: extension flag %q depends on %q, which is not a registered flag", def.Key, dependency)
			}
		}
		state[def.Key] = 2
		return nil
	}
	for _, def := range defs {
		if err := visit(def, nil); err != nil {
			return err
		}
	}
	return nil
}

// MustRegisterExtensionFlag registers def or panics on invalid configuration.
func MustRegisterExtensionFlag(def Definition) {
	if err := RegisterExtensionFlag(def); err != nil {
		panic(err)
	}
}

// ExtensionDefinitionFor looks up a registered `ext_*` flag definition.
func ExtensionDefinitionFor(key Key) (Definition, bool) {
	extFlags.mu.RLock()
	defer extFlags.mu.RUnlock()
	def, ok := extFlags.defs[key]
	return cloneDefinition(def), ok
}

// AnyDefinitionFor resolves either a core catalog flag or a registered `ext_*` flag.
func AnyDefinitionFor(key Key) (Definition, bool) {
	if def, ok := DefinitionFor(key); ok {
		return def, true
	}
	return ExtensionDefinitionFor(key)
}

// ExtensionDefinitions returns all registered `ext_*` flag definitions in key order.
func ExtensionDefinitions() []Definition {
	extFlags.mu.RLock()
	defer extFlags.mu.RUnlock()
	if len(extFlags.defs) == 0 {
		return nil
	}
	keys := make([]string, 0, len(extFlags.defs))
	for k := range extFlags.defs {
		keys = append(keys, string(k))
	}
	sort.Strings(keys)
	out := make([]Definition, 0, len(keys))
	for _, k := range keys {
		out = append(out, cloneDefinition(extFlags.defs[Key(k)]))
	}
	return out
}
