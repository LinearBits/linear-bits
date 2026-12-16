package app

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type jobsAuthSource interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
}

type jobsImpersonationSource interface {
	IsImpersonating(ctx context.Context) bool
}

type jobsAuthAdapter struct {
	auth jobsAuthSource
}

func newJobsAuthAdapter(a jobsAuthSource) jobcontract.HubAuthenticator {
	if a == nil {
		return nil
	}
	return jobsAuthAdapter{auth: a}
}

func (a jobsAuthAdapter) ProfileFromRequest(ctx context.Context, r *http.Request) (*jobcontract.Profile, int, string) {
	if a.auth == nil {
		return nil, 0, ""
	}
	p, code, msg := a.auth.ProfileFromRequest(ctx, r)
	return profileToContract(p), code, msg
}

func (a jobsAuthAdapter) IsImpersonating(ctx context.Context) bool {
	if imp, ok := a.auth.(jobsImpersonationSource); ok {
		return imp.IsImpersonating(ctx)
	}
	return false
}

func profileToContract(p *identitykit.Profile) *jobcontract.Profile {
	if p == nil {
		return nil
	}
	return &jobcontract.Profile{
		ID:                 p.ID,
		DisplayName:        p.DisplayName,
		Email:              p.Email,
		Username:           p.Username,
		IsAdmin:            p.IsAdmin,
		IsTest:             p.IsTest,
		AdminRole:          p.AdminRole,
		AdminModules:       p.AdminModules,
		EmailVerifiedAt:    p.EmailVerifiedAt,
		IsAnonymous:        p.IsAnonymous,
		PlanID:             p.PlanID,
		SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd:   p.CurrentPeriodEnd,
		AccountStatus:      p.AccountStatus,
		CreatedAt:          p.CreatedAt,
		UpdatedAt:          p.UpdatedAt,
	}
}

func profileFromContract(p *jobcontract.Profile) *identitykit.Profile {
	if p == nil {
		return nil
	}
	return &identitykit.Profile{
		ID:                 p.ID,
		DisplayName:        p.DisplayName,
		Email:              p.Email,
		Username:           p.Username,
		IsAdmin:            p.IsAdmin,
		IsTest:             p.IsTest,
		AdminRole:          p.AdminRole,
		AdminModules:       p.AdminModules,
		EmailVerifiedAt:    p.EmailVerifiedAt,
		IsAnonymous:        p.IsAnonymous,
		PlanID:             p.PlanID,
		SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd:   p.CurrentPeriodEnd,
		AccountStatus:      p.AccountStatus,
		CreatedAt:          p.CreatedAt,
		UpdatedAt:          p.UpdatedAt,
	}
}
