package billing

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/cache"
	"github.com/stripe/stripe-go/v82"
	"golang.org/x/sync/singleflight"
)

type RegionalPriceCandidate = billingkit.RegionalPriceCandidate

type regionalAccessReadinessCache struct {
	mu        sync.Mutex
	signature string
	ready     bool
	expiresAt time.Time
	// generation is bumped by every reset so a refresh that started before an
	// admin activation cannot write its now-stale verdict back.
	generation uint64
	// refresh collapses concurrent cache misses for one signature into a single
	// round of Stripe calls.
	refresh singleflight.Group
}

func regionalPriceCandidates(plans []entitlement.Plan, priceBook string) []RegionalPriceCandidate {
	for _, plan := range plans {
		if plan.ID != PlanPro {
			continue
		}
		out := make([]RegionalPriceCandidate, 0, 3)
		for _, interval := range []string{IntervalWeek, IntervalMonth, IntervalYear} {
			price, ok := plan.PriceForBook(interval, priceBook)
			if !ok || !price.Visible || strings.TrimSpace(price.StripePriceID) == "" {
				return nil
			}
			out = append(out, RegionalPriceCandidate{
				Interval: interval, PriceCents: price.PriceCents, StripePriceID: strings.TrimSpace(price.StripePriceID),
			})
		}
		return out
	}
	return nil
}

func (h *Handler) accessPriceBookReady(ctx context.Context, plans []entitlement.Plan) bool {
	candidates := regionalPriceCandidates(plans, PriceBookAccess)
	return len(candidates) == 3 && h.validateRegionalAccessPriceBookCached(ctx, candidates, regionalPriceCandidates(plans, PriceBookStandard)) == nil
}

// ValidateRegionalAccessPriceBook attests the external Stripe objects behind
// an admin activation. Both books come from the admin transaction's serialized
// snapshot, and portal state is freshly re-attested before every activation.
func (h *Handler) ValidateRegionalAccessPriceBook(ctx context.Context, candidates, standard []RegionalPriceCandidate) error {
	if err := h.validateRegionalAccessPriceBookPreconditions(candidates); err != nil {
		return err
	}
	err := h.validateRegionalStripeObjects(ctx, candidates, standard)
	h.accessReadiness.mu.Lock()
	h.accessReadiness.signature = ""
	h.accessReadiness.ready = false
	h.accessReadiness.expiresAt = time.Time{}
	h.accessReadiness.generation++
	h.accessReadiness.mu.Unlock()
	return err
}

// ValidateStandardPriceBook freshly attests an active Standard Pro mutation.
// Standard must never rely on a prior Access readiness cache entry.
func (h *Handler) ValidateStandardPriceBook(ctx context.Context, candidates, activeAccess []RegionalPriceCandidate) error {
	if h == nil || strings.TrimSpace(h.secret) == "" {
		return fmt.Errorf("Stripe is not configured")
	}
	if h.portalStandard == "" {
		return fmt.Errorf("Standard portal configuration is required")
	}
	if len(candidates) != 3 {
		return fmt.Errorf("Standard requires exactly three price candidates")
	}
	productID, err := h.stripe.validateStripePriceSet(ctx, candidates, "")
	if err != nil {
		return fmt.Errorf("validate Standard Pro prices: %w", err)
	}
	configuration, err := h.stripe.getPortalConfiguration(ctx, h.portalStandard)
	if err != nil {
		return fmt.Errorf("validate Standard portal configuration: %w", err)
	}
	if err := validatePortalPriceIsolation(configuration, productID, candidateIDs(candidates)); err != nil {
		return fmt.Errorf("Standard portal configuration: %w", err)
	}
	if len(activeAccess) == 0 {
		return nil
	}
	if len(activeAccess) != 3 || h.portalAccess == "" {
		return fmt.Errorf("active Access price book or portal configuration is incomplete")
	}
	if err := accessUndercutsStandard(activeAccess, candidates); err != nil {
		return err
	}
	accessProduct, err := h.stripe.validateStripePriceSet(ctx, activeAccess, productID)
	if err != nil {
		return fmt.Errorf("validate active Access Pro prices: %w", err)
	}
	accessConfiguration, err := h.stripe.getPortalConfiguration(ctx, h.portalAccess)
	if err != nil {
		return fmt.Errorf("validate Access portal configuration: %w", err)
	}
	if err := validatePortalPriceIsolation(accessConfiguration, accessProduct, candidateIDs(activeAccess)); err != nil {
		return fmt.Errorf("Access portal configuration: %w", err)
	}
	return nil
}

