package entitlementkit

import (
	"context"
	"errors"
	"net/http"
	"strings"
)

// Resolver resolves what a caller is entitled to. The commerce entitlement
// engine implements it.
type Resolver interface {
	Resolve(ctx context.Context, opts ResolveOptions) (*Resolved, error)
}

// Unavailable still denies, but as a retryable outage: telling a subscriber
// to "upgrade" because the lookup failed is wrong.
func Unavailable() (int, string) {
	return http.StatusServiceUnavailable, "entitlements temporarily unavailable"
}

// UnavailableFor maps context cancellation and deadlines to timeout statuses
// instead of reporting them as a retryable service outage.
func UnavailableFor(ctx context.Context, err error) (int, string) {
	if errors.Is(err, context.Canceled) || (ctx != nil && errors.Is(ctx.Err(), context.Canceled)) {
		return http.StatusRequestTimeout, "request canceled"
	}
	if errors.Is(err, context.DeadlineExceeded) || (ctx != nil && errors.Is(ctx.Err(), context.DeadlineExceeded)) {
		return http.StatusGatewayTimeout, "entitlements lookup timed out"
	}
	return Unavailable()
}

// Require returns an HTTP error when the profile lacks a feature flag. A nil
// resolver denies with 402.
func Require(ctx context.Context, r Resolver, opts ResolveOptions, flag string) (int, string) {
	if Bypass(opts) {
		return 0, ""
	}
	if r == nil {
		return http.StatusPaymentRequired, "upgrade required"
	}
	res, err := r.Resolve(ctx, opts)
	if err != nil {
		return UnavailableFor(ctx, err)
	}
	if res == nil || !res.HasFlag(flag) {
		return http.StatusPaymentRequired, "upgrade required"
	}
	return 0, ""
}

// RequireFlagOrUnlock passes when the profile holds the flag OR a live content
// grant covering the named target.
func RequireFlagOrUnlock(
	ctx context.Context, r Resolver, opts ResolveOptions, flag, refType, refID string,
) (int, string) {
	if Bypass(opts) {
		return 0, ""
	}
	if r == nil {
		return http.StatusPaymentRequired, "upgrade required"
	}
	res, err := r.Resolve(ctx, opts)
	if err != nil {
		return UnavailableFor(ctx, err)
	}
	if res == nil {
		return http.StatusPaymentRequired, "upgrade required"
	}
	if res.HasFlag(flag) {
		return 0, ""
	}
	if refID = strings.TrimSpace(refID); refID != "" && res.HasContent(refType, refID) {
		return 0, ""
	}
	return http.StatusPaymentRequired, "upgrade required"
}
