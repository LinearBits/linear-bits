package learndrip

import "context"

// StartWorkers declares the onboarding drip sender.
func (w *Worker) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if w == nil {
		return
	}
	run("learn-onboarding-drip", w.Run)
}