func (h *Handler) validateRegionalAccessPriceBookCached(ctx context.Context, candidates, standard []RegionalPriceCandidate) error {
	if err := h.validateRegionalAccessPriceBookPreconditions(candidates); err != nil {
		return err
	}
	signature := regionalReadinessSignature(candidates, standard, h.portalStandard, h.portalAccess)
	now := time.Now()
	h.accessReadiness.mu.Lock()
	if h.accessReadiness.signature == signature && now.Before(h.accessReadiness.expiresAt) {
		ready := h.accessReadiness.ready
		h.accessReadiness.mu.Unlock()
		if ready {
			return nil
		}
		return fmt.Errorf("Regional Access Stripe readiness is not validated")
	}
	generation := h.accessReadiness.generation
	// An expired good verdict for the same signature keeps serving while the
	// refresh runs in the background: this is a public catalog GET, and eight
	// Stripe reads must not stall it or strip Pro while Stripe is merely slow.
	staleReady := h.accessReadiness.signature == signature && h.accessReadiness.ready
	h.accessReadiness.mu.Unlock()

	// The flight outlives any one caller's cancellation (it is shared); every
	// Stripe read inside it carries its own stripeCallTimeout.
	flight := h.accessReadiness.refresh.DoChan(fmt.Sprintf("%d:%s", generation, signature), func() (any, error) {
		detached := context.WithoutCancel(ctx)
		err := h.validateRegionalStripeObjects(detached, candidates, standard)
		h.accessReadiness.mu.Lock()
		if h.accessReadiness.generation == generation {
			h.accessReadiness.signature = signature
			h.accessReadiness.ready = err == nil
			if err == nil {
				h.accessReadiness.expiresAt = time.Now().Add(5 * time.Minute)
			} else {
				h.accessReadiness.expiresAt = time.Now().Add(30 * time.Second)
			}
		}
		h.accessReadiness.mu.Unlock()
		return nil, err
	})
	if staleReady {
		return nil
	}
	select {
	case <-ctx.Done():
		return ctx.Err()
	case res := <-flight:
		return res.Err
	}
}

func (h *Handler) validateRegionalAccessPriceBookPreconditions(candidates []RegionalPriceCandidate) error {
	if h == nil || strings.TrimSpace(h.secret) == "" {
		return fmt.Errorf("Stripe is not configured")
	}
	if h.portalStandard == "" || h.portalAccess == "" || h.portalStandard == h.portalAccess {
		return fmt.Errorf("distinct Standard and Access portal configurations are required")
	}
	if len(candidates) != 3 {
		return fmt.Errorf("Access requires exactly three price candidates")
	}
	return nil
}

func regionalReadinessSignature(access, standard []RegionalPriceCandidate, standardPortal, accessPortal string) string {
	parts := []string{standardPortal, accessPortal}
	for _, book := range []struct {
		name   string
		prices []RegionalPriceCandidate
	}{{"access", access}, {"standard", standard}} {
		for _, price := range book.prices {
			parts = append(parts, fmt.Sprintf("%s:%s:%d:%s", book.name, price.Interval, price.PriceCents, price.StripePriceID))
		}
	}
	sort.Strings(parts[2:])
	sum := sha256.Sum256([]byte(strings.Join(parts, "|")))
	return hex.EncodeToString(sum[:])
}

