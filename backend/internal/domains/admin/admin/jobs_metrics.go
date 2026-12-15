package admin

import (
	"context"
	"log/slog"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// JobsMetricsSource is the Jobs module's dashboard KPIs. The module owns the
// linear_job queries; the dashboard only shows what it reports.
type JobsMetricsSource interface {
	DashboardMetrics(ctx context.Context) (jobcontract.DashboardMetrics, error)
}

// SetJobsMetrics wires the Jobs dashboard KPIs. Unset (Jobs not mounted), the
// dashboard reports them unavailable.
func (h *Handler) SetJobsMetrics(src JobsMetricsSource) { h.jobsOverlay.source = src }

func (h *Handler) nativeJobsDashboardMetrics(ctx context.Context) (jobsDashboardOverlay, bool) {
	if h == nil || h.jobsOverlay.source == nil {
		return jobsDashboardOverlay{}, false
	}
	m, err := h.jobsOverlay.source.DashboardMetrics(ctx)
	if err != nil {
		slog.Warn("admin: Jobs dashboard metrics failed", "error", err)
		return jobsDashboardOverlay{}, false
	}
	return jobsDashboardOverlay{
		Companies:        m.Companies,
		ActiveJobs:       m.ActiveJobs,
		Applications:     m.Applications,
		PollStaleMinutes: m.PollStaleMinutes,
	}, true
}
