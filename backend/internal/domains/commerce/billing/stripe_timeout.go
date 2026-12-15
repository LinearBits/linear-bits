package billing

import (
	"context"
	"time"
)

// stripeCallTimeout bounds one outbound Stripe API call. Several call sites
// in this package run inside WithSubscriptionEvent's callback (repository.go),
// which already holds a DB transaction, a `profiles` row lock, and one of
// only MaxConns/2 "subscription event" semaphore slots for as long as the
// callback runs. Every Stripe SDK call in this package used to pass nil (or a
// params struct with no .Context set), so none of them were bound to the
// calling request's deadline at all — each ran on the Stripe SDK's own
// default client timeout x retry budget instead (tens of seconds up to
// several minutes). Inside a locked callback, that meant a single slow
// Stripe response could hold the transaction, the row lock, and the
// semaphore slot for that whole window, stalling every other subscription
// webhook and billing write serialized behind the same profile lock class.
// Binding every call to a short, explicit timeout turns "Stripe is slow"
// into a fast, bounded failure (the webhook or request errors and, for
// webhooks, Stripe retries) instead.
//
// Deliberately shorter than defaultAPITimeout (10s) and webhookRouteTimeout
// (25s, internal/transport/http/server.go — the webhook budget covers two of
// these calls plus unwind; other billing routes stay on the 10s class):
// boundStripeContext derives from r.Context(), which by the time any of these
// handlers run already carries that route deadline.
// context.WithTimeout always resolves to the EARLIER of
// two deadlines, so setting this to the same 10s would make it provably
// inert — the outer deadline (which started counting first) always wins,
// and this constant would contribute nothing beyond "the call is now wired
// to r.Context() at all" (previously nil). Keeping this below that budget
// gives the handler real headroom to unwind — roll back the tx, release the
// semaphore slot — before the route deadline expires, instead of both racing
// to the same instant.
const stripeCallTimeout = 7 * time.Second

// boundStripeContext derives a context bounded by stripeCallTimeout from ctx,
// so a Stripe call can never outlive it — while still respecting a shorter
// deadline the caller's context may already carry (context.WithTimeout always
// resolves to the earlier of the two). Callers must invoke the returned
// cancel func once the Stripe call(s) it guards have returned.
func boundStripeContext(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(ctx, stripeCallTimeout)
}
