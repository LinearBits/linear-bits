package admin

import "context"

// StartWorkers declares the admin console's background loops: the durable
// platform-owner daily report.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	run("platform-daily-report", h.RunPlatformReportWorker)
}

// StartWorkers declares the loop that pays referrers once their invitees
// activate. The worker only exists with a database; without one there is
// nothing to pay from.
func (w *ReferralRewardWorker) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if w == nil {
		return
	}
	run("referral-rewards", w.Run)
}