func (h *Handler) validateRegionalStripeObjects(ctx context.Context, access, standard []RegionalPriceCandidate) error {
	if len(standard) != 3 {
		return fmt.Errorf("Standard Pro prices are incomplete")
	}

	if err := accessUndercutsStandard(access, standard); err != nil {
		return err
	}
	standardProduct, err := h.stripe.validateStripePriceSet(ctx, standard, "")
	if err != nil {
		return fmt.Errorf("validate Standard Pro prices: %w", err)
	}
	accessProduct, err := h.stripe.validateStripePriceSet(ctx, access, standardProduct)
	if err != nil {
		return fmt.Errorf("validate Regional Access prices: %w", err)
	}
	if accessProduct != standardProduct {
		return fmt.Errorf("Regional Access prices must use the existing Pro product")
	}

	standardConfig, err := h.stripe.getPortalConfiguration(ctx, h.portalStandard)
	if err != nil {
		return fmt.Errorf("validate Standard portal configuration: %w", err)
	}
	accessConfig, err := h.stripe.getPortalConfiguration(ctx, h.portalAccess)
	if err != nil {
		return fmt.Errorf("validate Access portal configuration: %w", err)
	}
	if err := validatePortalPriceIsolation(standardConfig, standardProduct, candidateIDs(standard)); err != nil {
		return fmt.Errorf("Standard portal configuration: %w", err)
	}
	if err := validatePortalPriceIsolation(accessConfig, accessProduct, candidateIDs(access)); err != nil {
		return fmt.Errorf("Access portal configuration: %w", err)
	}
	return nil
}

// accessUndercutsStandard keeps Access a discount on every cycle. The amounts
// themselves come from the catalog, so a reprice needs no code change.
func accessUndercutsStandard(access, standard []RegionalPriceCandidate) error {
	standardCents := map[string]int{}
	for _, candidate := range standard {
		standardCents[candidate.Interval] = candidate.PriceCents
	}
	for _, candidate := range access {
		if full, ok := standardCents[candidate.Interval]; ok && candidate.PriceCents >= full {
			return fmt.Errorf("Access %s price must be below Standard", candidate.Interval)
		}
	}
	return nil
}

// validateStripePriceSet proves each Stripe Price is an active, fixed, licensed
// USD recurring price charging exactly the catalog row's amount.
func (s *stripeAPI) validateStripePriceSet(ctx context.Context, candidates []RegionalPriceCandidate, productID string) (string, error) {
	seen := map[string]bool{}
	for _, candidate := range candidates {
		if seen[candidate.StripePriceID] {
			return "", fmt.Errorf("Stripe Price IDs must be distinct")
		}
		seen[candidate.StripePriceID] = true
		if candidate.PriceCents <= 0 {
			return "", fmt.Errorf("catalog amount for %s must be positive", candidate.Interval)
		}
		params := &stripe.PriceParams{}
		bound, cancel := boundStripeContext(ctx)
		params.Context = bound
		price, err := s.prices.Get(candidate.StripePriceID, params)
		cancel()
		if err != nil {
			return "", err
		}
		if price == nil || !price.Active || price.Deleted || price.Type != stripe.PriceTypeRecurring ||
			price.BillingScheme != stripe.PriceBillingSchemePerUnit || price.CustomUnitAmount != nil || price.TransformQuantity != nil ||
			price.Currency != stripe.CurrencyUSD || price.UnitAmount != int64(candidate.PriceCents) ||
			price.Recurring == nil || string(price.Recurring.Interval) != candidate.Interval || price.Recurring.IntervalCount != 1 ||
			price.Recurring.UsageType != stripe.PriceRecurringUsageTypeLicensed ||
			price.Product == nil || strings.TrimSpace(price.Product.ID) == "" {
			return "", fmt.Errorf("price %s does not match active recurring USD %d/%s", candidate.StripePriceID, candidate.PriceCents, candidate.Interval)
		}
		if productID == "" {
			productID = price.Product.ID
		} else if price.Product.ID != productID {
			return "", fmt.Errorf("prices do not share the Pro product")
		}
	}
	return productID, nil
}

