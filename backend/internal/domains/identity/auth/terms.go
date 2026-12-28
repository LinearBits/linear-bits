package auth

import (
	"context"
	"log/slog"
)

// WithTermsRecorder wires the terms-acceptance store. The recorder is a plain
// func so the Store interface, and every test double of it, stays unchanged.
func WithTermsRecorder(record func(ctx context.Context, profileID, surface string) error) Option {
	return func(s *Handler) { s.termsRecorder = record }
}

// recordTermsAcceptance is best-effort after the account exists: sign-up has
// already refused a body without accept_terms, so the only way to get here
// without a row is a store failure, which is logged and reported, not turned
// into a 500 that would leave a created account with no session.
func (s *Handler) recordTermsAcceptance(ctx context.Context, profileID string) {
	if s == nil || s.termsRecorder == nil {
		slog.WarnContext(ctx, "auth: terms acceptance not recorded (no recorder wired)", "profile", profileID)
		return
	}
	if err := s.termsRecorder(ctx, profileID, "signup"); err != nil {
		slog.ErrorContext(ctx, "auth: terms acceptance failed to record", "profile", profileID, "error", err, "sentry", true)
	}
}
