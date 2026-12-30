package billing

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/cache"
)

// ---------------------------------------------------------------------------
// Portal price freeze
//
// The Pro portal configuration this service pins deliberately allows a
// subscription PRICE update across the Pro product's three cycle prices
// (validatePortalPriceIsolation). That is a charge path: switching weekly ->
// annual bills a proration against the card on file. So while the `billing`
// release flag is off, a Pro portal session runs on a derived twin of that
// configuration with subscription updates disabled — the customer keeps card
// changes, invoice history and cancellation, and cannot start new spend.
//
// The twin is created through the Stripe API (there is no per-session feature
// override) and tagged with metadata naming the configuration it was frozen
// from. That tag is what makes "one twin per live configuration" true beyond
// this process: before creating, the account is searched for a twin an earlier
// process — or another replica — already left there, so a restart mid-freeze
// does not mint another real Stripe object. The in-process memo below sits in
// front of that lookup as a cache, not as the only defence.
// ---------------------------------------------------------------------------

const (
	frozenPortalSourceMetadataKey      = "linearbits_frozen_from"
	frozenPortalFingerprintMetadataKey = "linearbits_frozen_fingerprint"
)

// frozenPortalFingerprint names the parts of a live configuration its twin
// copies. A twin tagged with a different fingerprint was frozen from an older
// version of the live configuration (another return URL, branding or cancel
// mode, or before customer updates were copied) and is not reused.
func frozenPortalFingerprint(live *stripe.BillingPortalConfiguration) string {
	if live == nil {
		return ""
	}
	parts := []string{"v1", live.DefaultReturnURL}
	if bp := live.BusinessProfile; bp != nil {
		parts = append(parts, bp.Headline, bp.PrivacyPolicyURL, bp.TermsOfServiceURL)
	} else {
		parts = append(parts, "", "", "")
	}
	if f := live.Features; f != nil {
		if c := f.SubscriptionCancel; c != nil {
			parts = append(parts, string(c.Mode), string(c.ProrationBehavior))
			if reason := c.CancellationReason; reason != nil && reason.Enabled {
				for _, option := range reason.Options {
					parts = append(parts, "reason:"+string(option))
				}
			}
		}
		if u := f.CustomerUpdate; u != nil && u.Enabled {
			for _, allowed := range u.AllowedUpdates {
				parts = append(parts, "update:"+string(allowed))
			}
		}
	}
	sum := sha256.Sum256([]byte(strings.Join(parts, "\x1f")))
	return hex.EncodeToString(sum[:8])
}

// frozenPortalCache memoizes the frozen twin of each live portal
// configuration. It is a pointer field on Handler because Handler is cloned by
// value elsewhere (stripe_sync.go, stripe_addons.go) and mutex/singleflight state
// must not be copied; the clones deliberately share one cache without holding
// locks across Stripe network calls.
type frozenPortalCache struct {
	initOnce sync.Once
	store    *cache.TTLCache[string, string]
}

const frozenPortalCacheTTL = 24 * time.Hour

func (c *frozenPortalCache) ttlCache() *cache.TTLCache[string, string] {
	c.initOnce.Do(func() {
		c.store = cache.NewTTLCache[string, string](256)
	})
	return c.store
}

