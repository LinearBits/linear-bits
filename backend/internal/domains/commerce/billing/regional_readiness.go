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

	"github.com/stripe/stripe-go/v82"
	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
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

func regionalPriceCandidates(plans []entitlementkit.Plan, priceBook string) []RegionalPriceCandidate {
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

func (h *Handler) accessPriceBookReady(ctx context.Context, plans []entitlementkit.Plan) bool {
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
		bound, cancel := boundStripeContext(ctx)
		price, err := s.client.V1Prices.Retrieve(bound, candidate.StripePriceID, &stripe.PriceRetrieveParams{})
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
	params := &stripe.BillingPortalConfigurationRetrieveParams{}
	params.AddExpand("features.subscription_update.products")
	ctx, cancel := boundStripeContext(ctx)
	defer cancel()
	configuration, err := s.client.V1BillingPortalConfigurations.Retrieve(ctx, id, params)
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
	if h.engine == nil || !h.engine.HasRegistry() {
		return nil, fmt.Errorf("billing registry unavailable")
	}
	cat, err := h.engine.Catalog(ctx)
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
	slog.ErrorContext(ctx, "billing: portal configuration failed validation; serving its frozen twin",
		"configuration", configurationID, "price_book", priceBook, "error", validationErr)
	h.alert(ctx, "billing.portal_validation."+priceBook, "warning",
		"The customer portal fell back to cancel-only",
		fmt.Sprintf("Portal configuration %s (%s price book) failed validation: %v. Members can still cancel and update "+
			"their card, but cannot switch cycles until the catalog lists all three visible Pro cycle prices with Stripe "+
			"IDs and the configuration exposes exactly those.", configurationID, priceBook, validationErr))
	live, err := h.stripe.getPortalConfiguration(ctx, configurationID)
	if err != nil {
		return nil, fmt.Errorf("validate %s portal configuration: %w (fallback: %w)", priceBook, validationErr, err)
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
