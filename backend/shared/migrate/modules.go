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

// CoreModules returns the canonical schema modules owned by isolated Core Platform.
func CoreModules() []string {
	return []string{"base", "identity", "platform", "billing", "collab", "video"}
}

// LearnModules returns the canonical schema modules owned by isolated Linear Learn,
// including registered Learn extensions (for example study_journal).
func LearnModules() []string {
	out := []string{"base", "learn"}
	if IsRegisteredModule("study_journal") {
		out = append(out, "study_journal")
	}
	return out
}

// ERPModules returns the canonical schema modules owned by isolated Linear ERP.
func ERPModules() []string {
	return []string{"base", "erp"}
}

// JobsModules returns the canonical schema modules owned by isolated Linear Jobs.
func JobsModules() []string {
	return []string{"base", "jobs"}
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
// "core", "learn", "erp", "jobs", or comma-separated module names) into
// canonical apply order, always ensuring "base" is included.
func ParseModules(spec string) ([]string, error) {
	trimmed := strings.TrimSpace(strings.ToLower(spec))
	switch trimmed {
	case "", "all":
		return AllModules(), nil
	case "shop":
		return ShopModules(), nil
	case "core":
		return CoreModules(), nil
	case "learn":
		return LearnModules(), nil
	case "erp":
		return ERPModules(), nil
	case "jobs":
		return JobsModules(), nil
	}
	wanted := map[string]bool{"base": true}
	for _, raw := range strings.Split(trimmed, ",") {
		mod := strings.TrimSpace(raw)
		if mod == "" {
			continue
		}
		if mod == "core" {
			for _, coreMod := range CoreModules() {
				wanted[coreMod] = true
			}
			continue
		}
		if !slices.Contains(ModuleOrder, mod) && !IsRegisteredModule(mod) {
			return nil, fmt.Errorf("unknown migration module %q (allowed: %s, all, shop, core)", mod, strings.Join(ModuleOrder, ", "))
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
