package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type listUsersFilter struct {
	Offset        int
	Limit         int
	Email         string
	PlanID        string
	Status        string
	AccountStatus string
	StaffFilter   *bool
	// Query matches email or display name, or one exact profile id.
	Query        string
	JoinedAfter  *time.Time
	JoinedBefore *time.Time
	// Sort is a key of userListSorts; Dir is asc or desc.
	Sort string
	Dir  string
}

// detachedWriteBudget bounds the work that records an effect already made
// outside the database (billing stopped at Stripe, an email sent). It runs past
// the request's cancellation so that record cannot be lost with the request.
const detachedWriteBudget = 60 * time.Second

func detachedWriteContext(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), detachedWriteBudget)
}

func sameProfileID(left, right string) bool {
	leftID, leftErr := database.ParseUUID(left)
	rightID, rightErr := database.ParseUUID(right)
	return leftErr == nil && rightErr == nil && leftID == rightID
}

func resolvesFullAdmin(isAdmin bool, adminRole string) bool {
	switch adminRole {
	case identitykit.RoleOwner, identitykit.RoleAdmin:
		return true
	case identitykit.RoleSupport, identitykit.RoleEditor:
		return false
	default:
		return isAdmin
	}
}

// AdminRole has no `omitempty`: the console-access panel needs to tell "this
// account holds no console role" (key present, value "") apart from a
// truncated or malformed response (key absent). Learn infra flaw audit item
// 193 — an admin_role dropped from the wire read the same as one cleared on
// purpose, and the console overwrote a real role with the resulting blank on
// the next save.
type adminUserDetail struct {
	identitykit.Profile
	AdminRole            string            `json:"admin_role"`
	AdminModules         map[string]string `json:"admin_modules"`
	SuspendedAt          *time.Time        `json:"suspended_at,omitempty"`
	SuspensionReason     string            `json:"suspension_reason,omitempty"`
	SuspendedByProfileID string            `json:"suspended_by_profile_id,omitempty"`
}

func adminDetail(p identitykit.Profile, role string) adminUserDetail {
	return adminUserDetail{
		Profile: p, AdminRole: role, AdminModules: identitykit.NormalizeModuleGrants(p.AdminModules), SuspendedAt: p.SuspendedAt,
		SuspensionReason: p.SuspensionReason, SuspendedByProfileID: p.SuspendedByProfileID,
	}
}

type PageRecord struct {
	ID        string          `json:"id"`
	Slug      string          `json:"slug"`
	Title     string          `json:"title"`
	Summary   string          `json:"summary"`
	Content   json.RawMessage `json:"content"`
	Published bool            `json:"published"`
	CreatedAt time.Time       `json:"created_at"`
	UpdatedAt time.Time       `json:"updated_at"`
}

type pageInput struct {
	Slug              string          `json:"slug"`
	Title             string          `json:"title"`
	Summary           string          `json:"summary"`
	Content           json.RawMessage `json:"content"`
	ExpectedUpdatedAt time.Time       `json:"-"`
}

func (h *Handler) listUsers(ctx context.Context, f listUsersFilter) ([]identitykit.Profile, int, error) {
	if h.h1.Profiles == nil {
		return nil, 0, errH1PortsUnavailable
	}
	whereSQL, args := buildListUsersWhere(f)
	if f.PlanID != "" || f.Status != "" {
		if h.h1.Billing == nil {
			return nil, 0, errH1PortsUnavailable
		}
		exclude, matchedIDs, err := h.h1.Billing.MatchUserIDsByBilling(ctx, f.PlanID, f.Status)
		if err != nil {
			return nil, 0, err
		}
		if !exclude && len(matchedIDs) == 0 {
			return []identitykit.Profile{}, 0, nil
		}
		if len(matchedIDs) > 0 {
			args = append(args, matchedIDs)
			if exclude {
				whereSQL += fmt.Sprintf(" AND NOT (u.id::text = any($%d::text[]))", len(args))
			} else {
				whereSQL += fmt.Sprintf(" AND u.id::text = any($%d::text[])", len(args))
			}
		}
	}
	orderBy := listUsersOrderBy(f)
	limit := f.Limit
	if limit <= 0 {
		limit = 50
	}
	return h.h1.Profiles.ListAdminUsers(ctx, whereSQL, orderBy, args, f.Offset, limit)
}

// likeContains is a LIKE pattern matching s anywhere, with s taken literally.
// An address such as john_doe@ is ordinary input here, and an unescaped `_` or
// `%` widened the search to every address with any character in that place.
func likeContains(s string) string {
	escaped := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
	return "%" + escaped + "%"
}

