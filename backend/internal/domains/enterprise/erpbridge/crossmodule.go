package erpbridge

import (
	"context"
	"errors"
	"strings"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// ErrUnavailable is returned by the cross-module reads and writes below while
// no ERP runtime is mounted or the erp release flag is off.
var ErrUnavailable = errors.New("erp is not available")

// Available reports whether the ERP runtime is mounted and released, which
// the cross-module features (People, Jobs hiring) need.
func (h *Handler) Available(ctx context.Context) bool {
	return h.Mounted() && h.erpFlagOn(ctx)
}

// WorkspacePresence lists the workspaces the member with this verified email
// can open, with their linked employee and customer records.
func (h *Handler) WorkspacePresence(ctx context.Context, verifiedEmail string) ([]erp.PersonWorkspace, error) {
	if !h.Available(ctx) {
		return nil, ErrUnavailable
	}
	if strings.TrimSpace(verifiedEmail) == "" {
		return []erp.PersonWorkspace{}, nil
	}
	return h.runtime.WorkspacePresenceForEmail(ctx, verifiedEmail)
}

// AccountsForPeople finds the ERP accounts of several LinearBits accounts in
// one read (see erp.Runtime.AccountsForPeople).
func (h *Handler) AccountsForPeople(ctx context.Context, refs []erp.PersonRef) (map[string][]erp.PersonAccount, error) {
	if !h.Available(ctx) {
		return nil, ErrUnavailable
	}
	return h.runtime.AccountsForPeople(ctx, refs)
}

// AdministeredCompanies lists the ERP companies the member with this
// verified email administers.
func (h *Handler) AdministeredCompanies(ctx context.Context, verifiedEmail string) ([]erp.AdministeredCompany, error) {
	if !h.Available(ctx) {
		return nil, ErrUnavailable
	}
	if strings.TrimSpace(verifiedEmail) == "" {
		return []erp.AdministeredCompany{}, nil
	}
	return h.runtime.AdministeredCompanies(ctx, verifiedEmail)
}

// UpsertJobsPosting mirrors a Jobs posting into its linked company.
func (h *Handler) UpsertJobsPosting(ctx context.Context, p erp.JobsPostingMirror) (string, error) {
	if !h.Available(ctx) {
		return "", ErrUnavailable
	}
	return h.runtime.UpsertJobsPosting(ctx, p)
}

// UpsertJobsApplication mirrors a Jobs applicant into its linked company.
func (h *Handler) UpsertJobsApplication(ctx context.Context, a erp.JobsApplicationMirror) (*erp.JobsApplicationMirrorResult, error) {
	if !h.Available(ctx) {
		return nil, ErrUnavailable
	}
	return h.runtime.UpsertJobsApplication(ctx, a)
}

// HiredJobsApplications returns which Jobs submissions the workspace hired.
func (h *Handler) HiredJobsApplications(ctx context.Context, tenantID string, submissionIDs []string) ([]string, error) {
	if !h.Available(ctx) {
		return nil, ErrUnavailable
	}
	return h.runtime.HiredJobsApplications(ctx, tenantID, submissionIDs)
}

// JobsApplicationForEvent resolves an ERP record event to the Jobs submission
// it mirrors.
func (h *Handler) JobsApplicationForEvent(ctx context.Context, tenantID, entityID string) (string, bool, error) {
	if !h.Available(ctx) {
		return "", false, ErrUnavailable
	}
	return h.runtime.JobsApplicationForEvent(ctx, tenantID, entityID)
}

type companyHiresRuntime interface {
	HiredJobsApplicationsForCompany(ctx context.Context, tenantID, companyID string, submissionIDs []string) ([]string, error)
	JobsApplicationCompanyForEvent(ctx context.Context, tenantID, entityID string) (submissionID, companyID string, hired bool, err error)
}

// HiredJobsApplicationsForCompany requires company-scoped readback from the ERP.
func (h *Handler) HiredJobsApplicationsForCompany(ctx context.Context, tenantID, companyID string, submissionIDs []string) ([]string, error) {
	if !h.Available(ctx) || strings.TrimSpace(companyID) == "" {
		return nil, ErrUnavailable
	}
	runtime, ok := h.runtime.(companyHiresRuntime)
	if !ok {
		return nil, ErrUnavailable
	}
	return runtime.HiredJobsApplicationsForCompany(ctx, tenantID, companyID, submissionIDs)
}

// JobsApplicationCompanyForEvent returns the company stored on the mirrored ERP record.
func (h *Handler) JobsApplicationCompanyForEvent(ctx context.Context, tenantID, entityID string) (string, string, bool, error) {
	if !h.Available(ctx) {
		return "", "", false, ErrUnavailable
	}
	runtime, ok := h.runtime.(companyHiresRuntime)
	if !ok {
		return "", "", false, ErrUnavailable
	}
	return runtime.JobsApplicationCompanyForEvent(ctx, tenantID, entityID)
}

// MemberWorkspaces mirrors the verified member directory without looking up
// invitations or administration privileges.
func (h *Handler) MemberWorkspaces(ctx context.Context, profileID, verifiedEmail string) ([]erp.WorkspaceSummary, error) {
	if !h.Available(ctx) || strings.TrimSpace(verifiedEmail) == "" || profileID == "" || h.sessions != nil && h.sessions.IsImpersonating(ctx) {
		return nil, ErrUnavailable
	}
	return h.runtime.ListWorkspacesForProfile(h.withSignIn(ctx), profileID, verifiedEmail)
}

// SearchWorkspaceEntities searches operational ERP records across the member's
// accessible companies using their ERP entity permissions.
func (h *Handler) SearchWorkspaceEntities(ctx context.Context, profileID, verifiedEmail, tenantID, query string, limit int) ([]erp.ERPSearchHit, error) {
	if !h.Available(ctx) {
		return []erp.ERPSearchHit{}, nil
	}
	if strings.TrimSpace(verifiedEmail) == "" || h.sessions != nil && h.sessions.IsImpersonating(ctx) {
		return []erp.ERPSearchHit{}, nil
	}
	return h.runtime.SearchWorkspaceEntities(h.withSignIn(ctx), profileID, verifiedEmail, tenantID, query, limit)
}

// SyncEmployeeCertification mirrors a LinearBits Learn credential into ERP HR
// employee compliance records.
func (h *Handler) SyncEmployeeCertification(ctx context.Context, cert erp.EmployeeCertificationSync) (int, error) {
	if !h.Available(ctx) {
		return 0, ErrUnavailable
	}
	return h.runtime.SyncEmployeeCertification(ctx, cert)
}

// ListEmployeeCertificationsForProfile lists HR certifications synced for a member.
func (h *Handler) ListEmployeeCertificationsForProfile(ctx context.Context, profileID string) ([]erp.EmployeeCertificationRecord, error) {
	if !h.Available(ctx) || (h.sessions != nil && h.sessions.IsImpersonating(ctx)) {
		return []erp.EmployeeCertificationRecord{}, nil
	}
	return h.runtime.ListEmployeeCertificationsForProfile(ctx, profileID)
}
