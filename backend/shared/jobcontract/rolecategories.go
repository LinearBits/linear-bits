package jobcontract

import (
	"slices"
	"sync"
)

// Jobs owns the IT role taxonomy its board serves. The host only needs to know
// which ids exist, to check the featured roles an operator picks in the Jobs
// site config.
var (
	roleCategoriesMu sync.RWMutex
	roleCategories   []string
)

// RegisterRoleCategories installs the role-category ids the Jobs board serves,
// in board order. Jobs registers them from init() beside its runtime provider.
func RegisterRoleCategories(ids []string) {
	roleCategoriesMu.Lock()
	roleCategories = slices.Clone(ids)
	roleCategoriesMu.Unlock()
}

// RoleCategories returns the registered ids; none when Jobs is not compiled in.
func RoleCategories() []string {
	roleCategoriesMu.RLock()
	defer roleCategoriesMu.RUnlock()
	return slices.Clone(roleCategories)
}

// IsRoleCategory reports whether id is a registered role category, spelled
// exactly as the board serves it.
func IsRoleCategory(id string) bool {
	roleCategoriesMu.RLock()
	defer roleCategoriesMu.RUnlock()
	return slices.Contains(roleCategories, id)
}