func (h *Handler) adminAccessForProfile(ctx context.Context, id string) (string, map[string]string, error) {
	if h.h1.Profiles == nil {
		return "", nil, errH1PortsUnavailable
	}
	role, raw, err := h.h1.Profiles.AdminAccessForProfile(ctx, id)
	if err != nil {
		return "", nil, err
	}
	var grants map[string]string
	if err := json.Unmarshal(raw, &grants); err != nil || grants == nil {
		return "", nil, fmt.Errorf("invalid admin module grants")
	}
	return role, identitykit.NormalizeModuleGrants(grants), nil
}

// userPatchError is a refusal patchUserWithAudit reports to the operator: the
// status it maps to and a curated message that is safe to show.
type userPatchError struct {
	status int
	msg    string
}

func (e *userPatchError) Error() string { return e.msg }

// Unwrap marks every curated refusal from resolveUserPatch as an explicit
// client-safe error so WriteClientErr surfaces the actionable policy reason
// (e.g. unverified email or disallowed domain) instead of a bare "forbidden".
func (e *userPatchError) Unwrap() error { return httputil.NewClientError(e.msg) }

func userPatchErrorf(status int, format string, args ...any) error {
	return &userPatchError{status: status, msg: fmt.Sprintf(format, args...)}
}

const (
	userPatchStatusBadRequest = 400
	userPatchStatusForbidden  = 403
	userPatchStatusNotFound   = 404
	userPatchStatusConflict   = 409
)

var errUserPatchNotFound = &userPatchError{status: userPatchStatusNotFound, msg: "not found"}

// promotionDomainError is the company-domain gate on a role change: nil when the
// change does not raise the account's tier or its address is on the allow-list.
// It is pure so the policy is testable without a database.
//
// An empty list admits nobody: it is the owner's way to freeze promotion, and
// AdminEmailAllowed already fails closed on it. Skipping the gate for an empty
// list would turn that freeze into "anyone may be promoted".
func promotionDomainError(currentRole, newRole, email string, allowedDomains []string) error {
	if adminRank(newRole) <= adminRank(currentRole) {
		return nil
	}
	if identitykit.AdminEmailAllowed(email, allowedDomains) {
		return nil
	}
	shown := email
	if shown == "" {
		shown = "this account has no email address"
	}
	if len(allowedDomains) == 0 {
		return userPatchErrorf(userPatchStatusForbidden,
			"%s is not an allowed admin domain: the allowed-domain list is empty, so no one can be given admin access",
			shown)
	}
	return userPatchErrorf(userPatchStatusForbidden,
		"%s is not an allowed admin domain: admin access is limited to %s",
		shown, strings.Join(allowedDomains, ", "))
}

func requestedAdminAccess(currentRole string, currentIsAdmin bool, role *string, isAdmin *bool) (string, bool) {
	if role != nil {
		next := strings.TrimSpace(strings.ToLower(*role))
		return next, next == identitykit.RoleOwner
	}
	if isAdmin != nil {
		if *isAdmin {
			return identitykit.RoleAdmin, false
		}
		return "", false
	}
	if currentRole != "" {
		return currentRole, currentRole == identitykit.RoleOwner
	}
	if currentIsAdmin {
		return identitykit.RoleAdmin, false
	}
	return currentRole, false
}

type userPatchTargetState struct {
	id          string
	isAdmin     bool
	role        string
	display     string
	isAnonymous bool
	status      string
	email       string
	// emailVerified is whether the address was ever proven: the company-domain
	// gate reads the domain, so an unproven address would pass it by spelling.
	emailVerified bool
	grants        map[string]string
}

type userPatchResolved struct {
	newDisplay    string
	newRole       string
	newIsAdmin    bool
	newGrants     map[string]string
	roleChanged   bool
	grantsChanged bool
}

