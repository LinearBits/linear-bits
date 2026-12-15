package people

import (
	"context"
	"log/slog"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// presenceOptions says which parts of a presence a reader may see.
type presenceOptions struct {
	// candidateApplications lists the employers a member applied to; staff
	// see only the count.
	candidateApplications bool
	// erp includes ERP workspaces; staff need the ERP platform grant.
	erp bool
}

// presence builds one account's presence. A product that fails to answer is
// logged and reported as off rather than failing the whole view.
func (h *Handler) presence(ctx context.Context, profileID, verifiedEmail string, opts presenceOptions) Presence {
	out := Presence{ProfileID: profileID, ERP: ERPPresence{Workspaces: []ERPWorkspace{}}}
	if h.db != nil && h.db.Pool() != nil {
		var personalTenantID *string
		if err := h.db.Pool().QueryRow(ctx,
			`select personal_tenant_id::text from public.profiles where id = $1::uuid`, profileID,
		).Scan(&personalTenantID); err == nil && personalTenantID != nil {
			out.PersonalTenantID = *personalTenantID
		}
	}
	if h.learn != nil {
		learn, ok, err := h.learn.LearnPresence(ctx, profileID)
		if err != nil {
			slog.Warn("people: learn presence failed", "error", err)
		} else if ok {
			if learn.Courses == nil {
				learn.Courses = []CourseProgress{}
			}
			out.Learn = &learn
		}
	}
	if h.jobs != nil {
		jobs, ok, err := h.jobs.JobsPresence(ctx, profileID)
		if err != nil {
			slog.Warn("people: jobs presence failed", "error", err)
		} else if ok {
			if jobs.Employers == nil {
				jobs.Employers = []EmployerMembership{}
			}
			if jobs.Applications == nil || !opts.candidateApplications {
				jobs.Applications = []CandidateApplication{}
			}
			out.Jobs = &jobs
		}
	}
	out.ERP.EmailVerified = strings.TrimSpace(verifiedEmail) != ""
	if opts.erp && h.erp != nil && h.erp.Available(ctx) {
		out.ERP.Available = true
		if out.ERP.EmailVerified {
			workspaces, err := h.erp.Workspaces(ctx, verifiedEmail)
			if err != nil {
				slog.Warn("people: erp presence failed", "error", err)
				out.ERP.Available = false
			} else if workspaces != nil {
				out.ERP.Workspaces = workspaces
			}
			if out.ERP.Available {
				if certCounter, ok := h.erp.(interface {
					SyncedCertificationCount(ctx context.Context, profileID string) (int, error)
				}); ok {
					if n, err := certCounter.SyncedCertificationCount(ctx, profileID); err == nil {
						out.ERP.SyncedCertifications = n
					}
				}
			}
		}
	}
	return out
}

// handleMe is the signed-in member's presence across Learn, Jobs and the
// ERP. ERP workspaces are matched by verified email, as signing in to them
// is, and are left out of an impersonated session.
func (h *Handler) handleMe(w http.ResponseWriter, r *http.Request) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	out := h.presence(r.Context(), p.ID, verifiedEmailOf(p), presenceOptions{
		candidateApplications: true,
		erp:                   !h.impersonating(r.Context()) && !p.IsSuspended(),
	})
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

// canViewERPWorkspaces admits the readers of the admin console's ERP
// workspace card: the owner or an ERP platform grant. Workspace names,
// companies and roles are ERP business data.
func canViewERPWorkspaces(p *identitykit.Profile) bool {
	return p != nil && (p.IsPlatformOwner() || p.CanViewERPPlatform())
}