func (s *stripeAPI) getPortalConfiguration(ctx context.Context, id string) (*stripe.BillingPortalConfiguration, error) {
	params := &stripe.BillingPortalConfigurationParams{}
	params.AddExpand("features.subscription_update.products")
	ctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params.Context = ctx
	configuration, err := s.portalConfigurations.Get(id, params)
	if err != nil {
		return nil, err
	}
	if configuration == nil || !configuration.Active {
		return nil, fmt.Errorf("portal configuration is inactive")
	}
	return configuration, nil
}

// validatePortalConfigurationForBook returns the live Pro portal configuration
// once it has been proved to expose exactly this price book's three cycle
// prices and nothing else. The caller needs the object itself so a freeze can
// derive a price-locked twin from it (see frozenPortalConfiguration).
func (h *Handler) validatePortalConfigurationForBook(
	ctx context.Context, configurationID, priceBook string,
) (*stripe.BillingPortalConfiguration, error) {
	if h.engine == nil || h.engine.Registry == nil {
		return nil, fmt.Errorf("billing registry unavailable")
	}
	cat, err := h.engine.Registry.Catalog(ctx)
	if err != nil {
		return nil, err
	}
	candidates := regionalPriceCandidates(cat.Plans, priceBook)
	if len(candidates) != 3 {
		return nil, fmt.Errorf("%s Pro prices are incomplete", priceBook)
	}
	configuration, err := h.stripe.getPortalConfiguration(ctx, configurationID)
	if err != nil {
		return nil, err
	}
	if configuration.Features == nil || configuration.Features.SubscriptionUpdate == nil {
		return nil, fmt.Errorf("subscription updates are not enabled")
	}
	products := configuration.Features.SubscriptionUpdate.Products
	if len(products) != 1 || products[0] == nil {
		return nil, fmt.Errorf("portal must expose exactly the Pro product")
	}
	if err := validatePortalPriceIsolation(configuration, products[0].Product, candidateIDs(candidates)); err != nil {
		return nil, err
	}
	return configuration, nil
}

// portalConfigurationToFreeze is the fallback when validatePortalConfigurationForBook
// fails: a hidden cycle, a price without a Stripe id, or drift in Stripe. That
// must not lock every Pro member out of cancelling, so the caller hands the
// customer only the frozen twin of this configuration — cancellation and card
// changes survive, the unproved price switch does not — and an operator is paged.
func (h *Handler) portalConfigurationToFreeze(
	ctx context.Context, configurationID, priceBook string, validationErr error,
) (*stripe.BillingPortalConfiguration, error) {
	slog.Error("billing: portal configuration failed validation; serving its frozen twin",
		"configuration", configurationID, "price_book", priceBook, "error", validationErr)
	h.alert(ctx, "billing.portal_validation."+priceBook, "warning",
		"The customer portal fell back to cancel-only",
		fmt.Sprintf("Portal configuration %s (%s price book) failed validation: %v. Members can still cancel and update "+
			"their card, but cannot switch cycles until the catalog lists all three visible Pro cycle prices with Stripe "+
			"IDs and the configuration exposes exactly those.", configurationID, priceBook, validationErr))
	live, err := h.stripe.getPortalConfiguration(ctx, configurationID)
	if err != nil {
		return nil, fmt.Errorf("validate %s portal configuration: %w (fallback: %v)", priceBook, validationErr, err)
	}
	return live, nil
}

func candidateIDs(candidates []RegionalPriceCandidate) []string {
	out := make([]string, 0, len(candidates))
	for _, candidate := range candidates {
		out = append(out, candidate.StripePriceID)
	}
	sort.Strings(out)
	return out
}

