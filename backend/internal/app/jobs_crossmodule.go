package app

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

var errJobsNotMounted = errors.New("jobs: not mounted")

// JobsProgress is billing's view of the member's Jobs pipeline; the Jobs
// module owns the linear_job queries behind it.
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

// wireJobsCrossModule hands billing and the admin dashboard the Jobs figures
// they show. Without a mounted Jobs runtime they report them unavailable.
func wireJobsCrossModule(jobsHub *jobsBridge, billingHandler *billing.Handler, platformHandler *admin.Handler) {
	if !jobsHub.Mounted() {
		return
	}
	if billingHandler != nil {
		billingHandler.SetJobsProgress(jobsHub)
	}
	if platformHandler != nil {
		platformHandler.SetJobsMetrics(jobsHub)
	}
}
