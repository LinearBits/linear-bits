package erpcontract

import "strings"

var administratorRoles = map[string]bool{
	"owner":          true,
	"tenant_admin":   true,
	"admin":          true,
	"company_admin":  true,
	"platform_admin": true,
}

// AdministersRole reports whether an ERP role administers what it is held on.
func AdministersRole(role string) bool {
	return administratorRoles[strings.ToLower(strings.TrimSpace(role))]
}

// workspaceAdministratorRoles administer a whole workspace, every company of
// it; company_admin administers only the company it is held on.
var workspaceAdministratorRoles = map[string]bool{
	"owner":          true,
	"tenant_admin":   true,
	"admin":          true,
	"platform_admin": true,
}

// AdministersWorkspace reports whether an ERP role administers every company
// of the workspace it is held in.
func AdministersWorkspace(role string) bool {
	return workspaceAdministratorRoles[strings.ToLower(strings.TrimSpace(role))]
}