func validatePortalPriceIsolation(configuration *stripe.BillingPortalConfiguration, productID string, expected []string) error {
	if configuration.Features == nil || configuration.Features.SubscriptionCancel == nil ||
		!configuration.Features.SubscriptionCancel.Enabled {
		return fmt.Errorf("subscription cancellation is not enabled")
	}
	if configuration.Features.SubscriptionUpdate == nil ||
		!configuration.Features.SubscriptionUpdate.Enabled {
		return fmt.Errorf("subscription updates are not enabled")
	}
	allowedUpdates := configuration.Features.SubscriptionUpdate.DefaultAllowedUpdates
	if len(allowedUpdates) != 1 ||
		allowedUpdates[0] != stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdatePrice {
		return fmt.Errorf("subscription updates must allow price changes only")
	}
	products := configuration.Features.SubscriptionUpdate.Products
	if len(products) != 1 || products[0] == nil || products[0].Product != productID {
		return fmt.Errorf("portal must expose exactly the Pro product")
	}
	if products[0].AdjustableQuantity != nil && products[0].AdjustableQuantity.Enabled {
		return fmt.Errorf("subscription quantity updates must be disabled")
	}
	actual := append([]string(nil), products[0].Prices...)
	sort.Strings(actual)
	if strings.Join(actual, "|") != strings.Join(expected, "|") {
		return fmt.Errorf("Pro product must allow exactly its own three cycle prices")
	}
	return nil
}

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
			slog.Warn("billing: frozen portal configuration lookup failed", "live", live.ID, "error", err)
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
	params.Context = ctx
	iter := s.portalConfigurations.List(params)
	for iter.Next() {
		candidate := iter.BillingPortalConfiguration()
		if candidate == nil || candidate.Metadata[frozenPortalSourceMetadataKey] != liveID ||
			candidate.Metadata[frozenPortalFingerprintMetadataKey] != fingerprint {
			continue
		}
		if err := validateFrozenPortalConfiguration(candidate); err != nil {
			slog.Warn("billing: tagged frozen portal configuration rejected",
				"configuration", candidate.ID, "live", liveID, "error", err)
			continue
		}
		return candidate.ID, nil
	}
	if err := iter.Err(); err != nil {
		return "", err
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
	params := &stripe.BillingPortalConfigurationParams{Active: stripe.Bool(false)}
	ctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params.Context = ctx
	if _, err := s.portalConfigurations.Update(configuration.ID, params); err != nil {
		slog.Warn("billing: could not deactivate an unusable frozen portal configuration",
			"configuration", configuration.ID, "error", err)
	}
}

func (s *stripeAPI) createFrozenPortalConfiguration(
	ctx context.Context, live *stripe.BillingPortalConfiguration,
) (*stripe.BillingPortalConfiguration, error) {
	cancel := &stripe.BillingPortalConfigurationFeaturesSubscriptionCancelParams{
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
			cancel.CancellationReason = &stripe.BillingPortalConfigurationFeaturesSubscriptionCancelCancellationReasonParams{
				Enabled: stripe.Bool(true), Options: options,
			}
		}
	}
	params := &stripe.BillingPortalConfigurationParams{
		Active: stripe.Bool(true),
		Features: &stripe.BillingPortalConfigurationFeaturesParams{
			InvoiceHistory:      &stripe.BillingPortalConfigurationFeaturesInvoiceHistoryParams{Enabled: stripe.Bool(true)},
			PaymentMethodUpdate: &stripe.BillingPortalConfigurationFeaturesPaymentMethodUpdateParams{Enabled: stripe.Bool(true)},
			SubscriptionCancel:  cancel,
			SubscriptionUpdate:  &stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateParams{Enabled: stripe.Bool(false)},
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
		params.Features.CustomerUpdate = &stripe.BillingPortalConfigurationFeaturesCustomerUpdateParams{
			Enabled: stripe.Bool(true), AllowedUpdates: allowed,
		}
	}
	// business_profile is required unless the account carries defaults; copying
	// the live configuration's keeps the frozen portal visually identical and
	// removes that dependency.
	if live.BusinessProfile != nil {
		profileParams := &stripe.BillingPortalConfigurationBusinessProfileParams{}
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
	params.Context = bound
	return s.portalConfigurations.New(params)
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
