package identitykit

import (
	"net/mail"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Admin roles, most privileged first.
//
// `owner` is the platform admin: the tier that grants and revokes admin access,
// and the only one that may edit roles, module grants, or the allowed-domain
// list. `admin` used to mean "everything"; it now means "exactly the modules an
// owner ticked in the access grid". `support` and `editor` are unchanged legacy
// roles with fixed permission sets that never consult grants.
const (
	RoleOwner          = "owner"
	RoleAdmin          = "admin"
	RoleSupport        = "support"
	RoleEditor         = "editor"
	PlatformAdminEmail = "admin@linearbits.com"
)

func ConfiguredPlatformAdminEmail() string {
	email := config.LoadPlatformAdmin().Email
	if !AdminEmailAllowed(email, PlatformAdminEmailDomains()) {
		return ""
	}
	parsed, err := mail.ParseAddress(email)
	if err != nil || parsed.Address != email {
		return ""
	}
	return email
}

// Admin module ids. These mirror ADMIN_MODULE_CATALOG in
// packages/shared/src/permissions.ts — the console renders the grid from that
// list, and these constants decide what the grid's ticks actually unlock. The
// two lists are kept in step by TestAdminModuleIDsMatchSharedCatalog here
// and packages/shared/src/permissions.crossrepo.test.ts in linear-pad.
const (
	ModuleContent        = "content"
	ModulePages          = "pages"
	ModuleInterview      = "interview"
	ModuleFeedback       = "feedback"
	ModuleUsers          = "users"
	ModuleBilling        = "billing"
	ModuleBillingCatalog = "billing-catalog"
	ModuleDatabase       = "database"
	ModuleConfig         = "config"
	ModuleFlags          = "flags"
	ModuleTemplates      = "templates"
	ModuleCommunity      = "community"
	ModuleAnalytics      = "analytics"
	ModuleERPPlatform    = "erp-platform"
	ModuleAudit          = "audit"
	ModuleDocs           = "docs"
	ModuleML             = "ml"
)

// GrantView allows opening a module and reading it; GrantManage adds writes.
// `manage` implies `view`, which is why one level is stored per module rather
// than a pair of booleans: "can edit but cannot see" is not a state anyone
// should be able to save.
const (
	GrantView   = "view"
	GrantManage = "manage"
)

// AdminModuleIDs is the full set of grantable modules.
var AdminModuleIDs = []string{
	ModuleContent, ModulePages, ModuleInterview, ModuleFeedback,
	ModuleUsers, ModuleBilling, ModuleBillingCatalog, ModuleDatabase,
	ModuleConfig, ModuleFlags, ModuleTemplates, ModuleCommunity,
	ModuleAnalytics, ModuleERPPlatform, ModuleAudit, ModuleDocs, ModuleML,
}

func IsDelegableAdminModuleID(id string) bool {
	return IsAdminModuleID(id) && id != ModuleBilling && id != ModuleBillingCatalog && id != ModuleDatabase
}

// IsViewOnlyAdminModuleID reports modules that expose read/inspection tools
// only and therefore accept `view` grants (never `manage`) for delegated admins.
func IsViewOnlyAdminModuleID(id string) bool {
	switch id {
	case ModuleAudit, ModuleDocs, ModuleML:
		return true
	default:
		return false
	}
}

var adminModuleSet = func() map[string]bool {
	m := make(map[string]bool, len(AdminModuleIDs))
	for _, id := range AdminModuleIDs {
		m[id] = true
	}
	return m
}()

// IsAdminModuleID reports whether id names a grantable console module.
func IsAdminModuleID(id string) bool { return adminModuleSet[id] }

// NormalizeModuleGrants drops unknown module ids and unknown levels. Grants
// arrive from JSONB and from an operator-authored form, so neither the database
// nor the request body is a safe basis for an access decision on its own.
func NormalizeModuleGrants(in map[string]string) map[string]string {
	if len(in) == 0 {
		return map[string]string{}
	}
	out := make(map[string]string, len(in))
	for id, level := range in {
		if !adminModuleSet[id] {
			continue
		}
		switch level {
		case GrantView, GrantManage:
			out[id] = level
		}
	}
	return out
}

// ResolvedAdminRole returns the effective admin panel role for a profile.
func (p *Profile) ResolvedAdminRole() string {
	if p == nil {
		return ""
	}
	switch p.AdminRole {
	case RoleOwner, RoleAdmin, RoleSupport, RoleEditor:
		return p.AdminRole
	}
	// An unexpected legacy flag cannot confer owner access. Migration 335
	// converts the verified platform account to an explicit owner role and
	// converts every other legacy full-access account to a grant-limited admin.
	if p.IsAdmin {
		return RoleAdmin
	}
	return ""
}

// IsAdminTier reports whether the profile is the platform owner or an admin.
// Legacy `support` and `editor` reach the console, never this tier.
func (p *Profile) IsAdminTier() bool {
	switch p.ResolvedAdminRole() {
	case RoleOwner, RoleAdmin:
		return true
	}
	return false
}

// HasStaffEntitlements reports whether every paid feature comes with the
// account: every active platform staff member (owner, admin, support, editor)
// receives full product entitlements without being prompted for a paid plan,
// while admin/operator actions stay strictly gated by their role and grants.
func (p *Profile) HasStaffEntitlements() bool {
	return p != nil && !p.IsSuspended() && (p.IsAdmin || p.HasAdminPanelAccess())
}

// IsPlatformOwner reports whether the profile may administer admin access
// itself: roles, module grants, and the allowed email domains.
func (p *Profile) IsPlatformOwner() bool {
	return p.ResolvedAdminRole() == RoleOwner
}

// CanAccessModule is the single access question every admin route asks.
//
// The owner tier short-circuits: the tier that hands out grants must not be
// lockable out by them, since revoking your own last grant would leave no
// in-product way back.
func (p *Profile) CanAccessModule(moduleID, level string) bool {
	if p == nil || !adminModuleSet[moduleID] {
		return false
	}
	// Revenue, pricing, and raw database access are never delegable. Database
	// Explorer can read billing tables even without the Revenue module.
	if moduleID == ModuleBilling || moduleID == ModuleBillingCatalog || moduleID == ModuleDatabase {
		return p.IsPlatformOwner()
	}
	switch p.ResolvedAdminRole() {
	case "":
		return false
	case RoleOwner:
		return true
	case RoleAdmin:
		granted := p.grantFor(moduleID)
		if granted == "" {
			return false
		}
		if level == GrantManage {
			if IsViewOnlyAdminModuleID(moduleID) {
				return false
			}
			return granted == GrantManage
		}
		return true
	default:
		// Legacy roles were never migrated into the grid, so they answer from
		// the fixed sets below rather than from an empty grant map.
		return p.legacyModuleAccess(moduleID, level)
	}
}

func (p *Profile) grantFor(moduleID string) string {
	if p == nil || p.AdminModules == nil {
		return ""
	}
	switch p.AdminModules[moduleID] {
	case GrantManage:
		return GrantManage
	case GrantView:
		return GrantView
	default:
		return ""
	}
}

// legacyModuleAccess maps `support` and `editor` onto the module axis with the
// exact reach they had before the grid existed.
func (p *Profile) legacyModuleAccess(moduleID, _ string) bool {
	switch p.ResolvedAdminRole() {
	case RoleSupport:
		switch moduleID {
		case ModuleUsers, ModuleFeedback:
			return true // read and triage, both were already allowed
		case ModuleCommunity:
			// Community rides on the `feedback` resource in the shared catalog,
			// which support may list, show and edit: it reads the thread and
			// removes or restores a comment, the same reach it has on feedback.
			return true
		}
		return false
	case RoleEditor:
		switch moduleID {
		case ModuleContent, ModulePages:
			return true
		}
		return false
	}
	return false
}

// CanViewModule / CanManageModule are the two call shapes handlers actually use.
func (p *Profile) CanViewModule(moduleID string) bool {
	return p.CanAccessModule(moduleID, GrantView)
}

func (p *Profile) CanManageModule(moduleID string) bool {
	return p.CanAccessModule(moduleID, GrantManage)
}

// HasAdminPanelAccess is true when the user may open the admin app at all.
//
// A granted `admin` with an empty grid resolves to a role but reaches no
// module. They still pass this check: the console has to let them in to tell
// them their access is empty, and every module route gates independently.
func (p *Profile) HasAdminPanelAccess() bool {
	return p.ResolvedAdminRole() != ""
}

// CanEditContent allows Content Studio writes.
func (p *Profile) CanEditContent() bool { return p.CanManageModule(ModuleContent) }

// CanDeleteContent keeps destructive Content Studio operations to operators who
// hold `manage` on content — editors retain authoring but not deletion.
func (p *Profile) CanDeleteContent() bool {
	if p.ResolvedAdminRole() == RoleEditor {
		return false
	}
	return p.CanManageModule(ModuleContent)
}

// CanManageJobSources allows Job Sources admin.
func (p *Profile) CanManageJobSources() bool { return p.CanManageModule(ModuleConfig) }

// CanManageUsers allows user list/detail in admin.
func (p *Profile) CanManageUsers() bool { return p.CanViewModule(ModuleUsers) }

// CanEditUsers allows routine account changes such as rename and suspension.
func (p *Profile) CanEditUsers() bool { return p.CanManageModule(ModuleUsers) }

// CanManageBilling allows billing overrides: refunds, comps, period ends.
func (p *Profile) CanManageBilling() bool { return p.CanManageModule(ModuleBilling) }

// CanViewBilling allows revenue metrics and a user's subscription state.
func (p *Profile) CanViewBilling() bool { return p.CanViewModule(ModuleBilling) }

// CanManageBillingCatalog allows plan and credit-pack price changes. Split from
// CanManageBilling so "may refund a customer" and "may reprice the product" can
// be granted separately.
func (p *Profile) CanManageBillingCatalog() bool {
	return p.CanManageModule(ModuleBillingCatalog)
}

// CanViewBillingCatalog allows reading the plan / entitlement catalog.
func (p *Profile) CanViewBillingCatalog() bool {
	return p.CanViewModule(ModuleBillingCatalog)
}

// CanViewFeatureFlags allows reading which features are on.
func (p *Profile) CanViewFeatureFlags() bool { return p.CanViewModule(ModuleFlags) }

// CanViewTemplates allows previewing transactional mail templates.
func (p *Profile) CanViewTemplates() bool { return p.CanViewModule(ModuleTemplates) }

// CanManageFeedback allows the product feedback inbox. Submissions carry
// reporter contact details, so it follows the user-record boundary rather than
// the wider panel-access check.
func (p *Profile) CanManageFeedback() bool { return p.CanViewModule(ModuleFeedback) }

// CanDeleteFeedback destroys a reporter's record outright. Legacy `support`
// triages and edits feedback but never had deletion, so it is excluded here
// rather than silently widened by the module model's coarser view/manage split.
func (p *Profile) CanDeleteFeedback() bool {
	if p.ResolvedAdminRole() == RoleSupport {
		return false
	}
	return p.CanManageModule(ModuleFeedback)
}

// CanManageUserCredentials gates the credential trust panel — account security
// state, not profile fields. Legacy `support` holds users:edit but never had
// this surface, so the same exclusion applies.
func (p *Profile) CanManageUserCredentials() bool {
	if p.ResolvedAdminRole() == RoleSupport {
		return false
	}
	return p.CanManageModule(ModuleUsers)
}

// CanManageSiteConfig allows site config edits.
func (p *Profile) CanManageSiteConfig() bool { return p.CanManageModule(ModuleConfig) }

// CanManageFeatureFlags allows toggling features in production.
func (p *Profile) CanManageFeatureFlags() bool { return p.CanManageModule(ModuleFlags) }

// CanManageTemplates allows transactional mail template edits.
func (p *Profile) CanManageTemplates() bool { return p.CanManageModule(ModuleTemplates) }

// CanBrowseDatabase allows the raw table explorer.
func (p *Profile) CanBrowseDatabase() bool { return p.CanViewModule(ModuleDatabase) }

// CanWriteDatabase allows direct row writes from the explorer.
func (p *Profile) CanWriteDatabase() bool { return p.CanManageModule(ModuleDatabase) }

// CanViewAudit allows reading the operational audit log (owner, database
// browser, or delegated audit:view grant). Owner-only admin_access rows and
// ERP audit rows remain separately filtered by the audit handler.
func (p *Profile) CanViewAudit() bool {
	return p.CanViewModule(ModuleAudit) || p.CanBrowseDatabase()
}

// CanViewDocs allows reading the internal engineering handbook module.
func (p *Profile) CanViewDocs() bool { return p.CanViewModule(ModuleDocs) }

// CanViewML allows opening ML Lab and running non-customer model playground checks.
func (p *Profile) CanViewML() bool { return p.CanViewModule(ModuleML) }

// CanManageInterviewOps allows the interview session workbench.
func (p *Profile) CanManageInterviewOps() bool { return p.CanViewModule(ModuleInterview) }

// CanManagePages allows the pages module.
func (p *Profile) CanManagePages() bool { return p.CanViewModule(ModulePages) }

// CanEditPages allows page writes.
func (p *Profile) CanEditPages() bool { return p.CanManageModule(ModulePages) }

// CanDeletePages matches the frontend permission model: editors may create and
// edit pages, while destructive page removal stays with operators who are not
// the legacy editor role.
func (p *Profile) CanDeletePages() bool {
	if p.ResolvedAdminRole() == RoleEditor {
		return false
	}
	return p.CanManageModule(ModulePages)
}

// CanViewERPPlatform allows opening the unified ERP Platform Console screens.
func (p *Profile) CanViewERPPlatform() bool { return p.CanViewModule(ModuleERPPlatform) }

// CanManageERPPlatform allows mutating tenants, plans, and platform ops in ERP.
func (p *Profile) CanManageERPPlatform() bool { return p.CanManageModule(ModuleERPPlatform) }

// DefaultAdminEmailDomains is the fallback allow-list when site config carries
// none. It is not a permissive default — it is the company domain.
var DefaultAdminEmailDomains = []string{"linearbits.com"}

// PlatformAdminEmailDomains sets the deployment's staff-domain boundary.
func PlatformAdminEmailDomains() []string {
	domain := config.LoadPlatformAdmin().Domain
	if domain == "" {
		return DefaultAdminEmailDomains
	}
	return NormalizeAdminEmailDomains([]string{domain})
}

// NormalizeAdminEmailDomains lowercases, strips a leading '@', drops anything
// that is not host-shaped, and de-duplicates. A bare label ("linearbits") would
// match no address while reading as configured, so it is dropped.
func NormalizeAdminEmailDomains(in []string) []string {
	out := make([]string, 0, len(in))
	seen := map[string]bool{}
	for _, raw := range in {
		d := strings.ToLower(strings.TrimSpace(raw))
		d = strings.TrimLeft(d, "@")
		if d == "" || seen[d] || !hostShaped(d) {
			continue
		}
		seen[d] = true
		out = append(out, d)
	}
	return out
}

func hostShaped(d string) bool {
	if strings.Count(d, ".") < 1 {
		return false
	}
	for _, label := range strings.Split(d, ".") {
		if label == "" {
			return false
		}
		for _, r := range label {
			isAlnum := (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9')
			if !isAlnum && r != '-' {
				return false
			}
		}
	}
	return true
}

// AdminEmailAllowed reports whether an address may hold an admin role.
//
// Subdomains do not inherit: allowing `linearbits.com` admits
// `you@linearbits.com` and not `you@mail.linearbits.com`, because the entry is
// a claim about one mail domain rather than about every host someone can stand
// up beneath it.
//
// An empty allow-list denies everything. Failing open on a missing or botched
// config would turn a typo into "any address on the internet can be an admin".
func AdminEmailAllowed(email string, domains []string) bool {
	if len(domains) == 0 {
		return false
	}
	at := strings.LastIndex(email, "@")
	if at <= 0 || at == len(email)-1 {
		return false
	}
	domain := strings.ToLower(strings.TrimSpace(email[at+1:]))
	for _, allowed := range domains {
		if allowed == domain {
			return true
		}
	}
	return false
}
