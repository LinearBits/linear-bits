package migrate

import (
	"fmt"
	"slices"
	"strings"
)

// ModulesEnv names the environment variable that selects which schema modules
// are applied ("all" by default, "shop" for shop-install, or comma-separated).
const ModulesEnv = "MIGRATION_MODULES"

// ModuleOrder defines the canonical dependency order in which schema modules
// are applied. base must always run first.
var ModuleOrder = []string{
	"base",
	"identity",
	"platform",
	"billing",
	"learn",
	"collab",
	"video",
	"erp",
	"jobs",
}

// ShopModules returns the minimal module list needed by single-shop ERP installs.
func ShopModules() []string {
	return []string{"base", "identity", "platform", "erp"}
}

// AllModules returns all canonical schema modules in apply order, followed
// alphabetically by any extension modules registered via RegisterModuleFS.
func AllModules() []string {
	out := append([]string(nil), ModuleOrder...)
	for _, m := range RegisteredModuleFS() {
		if !slices.Contains(ModuleOrder, m.Module) {
			out = append(out, m.Module)
		}
	}
	return out
}

// ParseModules resolves a MIGRATION_MODULES specification ("", "all", "shop",
// or comma-separated module names) into canonical apply order, always ensuring
// "base" is included.
func ParseModules(spec string) ([]string, error) {
	trimmed := strings.TrimSpace(strings.ToLower(spec))
	if trimmed == "" || trimmed == "all" {
		return AllModules(), nil
	}
	if trimmed == "shop" {
		return ShopModules(), nil
	}
	wanted := map[string]bool{"base": true}
	for _, raw := range strings.Split(trimmed, ",") {
		mod := strings.TrimSpace(raw)
		if mod == "" {
			continue
		}
		if !slices.Contains(ModuleOrder, mod) && !IsRegisteredModule(mod) {
			return nil, fmt.Errorf("unknown migration module %q (allowed: %s, all, shop)", mod, strings.Join(ModuleOrder, ", "))
		}
		wanted[mod] = true
	}
	out := make([]string, 0, len(wanted))
	for _, mod := range AllModules() {
		if wanted[mod] {
			out = append(out, mod)
		}
	}
	return out, nil
}

func cutModule(version string) (mod, file string) {
	if i := strings.IndexByte(version, '/'); i >= 0 {
		return version[:i], version[i+1:]
	}
	return "", version
}

func moduleRank(mod string) int {
	if mod == "" {
		return -1
	}
	if idx := slices.Index(ModuleOrder, mod); idx >= 0 {
		return idx
	}
	return len(ModuleOrder)
}
