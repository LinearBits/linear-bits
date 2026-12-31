package app

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"os"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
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

var errJobsNotMounted = errors.New("jobs: not mounted")

// JobsProgress is billing's view of the member's Jobs pipeline; the Jobs
// module owns the jobs queries behind it.
func (b *jobsBridge) JobsProgress(ctx context.Context, profileID string) (billing.JobsProgress, error) {
	if !b.Mounted() {
		return billing.JobsProgress{}, errJobsNotMounted
	}
	v, err := b.rt.CareerValue(ctx, profileID)
	if err != nil {
		return billing.JobsProgress{}, err
	}
	return billing.JobsProgress{
		TrackedApplications: v.TrackedApplications,
		Interviewing:        v.Interviewing,
		Offers:              v.Offers,
		Resumes:             v.Resumes,
	}, nil
}

// DashboardMetrics is the Jobs share of the admin dashboard KPIs.
func (b *jobsBridge) DashboardMetrics(ctx context.Context) (jobcontract.DashboardMetrics, error) {
	if !b.Mounted() {
		return jobcontract.DashboardMetrics{}, errJobsNotMounted
	}
	return b.rt.DashboardMetrics(ctx)
}

type localJobsArchive string

func (dir localJobsArchive) Download(_ context.Context, key string) (io.ReadCloser, error) {
	return os.OpenInRoot(string(dir), key)
}

func openJobsPrivateWorkspace(cfg config.JobsPrivateWorkspace) jobcontract.PrivateWorkspace {
	if cfg.LocalDir != "" {
		return jobcontract.PrivateWorkspace{Store: localJobsArchive(cfg.LocalDir), Email: cfg.Email, Key: cfg.Key}
	}
	if cfg.Bucket == "" {
		return jobcontract.PrivateWorkspace{}
	}
	store, err := storage.NewS3Storage(map[string]string{
		"bucket": cfg.Bucket, "endpoint": cfg.Endpoint, "region": cfg.Region,
		"access_key_id": cfg.AccessKey, "secret_access_key": cfg.SecretKey,
		"force_path_style": "false",
	})
	if err != nil {
		slog.Warn("Jobs private workspace disabled: cannot initialize dedicated storage", "error", err)
		return jobcontract.PrivateWorkspace{}
	}
	return jobcontract.PrivateWorkspace{Store: store, Email: cfg.Email, Key: cfg.Key}
}