func resolveUserPatch(
	actor *identitykit.Profile,
	current userPatchTargetState,
	isAdmin *bool,
	adminRole *string,
	adminModules *map[string]string,
	displayName *string,
	allowedDomains []string,
) (userPatchResolved, error) {
	if targetOutranksActor(actor, current.isAdmin, current.role) {
		return userPatchResolved{}, userPatchErrorf(userPatchStatusForbidden, "cannot modify an account with a higher admin role")
	}
	newDisplay := current.display
	if displayName != nil {
		newDisplay = identitykit.NormalizeDisplayName(*displayName)
		if newDisplay == "" {
			return userPatchResolved{}, userPatchErrorf(userPatchStatusBadRequest, "display name must not be empty")
		}
	}
	grantChange := adminRole != nil || isAdmin != nil || adminModules != nil
	if !grantChange {
		return userPatchResolved{
			newDisplay:    newDisplay,
			newRole:       current.role,
			newIsAdmin:    current.isAdmin,
			newGrants:     current.grants,
			roleChanged:   false,
			grantsChanged: false,
		}, nil
	}

	roleRequested := adminRole != nil || isAdmin != nil
	newRole, newIsAdmin := requestedAdminAccess(current.role, current.isAdmin, adminRole, isAdmin)
	switch newRole {
	case "", identitykit.RoleOwner, identitykit.RoleAdmin, identitykit.RoleSupport, identitykit.RoleEditor:
	default:
		return userPatchResolved{}, userPatchErrorf(userPatchStatusBadRequest, "invalid admin role")
	}
	if (newRole == identitykit.RoleSupport || newRole == identitykit.RoleEditor) && newRole != current.role {
		return userPatchResolved{}, userPatchErrorf(userPatchStatusBadRequest, "legacy admin roles cannot be assigned")
	}
	if newRole == identitykit.RoleOwner && current.role != identitykit.RoleOwner {
		return userPatchResolved{}, userPatchErrorf(userPatchStatusForbidden, "the platform owner role cannot be granted")
	}
	if current.role == identitykit.RoleOwner && newRole != identitykit.RoleOwner {
		return userPatchResolved{}, userPatchErrorf(userPatchStatusConflict, "the platform owner role cannot be removed")
	}

	newGrants := current.grants
	if adminModules != nil {
		newGrants = identitykit.NormalizeModuleGrants(*adminModules)
		// A tick the server does not recognise is a console/API version skew,
		// and silently dropping it would show the operator a saved grid that
		// grants less than it displays.
		if len(newGrants) != len(*adminModules) {
			return userPatchResolved{}, userPatchErrorf(userPatchStatusBadRequest, "invalid module grant: unknown module or level")
		}
		for id, level := range newGrants {
			if !identitykit.IsDelegableAdminModuleID(id) {
				return userPatchResolved{}, userPatchErrorf(userPatchStatusForbidden, "the %s module is reserved for the platform owner", id)
			}
			if identitykit.IsViewOnlyAdminModuleID(id) && level == identitykit.GrantManage {
				return userPatchResolved{}, userPatchErrorf(userPatchStatusBadRequest, "the %s module only supports view access", id)
			}
		}
	}
	// Grants only mean anything for `admin`. Carrying a stale grid on a
	// demoted account would silently restore that reach if they were ever
	// promoted back, so the demotion clears it.
	if newRole != identitykit.RoleAdmin {
		newGrants = map[string]string{}
	} else {
		for id := range newGrants {
			if !identitykit.IsDelegableAdminModuleID(id) {
				delete(newGrants, id)
			}
		}
	}

	wasFullAdmin := resolvesFullAdmin(current.isAdmin, current.role)
	isFullAdmin := resolvesFullAdmin(newIsAdmin, newRole)
	if current.isAnonymous && newRole != "" {
		return userPatchResolved{}, userPatchErrorf(userPatchStatusBadRequest, "invalid admin role: anonymous profiles cannot receive admin access")
	}
	// The company-domain gate, applied only when the change *raises* someone's
	// tier. An address that has lost eligibility — the domain list was edited,
	// or the account was always an exception — must still be demotable, and a
	// gate that fired on any role change would strand the exact account you
	// most want to move down: an off-domain admin could be removed outright but
	// never stepped back to support.
	if roleRequested {
		if err := promotionDomainError(current.role, newRole, current.email, allowedDomains); err != nil {
			return userPatchResolved{}, err
		}
		if adminRank(newRole) > adminRank(current.role) && !current.emailVerified {
			return userPatchResolved{}, userPatchErrorf(userPatchStatusForbidden,
				"%s has not verified its email address, so it cannot be given admin access", current.email)
		}
	}
	if wasFullAdmin && current.status == "active" && !current.isAnonymous && !isFullAdmin {
		if actor != nil && sameProfileID(actor.ID, current.id) {
			return userPatchResolved{}, userPatchErrorf(userPatchStatusConflict, "you cannot remove your own admin access")
		}
	}
	roleChanged := roleRequested && (current.isAdmin != newIsAdmin || current.role != newRole)
	grantsChanged := !sameGrants(current.grants, newGrants)
	return userPatchResolved{
		newDisplay:    newDisplay,
		newRole:       newRole,
		newIsAdmin:    newIsAdmin,
		newGrants:     newGrants,
		roleChanged:   roleChanged,
		grantsChanged: grantsChanged,
	}, nil
}

