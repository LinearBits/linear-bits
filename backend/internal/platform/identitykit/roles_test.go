package identitykit

import (
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"testing"
)

func TestResolvedAdminRole(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name string
		p    Profile
		want string
	}{
		{"explicit owner", Profile{AdminRole: "owner"}, "owner"},
		{"explicit admin", Profile{AdminRole: "admin"}, "admin"},
		{"explicit editor", Profile{AdminRole: "editor"}, "editor"},
		{"legacy is_admin", Profile{IsAdmin: true}, "admin"},
		{"unrecognised role falls back to is_admin", Profile{AdminRole: "superuser", IsAdmin: true}, "admin"},
		{"unrecognised role without is_admin is nothing", Profile{AdminRole: "superuser"}, ""},
		{"none", Profile{}, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := tc.p.ResolvedAdminRole(); got != tc.want {
				t.Fatalf("ResolvedAdminRole() = %q, want %q", got, tc.want)
			}
		})
	}
}

// Every active platform staff role (owner, admin, support, editor) receives
// full product entitlements without being prompted for a paid plan, while
// admin/operator routes remain strictly gated by their role and module grants.
func TestHasStaffEntitlements(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name string
		p    *Profile
		want bool
	}{
		{"owner", &Profile{AdminRole: "owner", IsAdmin: true}, true},
		{"admin after migration 335", &Profile{AdminRole: "admin"}, true},
		{"admin with no grants", &Profile{AdminRole: "admin", AdminModules: map[string]string{}}, true},
		{"legacy is_admin", &Profile{IsAdmin: true}, true},
		{"support", &Profile{AdminRole: "support"}, true},
		{"editor", &Profile{AdminRole: "editor"}, true},
		{"suspended staff", &Profile{AdminRole: "admin", AccountStatus: "suspended"}, false},
		{"learner", &Profile{}, false},
		{"nil", nil, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := tc.p.HasStaffEntitlements(); got != tc.want {
				t.Fatalf("HasStaffEntitlements() = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestOwnerReachesEveryModuleWithoutGrants(t *testing.T) {
	t.Parallel()
	owner := &Profile{AdminRole: RoleOwner}
	if !owner.IsPlatformOwner() {
		t.Fatal("owner should be the platform owner")
	}
	for _, id := range AdminModuleIDs {
		if !owner.CanViewModule(id) || !owner.CanManageModule(id) {
			t.Fatalf("owner should reach %q without any grant", id)
		}
	}
}

// The whole point of the grid: an `admin` starts with nothing and receives
// exactly what an owner ticked.
func TestAdminWithoutGrantsReachesNothing(t *testing.T) {
	t.Parallel()
	staff := &Profile{AdminRole: RoleAdmin}
	if !staff.HasAdminPanelAccess() {
		t.Fatal("a grant-less admin must still open the console to be told it is empty")
	}
	if staff.IsPlatformOwner() {
		t.Fatal("admin is not the owner tier")
	}
	for _, id := range AdminModuleIDs {
		if staff.CanViewModule(id) {
			t.Fatalf("admin without grants should not reach %q", id)
		}
	}
}

func TestAdminGrantsAreScopedAndLevelled(t *testing.T) {
	t.Parallel()
	staff := &Profile{AdminRole: RoleAdmin, AdminModules: map[string]string{
		ModuleContent: GrantManage,
		ModuleFlags:   GrantView,
	}}

	if !staff.CanViewModule(ModuleContent) || !staff.CanManageModule(ModuleContent) {
		t.Fatal("a manage grant should allow both reading and writing")
	}
	if !staff.CanViewModule(ModuleFlags) {
		t.Fatal("a view grant should allow reading")
	}
	if staff.CanManageModule(ModuleFlags) {
		t.Fatal("a view grant must not allow writing")
	}
	// The separation the old resource model could not express: Flags and
	// Database shared one `config`/`data` bucket, so this was ungrantable.
	if staff.CanBrowseDatabase() || staff.CanWriteDatabase() {
		t.Fatal("an ungranted module must stay closed")
	}
	if staff.CanManageUsers() || staff.CanManageBilling() {
		t.Fatal("restricted modules must not come along with content")
	}
	if !staff.CanEditContent() || !staff.CanDeleteContent() {
		t.Fatal("content manage should carry the content predicates")
	}
	if staff.CanManageSiteConfig() {
		t.Fatal("flags view must not unlock site config: they are separate modules")
	}
}

func TestUnknownModulesAndLevelsAreNotGrants(t *testing.T) {
	t.Parallel()
	staff := &Profile{AdminRole: RoleAdmin, AdminModules: map[string]string{
		"database ": GrantManage, // trailing space — not a module id
		ModuleUsers: "admin",     // not a level
	}}
	if staff.CanViewModule(ModuleDatabase) || staff.CanViewModule(ModuleUsers) {
		t.Fatal("a malformed grant must not open a module")
	}
	if got := NormalizeModuleGrants(staff.AdminModules); len(got) != 0 {
		t.Fatalf("NormalizeModuleGrants kept junk: %v", got)
	}
}

func TestCanManageUsers(t *testing.T) {
	t.Parallel()
	if !(&Profile{AdminRole: "support"}).CanManageUsers() {
		t.Fatal("support should manage users")
	}
	if (&Profile{AdminRole: "editor"}).CanManageUsers() {
		t.Fatal("editor should not manage users")
	}
}

// TestLegacySupportReach pins the `support` role to the exact modules the
// shared catalog's legacy resource table gives it (users, feedback, community
// via the `feedback` resource, and billing read-only), so the Go switch and
// ADMIN_PERMISSIONS in packages/shared/src/permissions.ts cannot drift apart
// silently in either direction.
func TestLegacySupportReach(t *testing.T) {
	t.Parallel()
	support := &Profile{AdminRole: RoleSupport}
	want := map[string]string{
		ModuleUsers:     GrantManage,
		ModuleFeedback:  GrantManage,
		ModuleCommunity: GrantManage,
	}
	for _, id := range AdminModuleIDs {
		level := want[id]
		if got := support.CanViewModule(id); got != (level != "") {
			t.Errorf("support view %q = %v, want %v", id, got, level != "")
		}
		if got := support.CanManageModule(id); got != (level == GrantManage) {
			t.Errorf("support manage %q = %v, want %v", id, got, level == GrantManage)
		}
	}
	for id := range want {
		if !adminModuleSet[id] {
			t.Errorf("pinned module %q is not a grantable module", id)
		}
	}
}

func TestCanManageBilling(t *testing.T) {
	t.Parallel()
	if !(&Profile{AdminRole: "owner"}).CanManageBilling() {
		t.Fatal("owner should manage billing")
	}
	if (&Profile{AdminRole: "support"}).CanManageBilling() {
		t.Fatal("support must not override billing/comp plans")
	}
	if (&Profile{AdminRole: "support"}).CanViewBilling() {
		t.Fatal("support must not see revenue")
	}
}

func TestFinanceAndDatabaseStayOwnerOnly(t *testing.T) {
	t.Parallel()
	admin := &Profile{AdminRole: RoleAdmin, AdminModules: map[string]string{
		ModuleBilling: GrantManage, ModuleBillingCatalog: GrantManage, ModuleDatabase: GrantManage,
	}}
	for _, id := range []string{ModuleBilling, ModuleBillingCatalog, ModuleDatabase} {
		if admin.CanViewModule(id) || admin.CanManageModule(id) || IsDelegableAdminModuleID(id) {
			t.Fatalf("%s must be reserved for the platform owner", id)
		}
		if !(&Profile{AdminRole: RoleOwner}).CanViewModule(id) {
			t.Fatalf("owner cannot view %s", id)
		}
	}
}

func TestContentPermissions(t *testing.T) {
	t.Parallel()
	owner := &Profile{AdminRole: "owner"}
	editor := &Profile{AdminRole: "editor"}
	support := &Profile{AdminRole: "support"}

	if !owner.CanEditContent() || !owner.CanDeleteContent() {
		t.Fatal("owner should edit and delete content")
	}
	if !editor.CanEditContent() {
		t.Fatal("editor should edit content")
	}
	if editor.CanDeleteContent() {
		t.Fatal("editor should not delete content")
	}
	if support.CanEditContent() || support.CanDeleteContent() {
		t.Fatal("support should not mutate content")
	}
}

func TestPagePermissions(t *testing.T) {
	t.Parallel()
	owner := &Profile{AdminRole: "owner"}
	editor := &Profile{AdminRole: "editor"}
	support := &Profile{AdminRole: "support"}

	if !owner.CanManagePages() || !owner.CanDeletePages() {
		t.Fatal("owner should manage and delete pages")
	}
	if !editor.CanManagePages() {
		t.Fatal("editor should manage pages")
	}
	if editor.CanDeletePages() {
		t.Fatal("editor should not delete pages")
	}
	if support.CanManagePages() || support.CanDeletePages() {
		t.Fatal("support should not manage pages")
	}
}

func TestERPPlatformModuleGrantIsDelegableAndSeparated(t *testing.T) {
	t.Parallel()
	if !IsDelegableAdminModuleID(ModuleERPPlatform) {
		t.Fatal("ModuleERPPlatform should be delegable to staff admins via Admin Access")
	}
	grantless := &Profile{AdminRole: RoleAdmin}
	if grantless.CanViewERPPlatform() || grantless.CanManageERPPlatform() {
		t.Fatal("admin without explicit grant must not reach ERP platform ops")
	}
	viewer := &Profile{AdminRole: RoleAdmin, AdminModules: map[string]string{ModuleERPPlatform: GrantView}}
	if !viewer.CanViewERPPlatform() || viewer.CanManageERPPlatform() {
		t.Fatal("erp-platform view grant must allow viewing but not managing")
	}
	manager := &Profile{AdminRole: RoleAdmin, AdminModules: map[string]string{ModuleERPPlatform: GrantManage}}
	if !manager.CanViewERPPlatform() || !manager.CanManageERPPlatform() {
		t.Fatal("erp-platform manage grant must allow both viewing and managing")
	}
}

func TestViewOnlyDelegableModulesStayReadOnlyForAdmins(t *testing.T) {
	t.Parallel()
	for _, id := range []string{ModuleAudit, ModuleDocs, ModuleML} {
		if !IsDelegableAdminModuleID(id) || !IsViewOnlyAdminModuleID(id) {
			t.Fatalf("%s must be delegable and view-only", id)
		}
		// Even a stale manage grant in DB never elevates a view-only module.
		staff := &Profile{AdminRole: RoleAdmin, AdminModules: map[string]string{id: GrantManage}}
		if !staff.CanViewModule(id) {
			t.Fatalf("admin granted %s should view it", id)
		}
		if staff.CanManageModule(id) {
			t.Fatalf("admin must not manage view-only module %s", id)
		}
		owner := &Profile{AdminRole: RoleOwner}
		if !owner.CanViewModule(id) || !owner.CanManageModule(id) {
			t.Fatalf("owner should still reach %s", id)
		}
	}
}

func TestAdminEmailAllowed(t *testing.T) {
	t.Parallel()
	domains := NormalizeAdminEmailDomains([]string{"@LinearBits.com ", "linearbits.com", "nope"})
	if len(domains) != 1 || domains[0] != "linearbits.com" {
		t.Fatalf("NormalizeAdminEmailDomains = %v, want [linearbits.com]", domains)
	}
	cases := []struct {
		email string
		want  bool
	}{
		{"owner@linearbits.com", true},
		{"Owner@LinearBits.com", true},
		// A subdomain is a different mail domain; allowing the parent is not a
		// claim about every host beneath it.
		{"attacker@mail.linearbits.com", false},
		{"attacker@linearbits.com.evil.io", false},
		{"attacker@evil.io", false},
		{"linearbits.com", false},
		{"", false},
		{"trailing@", false},
	}
	for _, tc := range cases {
		if got := AdminEmailAllowed(tc.email, domains); got != tc.want {
			t.Errorf("AdminEmailAllowed(%q) = %v, want %v", tc.email, got, tc.want)
		}
	}
	// Fails closed: an empty list admits nobody rather than everybody.
	if AdminEmailAllowed("owner@linearbits.com", nil) {
		t.Fatal("an empty allow-list must deny")
	}
}

func sharedPermissionsPath() string {
	candidates := []string{"adminModuleCatalog.ts", "permissions.ts"}
	if root := strings.TrimSpace(os.Getenv("LINEAR_PAD_ROOT")); root != "" {
		for _, name := range candidates {
			p := filepath.Join(root, "packages", "shared", "src", name)
			if fileExists(p) {
				return p
			}
		}
	}
	_, file, _, ok := runtime.Caller(0)
	if !ok {
		return ""
	}
	dir := filepath.Dir(file)
	for i := 0; i < 10; i++ {
		for _, name := range candidates {
			here := filepath.Join(dir, "packages", "shared", "src", name)
			if fileExists(here) {
				return here
			}
			sib := filepath.Join(dir, "linear-pad", "packages", "shared", "src", name)
			if fileExists(sib) {
				return sib
			}
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return ""
}

func fileExists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

func catalogModuleIDs(src string) []string {
	i := strings.Index(src, "export type AdminModuleId")
	if i < 0 {
		return nil
	}
	rest := src[i:]
	end := strings.Index(rest, ";")
	if end < 0 {
		return nil
	}
	re := regexp.MustCompile(`'([a-z][a-z0-9-]*)'`)
	matches := re.FindAllStringSubmatch(rest[:end], -1)
	out := make([]string, 0, len(matches))
	for _, m := range matches {
		out = append(out, m[1])
	}
	return out
}

// TestAdminModuleIDsMatchSharedCatalog keeps the Go grant list equal to
// ADMIN_MODULE_CATALOG in linear-pad. Skips when the sibling checkout is
// missing; set LINEAR_PAD_ROOT to force the check in a detached layout.
func TestAdminModuleIDsMatchSharedCatalog(t *testing.T) {
	t.Parallel()
	path := sharedPermissionsPath()
	if path == "" {
		t.Skip("sibling linear-pad checkout not found; set LINEAR_PAD_ROOT to enforce")
	}
	src, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	catalog := catalogModuleIDs(string(src))
	if len(catalog) == 0 {
		t.Fatalf("no AdminModuleId literals in %s", path)
	}
	want := make(map[string]bool, len(catalog))
	for _, id := range catalog {
		if want[id] {
			t.Fatalf("duplicate catalog id %q", id)
		}
		want[id] = true
	}
	got := make(map[string]bool, len(AdminModuleIDs))
	for _, id := range AdminModuleIDs {
		if !want[id] {
			t.Fatalf("AdminModuleIDs has %q, which is not in ADMIN_MODULE_CATALOG", id)
		}
		got[id] = true
	}
	for id := range want {
		if !got[id] {
			t.Fatalf("ADMIN_MODULE_CATALOG has %q, which is missing from AdminModuleIDs", id)
		}
	}
}
