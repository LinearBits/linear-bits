package admin

import (
	"context"
	"net/http"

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
	domains, err := h.allowedAdminDomains(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "admin access policy unavailable")
		return
	}
	rows, err := h.listAdminAccessRows(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	modules := make([]string, 0, len(identitykit.AdminModuleIDs))
	for _, id := range identitykit.AdminModuleIDs {
		if identitykit.IsDelegableAdminModuleID(id) {
			modules = append(modules, id)
		}
	}
	httputil.WriteJSON(w, http.StatusOK, accessPolicyResponse{
		AllowedDomains: domains,
		Modules:        modules,
		Admins:         rows,
	})
}

func (h *Handler) handlePutAccessDomains(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	httputil.WriteErr(w, http.StatusForbidden, "set the admin email domain in deployment configuration")
}