// frozenPortalConfiguration returns the ID of a portal configuration that keeps
// everything the live one offers except subscription updates.
func (h *Handler) frozenPortalConfiguration(
	ctx context.Context, live *stripe.BillingPortalConfiguration,
) (string, error) {
	if live == nil || strings.TrimSpace(live.ID) == "" {
		return "", fmt.Errorf("no live portal configuration to freeze")
	}
	fingerprint := frozenPortalFingerprint(live)
	cacheKey := live.ID + "|" + fingerprint
	if h.frozenPortal != nil {
		if id, ok := h.frozenPortal.ttlCache().Get(cacheKey); ok {
			return id, nil
		}
	}

	resolve := func(loadCtx context.Context) (string, error) {
		// Reuse the twin the account already holds for this live configuration.
		// Without this the memo above is per process, and every restart or replica
		// creates one more real Stripe configuration for the length of a freeze.
		if id, err := h.stripe.findFrozenPortalConfiguration(loadCtx, live.ID, fingerprint); err != nil {
			// A lookup failure must not close the portal — a freeze may never trap
			// a payer who wants to cancel — so fall through and create, accepting a
			// possible duplicate object over a refusal.
			slog.WarnContext(loadCtx, "billing: frozen portal configuration lookup failed", "live", live.ID, "error", err)
		} else if id != "" {
			return id, nil
		}
		frozen, err := h.stripe.createFrozenPortalConfiguration(loadCtx, live)
		if err != nil {
			return "", err
		}
		// Never hand back a configuration we have not proved is price-locked: a
		// silent fallback to the live one is exactly the hole this closes. The
		// object that failed is deactivated on the way out so a persistent
		// validation fault cannot leave one orphan behind per portal open.
		if err := validateFrozenPortalConfiguration(frozen); err != nil {
			h.stripe.deactivatePortalConfiguration(loadCtx, frozen)
			return "", err
		}
		return frozen.ID, nil
	}

	if h.frozenPortal == nil {
		return resolve(ctx)
	}
	return h.frozenPortal.ttlCache().GetOrLoad(
		ctx,
		cacheKey,
		cacheKey,
		func(string) time.Duration { return frozenPortalCacheTTL },
		resolve,
	)
}

// findFrozenPortalConfiguration returns the ID of an active portal
// configuration already tagged as this live configuration's frozen twin, or ""
// when the account holds none. The tag is treated as a hint and not a promise:
// a tagged object is only reused once it has been proved price-locked, the same
// bar a freshly created one has to clear.
func (s *stripeAPI) findFrozenPortalConfiguration(ctx context.Context, liveID, fingerprint string) (string, error) {
	params := &stripe.BillingPortalConfigurationListParams{Active: stripe.Bool(true)}
	params.Limit = stripe.Int64(100)
	ctx, cancel := boundStripeContext(ctx)
	defer cancel()
	for candidate, err := range s.client.V1BillingPortalConfigurations.List(ctx, params) {
		if err != nil {
			return "", err
		}
		if candidate == nil || candidate.Metadata[frozenPortalSourceMetadataKey] != liveID ||
			candidate.Metadata[frozenPortalFingerprintMetadataKey] != fingerprint {
			continue
		}
		if err := validateFrozenPortalConfiguration(candidate); err != nil {
			slog.WarnContext(ctx, "billing: tagged frozen portal configuration rejected",
				"configuration", candidate.ID, "live", liveID, "error", err)
			continue
		}
		return candidate.ID, nil
	}
	return "", nil
}

// deactivatePortalConfiguration is best effort: the caller is already failing
// the portal open, and the only thing this recovers is a stray object in the
// Stripe account that nothing will ever hand to a customer.
func (s *stripeAPI) deactivatePortalConfiguration(ctx context.Context, configuration *stripe.BillingPortalConfiguration) {
	if configuration == nil || strings.TrimSpace(configuration.ID) == "" {
		return
	}
	params := &stripe.BillingPortalConfigurationUpdateParams{Active: stripe.Bool(false)}
	ctx, cancel := boundStripeContext(ctx)
	defer cancel()
	if _, err := s.client.V1BillingPortalConfigurations.Update(ctx, configuration.ID, params); err != nil {
		slog.WarnContext(ctx, "billing: could not deactivate an unusable frozen portal configuration",
			"configuration", configuration.ID, "error", err)
	}
}

