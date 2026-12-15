package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const siteConfigAdminAccessKey = "adminAccess"

func (h *Handler) registerAccessRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/access", h.handleGetAccessPolicy)
	mux.HandleFunc("PUT /api/admin/access/domains", h.handlePutAccessDomains)
}

// ownerProfile gates the routes that administer admin access itself. It is
// deliberately not expressible as a module grant: a granted admin who could
// edit the grid could grant themselves the rest of it, which would make every
// other restriction decorative.
func (h *Handler) ownerProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.adminProfile(w, r)
	if !ok {
		return nil, false
	}
	if !p.IsPlatformOwner() {
		httputil.WriteErr(w, http.StatusForbidden, "platform owner required")
		return nil, false
	}
	return p, true
}

func (h *Handler) allowedAdminDomains(_ context.Context) ([]string, error) {
	return identitykit.PlatformAdminEmailDomains(), nil
}

// adminAccessRow is one staff member in the access grid.
type adminAccessRow struct {
	ID           string            `json:"id"`
	Email        string            `json:"email,omitempty"`
	DisplayName  string            `json:"display_name"`
	AdminRole    string            `json:"admin_role"`
	AdminModules map[string]string `json:"admin_modules"`
	AccountReady bool              `json:"account_ready"`
	CreatedAt    string            `json:"created_at,omitempty"`
}

func (h *Handler) handleGetAccessPolicy(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	domains, err := h.allowedAdminDomains(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "admin access policy unavailable")
		return
	}
	rows, err := h.listAdminAccessRows(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	modules := make([]string, 0, len(identitykit.AdminModuleIDs))
	for _, id := range identitykit.AdminModuleIDs {
		if identitykit.IsDelegableAdminModuleID(id) {
			modules = append(modules, id)
		}
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"allowed_domains": domains,
		"modules":         modules,
		"admins":          rows,
	})
}

// listAdminAccessRows returns every profile holding an admin role. The console
// is for a handful of staff, so this is deliberately unpaginated — a page
// control over six rows is worse than the row it saves.
func (h *Handler) listAdminAccessRows(ctx context.Context) ([]adminAccessRow, error) {
	rows, err := h.db.Pool().Query(ctx, `
select id::text, coalesce(email, ''), coalesce(display_name, ''),
       coalesce(admin_role, ''), coalesce(is_admin, false), coalesce(admin_modules, '{}'::jsonb),
       account_status = 'active' and is_anonymous = false,
       coalesce(to_char(created_at, 'YYYY-MM-DD'), '')
from public.profiles
where coalesce(admin_role, '') <> '' or is_admin = true
order by
  case coalesce(admin_role, '') when 'owner' then 0 when 'admin' then 1
       when 'support' then 2 when 'editor' then 3 else 4 end,
  lower(coalesce(email, display_name))`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]adminAccessRow, 0, 8)
	for rows.Next() {
		var row adminAccessRow
		var isAdmin bool
		var raw []byte
		if err := rows.Scan(
			&row.ID, &row.Email, &row.DisplayName, &row.AdminRole,
			&isAdmin, &raw, &row.AccountReady, &row.CreatedAt,
		); err != nil {
			return nil, err
		}
		// Mirror profileFromCommon: a role outside the configured staff domain, or an owner
		// row on any address but the platform admin's, grants nothing on load,
		// so listing it would offer grants that can never take effect.
		if !identitykit.AdminEmailAllowed(row.Email, identitykit.PlatformAdminEmailDomains()) ||
			(row.AdminRole == identitykit.RoleOwner && !strings.EqualFold(row.Email, identitykit.ConfiguredPlatformAdminEmail())) {
			continue
		}
		row.AdminRole = (&identitykit.Profile{AdminRole: row.AdminRole, IsAdmin: isAdmin}).ResolvedAdminRole()
		var parsed map[string]string
		if len(raw) > 0 && json.Unmarshal(raw, &parsed) == nil {
			row.AdminModules = identitykit.NormalizeModuleGrants(parsed)
		} else {
			row.AdminModules = map[string]string{}
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

func (h *Handler) handlePutAccessDomains(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	httputil.WriteErr(w, http.StatusForbidden, "set the admin email domain in deployment configuration")
}
