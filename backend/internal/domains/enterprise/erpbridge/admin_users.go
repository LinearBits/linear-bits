package erpbridge

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type adminCompanyDTO struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type adminWorkspaceDTO struct {
	TenantID       string            `json:"tenantId"`
	TenantName     string            `json:"tenantName"`
	Role           string            `json:"role"`
	Companies      []adminCompanyDTO `json:"companies"`
	LinkSource     string            `json:"linkSource"`
	LastLaunchedAt *time.Time        `json:"lastLaunchedAt"`
}

type adminInvitationDTO struct {
	ID          string    `json:"id"`
	TenantName  string    `json:"tenantName"`
	CompanyName string    `json:"companyName"`
	Role        string    `json:"role"`
	ExpiresAt   time.Time `json:"expiresAt"`
}

// canViewMemberWorkspaces admits the same readers as ERP Platform Ops: the
// owner or an erp-platform grant. Workspace names, companies and roles are ERP
// business data, so a users-module grant alone does not reveal them.
func canViewMemberWorkspaces(p *identitykit.Profile) bool {
	return canLaunchPlatformAdmin(p)
}

// handleAdminUserWorkspaces lists the ERP workspaces a LinearBits account
// belongs to, and the invitations waiting for it, for the admin console. It
// matches ERP accounts by the account's verified email, as signing in does;
// an unverified address matches nothing.
func (h *Handler) handleAdminUserWorkspaces(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	actor, ok := h.authenticateRequest(w, r)
	if !ok {
		return
	}
	if !canViewMemberWorkspaces(actor) || h.sessions.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "user or ERP platform console access required")
		return
	}
	profileID := strings.TrimSpace(r.PathValue("profileId"))
	if _, err := uuid.Parse(profileID); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid profile id")
		return
	}
	email, verified, found, err := h.profileEmail(r.Context(), profileID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to load account")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "account not found")
		return
	}

	workspaces := []adminWorkspaceDTO{}
	invitations := []adminInvitationDTO{}
	email = strings.TrimSpace(email)
	if verified && email != "" {
		list, err := h.runtime.ListWorkspacesForEmail(r.Context(), email)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to load ERP workspaces")
			return
		}
		for _, ws := range list {
			companies := make([]adminCompanyDTO, 0, len(ws.Companies))
			for _, c := range ws.Companies {
				companies = append(companies, adminCompanyDTO{ID: c.ID, Name: c.Name})
			}
			workspaces = append(workspaces, adminWorkspaceDTO{
				TenantID:   ws.TenantID,
				TenantName: ws.TenantName,
				Role:       ws.Role,
				Companies:  companies,
				LinkSource: workspaceLinkSource(ws.ProfileLinked),
			})
		}
		pending, err := h.runtime.ListInvitationsForEmail(r.Context(), email)
		if err != nil {
			slog.WarnContext(r.Context(), "erpbridge: list invitations failed", "profile_id", profileID, "error", err)
		}
		for _, inv := range invitationsForUnjoinedCompanies(list, pending) {
			invitations = append(invitations, adminInvitationDTO{
				ID:          inv.InvitationID,
				TenantName:  inv.TenantName,
				CompanyName: inv.CompanyName,
				Role:        inv.Role,
				ExpiresAt:   inv.ExpiresAt,
			})
		}
	}

	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, adminUserWorkspacesResponse{
		Workspaces:         workspaces,
		PendingInvitations: invitations,
		EmailVerified:      verified,
	})
}
