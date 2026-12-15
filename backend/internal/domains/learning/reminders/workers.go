package reminders

import "context"

// StartWorkers declares the review-reminder digest. The worker only exists
// when mail is configured and LEARN_REVIEW_REMINDERS_ENABLED is not switched
// off; without it, opted-in learners are never mailed. It also stands itself
// down when API_PUBLIC_URL is unset, because that is the origin the emailed
// unsubscribe link has to point at.
func (w *ReviewDigestWorker) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if w == nil {
		return
	}
	run("review-digest", w.Run)
}

// StartWorkers declares the learning progress summary mail.
func (w *ProgressSummaryWorker) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if w == nil {
		return
	}
	run("learning-progress-summary", w.Run)
}
