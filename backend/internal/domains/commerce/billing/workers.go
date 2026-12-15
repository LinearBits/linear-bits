package billing

import "context"

// StartWorkers declares the subscription reconciler, which backstops the
// Stripe webhook.
//
// Subscription state was written only by webhooks and manual admin actions, and
// Stripe's retry schedule is finite. A customer.subscription.deleted that runs
// out of retries during an outage left the profile 'active' permanently — full
// Pro for somebody who had cancelled — with nothing that would ever notice.
func (h *Handler) StartWorkers(_ context.Context, run func(name string, fn func(ctx context.Context))) {
	if h == nil {
		return
	}
	run("subscription-reconciler", h.RunSubscriptionReconciler)
}