func (h *Handler) patchUserWithAudit(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	isAdmin *bool,
	adminRole *string,
	adminModules *map[string]string,
	displayName *string,
	allowedDomains []string,
) (*identitykit.Profile, string, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return nil, "", err
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, "", err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-safety', 0))`); err != nil {
		return nil, "", err
	}

	target, found, err := h.h1.Profiles.LockProfileForPatch(ctx, tx, uid)
	if err != nil {
		return nil, "", err
	}
	if !found {
		return nil, "", errUserPatchNotFound
	}
	currentIsAdmin, currentRole, currentDisplay := target.IsAdmin, target.AdminRole, target.DisplayName
	currentIsAnonymous, currentStatus, currentEmailVerified := target.IsAnonymous, target.Status, target.EmailVerified
	currentEmail := ""
	if target.Email != nil {
		currentEmail = *target.Email
	}
	currentGrantsRaw := target.ModulesRaw
	currentGrants := map[string]string{}
	if len(currentGrantsRaw) > 0 {
		var parsed map[string]string
		if json.Unmarshal(currentGrantsRaw, &parsed) == nil {
			currentGrants = identitykit.NormalizeModuleGrants(parsed)
		}
	}

	resolvedPatch, err := resolveUserPatch(
		actor,
		userPatchTargetState{
			id:            id,
			isAdmin:       currentIsAdmin,
			role:          currentRole,
			display:       currentDisplay,
			isAnonymous:   currentIsAnonymous,
			status:        currentStatus,
			email:         currentEmail,
			emailVerified: currentEmailVerified,
			grants:        currentGrants,
		},
		isAdmin, adminRole, adminModules, displayName, allowedDomains,
	)
	if err != nil {
		return nil, "", err
	}
	newDisplay := resolvedPatch.newDisplay
	newRole := resolvedPatch.newRole
	newIsAdmin := resolvedPatch.newIsAdmin
	newGrants := resolvedPatch.newGrants
	roleChanged := resolvedPatch.roleChanged
	grantsChanged := resolvedPatch.grantsChanged
	grantsJSON, err := json.Marshal(newGrants)
	if err != nil {
		return nil, "", err
	}
	// A role change still force-logs-out the target; a grants-only edit does
	// not. Revoking a module is not a reason to end someone's session, and the
	// auth cache invalidation below applies the change within the request.
	actorID := ""
	if actor != nil {
		actorID = actor.ID
	}
	if err := h.h1.Profiles.UpdateProfilePatchTx(ctx, tx, uid, newDisplay, newIsAdmin, newRole, grantsJSON, roleChanged, actorID); err != nil {
		return nil, "", err
	}

	before, _ := json.Marshal(map[string]any{
		"display_name": currentDisplay, "is_admin": currentIsAdmin, "admin_role": currentRole,
		"admin_modules": currentGrants,
	})
	after, _ := json.Marshal(map[string]any{
		"display_name": newDisplay, "is_admin": newIsAdmin, "admin_role": newRole,
		"admin_modules": newGrants,
	})
	action := auditUpdate
	summary := "Updated profile " + id
	if roleChanged {
		action = auditRole
		resolved := newRole
		if resolved == "" {
			resolved = "none"
		}
		summary = "Set admin role of " + id + " to " + resolved
	} else if grantsChanged {
		action = auditRole
		summary = "Changed console module access for " + id + " to " + describeGrants(newGrants)
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: action, Resource: "profiles", RecordID: id, Summary: summary,
		Before: json.RawMessage(before), After: json.RawMessage(after),
	}); err != nil {
		return nil, "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, "", err
	}
	if roleChanged || grantsChanged || newDisplay != currentDisplay {
		// Without this the 30s auth-cache window would keep serving the old
		// grants (or name), so a revoked module stayed open for half a minute
		// after the grid said it was closed.
		h.invalidateAccessCaches(id)
	}

	p, err := h.profiles.ProfileByID(ctx, id)
	if err != nil {
		return nil, "", err
	}
	if p == nil {
		return nil, "", errUserPatchNotFound
	}
	p.AdminModules = newGrants
	return p, newRole, nil
}

// sameGrants compares two normalized grant maps.
func sameGrants(a, b map[string]string) bool {
	if len(a) != len(b) {
		return false
	}
	for k, v := range a {
		if b[k] != v {
			return false
		}
	}
	return true
}

// describeGrants renders a grant map for the audit summary, ordered by the
// catalog so two identical grids never produce two different log lines.
func describeGrants(grants map[string]string) string {
	if len(grants) == 0 {
		return "no modules"
	}
	parts := make([]string, 0, len(grants))
	for _, id := range identitykit.AdminModuleIDs {
		if level, ok := grants[id]; ok {
			parts = append(parts, id+":"+level)
		}
	}
	return strings.Join(parts, ", ")
}

// adminRank orders the roles so the domain gate can tell a promotion from a
// demotion. Support and editor share a rank: they are different jobs at the
// same level of reach, and swapping between them is neither.
func adminRank(role string) int {
	switch role {
	case identitykit.RoleOwner:
		return 3
	case identitykit.RoleAdmin:
		return 2
	case identitykit.RoleSupport, identitykit.RoleEditor:
		return 1
	default:
		return 0
	}
}
