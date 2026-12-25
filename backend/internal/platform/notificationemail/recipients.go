package notificationemail

import "context"

// RecipientStatus reports a profile's current email eligibility for delivery.
type RecipientStatus struct {
	Email         string
	EmailVerified bool
	Eligible      bool
}

// RecipientPort abstracts reads of identity.users (owned by identity/profile)
// and identity.auth_identities (owned by identity/auth) so platform/notificationemail
// never imports domain packages or touches their tables directly.
type RecipientPort interface {
	ResolveEmail(ctx context.Context, db DBTX, profileID string) (email string, ok bool, err error)
	FilterEligibleIDs(ctx context.Context, db DBTX, profileIDs []string) (map[string]bool, error)
	CheckEligibility(ctx context.Context, db DBTX, profileID, expectedEmail string) (RecipientStatus, error)
	HasVerifiedEmailIdentity(ctx context.Context, db DBTX, profileID, email string) (bool, error)
}

type recipientPortCtxKey struct{}

// ContextWithRecipientPort attaches port to ctx for Enqueue and
// EnqueueResolvedBatch calls executed under ctx.
func ContextWithRecipientPort(ctx context.Context, port RecipientPort) context.Context {
	if port == nil {
		return ctx
	}
	return context.WithValue(ctx, recipientPortCtxKey{}, port)
}

func recipientPortFrom(ctx context.Context, override RecipientPort) RecipientPort {
	if override != nil {
		return override
	}
	if ctx != nil {
		if port, ok := ctx.Value(recipientPortCtxKey{}).(RecipientPort); ok && port != nil {
			return port
		}
	}
	return nil
}

// WorkerOption configures optional dependencies on NewWorker.
type WorkerOption func(*Worker)

// WithRecipientPort configures the RecipientPort for delivery-time checks.
func WithRecipientPort(port RecipientPort) WorkerOption {
	return func(w *Worker) {
		if ps, ok := w.store.(*postgresStore); ok {
			ps.recipients = port
		}
	}
}