func (s *stripeAPI) createFrozenPortalConfiguration(
	ctx context.Context, live *stripe.BillingPortalConfiguration,
) (*stripe.BillingPortalConfiguration, error) {
	cancel := &stripe.BillingPortalConfigurationCreateFeaturesSubscriptionCancelParams{
		Enabled: stripe.Bool(true),
	}
	// Cancellation must behave identically to the unfrozen portal, so carry the
	// live configuration's cancel semantics over rather than taking defaults.
	if live.Features != nil && live.Features.SubscriptionCancel != nil {
		if mode := string(live.Features.SubscriptionCancel.Mode); mode != "" {
			cancel.Mode = stripe.String(mode)
		}
		if behavior := string(live.Features.SubscriptionCancel.ProrationBehavior); behavior != "" {
			cancel.ProrationBehavior = stripe.String(behavior)
		}
		if reason := live.Features.SubscriptionCancel.CancellationReason; reason != nil && reason.Enabled {
			options := make([]*string, 0, len(reason.Options))
			for _, option := range reason.Options {
				options = append(options, stripe.String(string(option)))
			}
			cancel.CancellationReason = &stripe.BillingPortalConfigurationCreateFeaturesSubscriptionCancelCancellationReasonParams{
				Enabled: stripe.Bool(true), Options: options,
			}
		}
	}
	params := &stripe.BillingPortalConfigurationCreateParams{
		Features: &stripe.BillingPortalConfigurationCreateFeaturesParams{
			InvoiceHistory:      &stripe.BillingPortalConfigurationCreateFeaturesInvoiceHistoryParams{Enabled: stripe.Bool(true)},
			PaymentMethodUpdate: &stripe.BillingPortalConfigurationCreateFeaturesPaymentMethodUpdateParams{Enabled: stripe.Bool(true)},
			SubscriptionCancel:  cancel,
			SubscriptionUpdate:  &stripe.BillingPortalConfigurationCreateFeaturesSubscriptionUpdateParams{Enabled: stripe.Bool(false)},
		},
		Metadata: map[string]string{
			frozenPortalSourceMetadataKey:      live.ID,
			frozenPortalFingerprintMetadataKey: frozenPortalFingerprint(live),
		},
		Name: stripe.String("LinearBits billing freeze (" + live.ID + ")"),
	}
	// Address, email and tax-id edits are not a charge path; a twin without
	// them took those away from every customer for the length of a freeze.
	if live.Features != nil && live.Features.CustomerUpdate != nil && live.Features.CustomerUpdate.Enabled {
		allowed := make([]*string, 0, len(live.Features.CustomerUpdate.AllowedUpdates))
		for _, update := range live.Features.CustomerUpdate.AllowedUpdates {
			allowed = append(allowed, stripe.String(string(update)))
		}
		params.Features.CustomerUpdate = &stripe.BillingPortalConfigurationCreateFeaturesCustomerUpdateParams{
			Enabled: stripe.Bool(true), AllowedUpdates: allowed,
		}
	}
	// business_profile is required unless the account carries defaults; copying
	// the live configuration's keeps the frozen portal visually identical and
	// removes that dependency.
	if live.BusinessProfile != nil {
		profileParams := &stripe.BillingPortalConfigurationCreateBusinessProfileParams{}
		if live.BusinessProfile.Headline != "" {
			profileParams.Headline = stripe.String(live.BusinessProfile.Headline)
		}
		if live.BusinessProfile.PrivacyPolicyURL != "" {
			profileParams.PrivacyPolicyURL = stripe.String(live.BusinessProfile.PrivacyPolicyURL)
		}
		if live.BusinessProfile.TermsOfServiceURL != "" {
			profileParams.TermsOfServiceURL = stripe.String(live.BusinessProfile.TermsOfServiceURL)
		}
		params.BusinessProfile = profileParams
	}
	if live.DefaultReturnURL != "" {
		params.DefaultReturnURL = stripe.String(live.DefaultReturnURL)
	}
	bound, release := boundStripeContext(ctx)
	defer release()
	return s.client.V1BillingPortalConfigurations.Create(bound, params)
}

// validateFrozenPortalConfiguration is the mirror of validatePortalPriceIsolation:
// there, price updates must be present and narrowed; here they must be absent.
func validateFrozenPortalConfiguration(configuration *stripe.BillingPortalConfiguration) error {
	if configuration == nil || strings.TrimSpace(configuration.ID) == "" {
		return fmt.Errorf("frozen portal configuration was not created")
	}
	if !configuration.Active {
		return fmt.Errorf("frozen portal configuration is inactive")
	}
	if configuration.Features == nil {
		return fmt.Errorf("frozen portal configuration has no features")
	}
	if update := configuration.Features.SubscriptionUpdate; update != nil && update.Enabled {
		return fmt.Errorf("frozen portal configuration still allows subscription updates")
	}
	if cancel := configuration.Features.SubscriptionCancel; cancel == nil || !cancel.Enabled {
		return fmt.Errorf("frozen portal configuration would trap a customer: cancellation is not enabled")
	}
	return nil
}
