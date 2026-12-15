package billing

import (
	"context"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/shared/clientip"
)

const (
	PriceBookStandard = "standard"
	PriceBookAccess   = "access"
)

func normalizePriceBook(raw string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case PriceBookStandard:
		return PriceBookStandard, true
	case PriceBookAccess:
		return PriceBookAccess, true
	default:
		return "", false
	}
}

func (h *Handler) pricingContext(r *http.Request) entitlement.PricingContext {
	ctx := entitlement.PricingContext{
		PriceBook:    PriceBookStandard,
		BaseCurrency: "usd",
		AutomaticTax: stripeAutomaticTaxEnabled(),
	}
	country, trusted := clientip.TrustedCountry(r)
	if !trusted {
		return ctx
	}
	ctx.CountryCode = &country
	if !h.regionalAccessPricing || !h.countryEligibleForPriceBook(r.Context(), PriceBookAccess, country) {
		return ctx
	}
	ctx.PriceBook = PriceBookAccess
	ctx.AdaptivePricing = true
	return ctx
}

func (h *Handler) countryEligibleForPriceBook(ctx context.Context, priceBook, country string) bool {
	if h.countryPriceBookLookup != nil {
		return h.countryPriceBookLookup(ctx, priceBook, country)
	}
	return h.engine != nil && h.engine.Registry != nil &&
		h.engine.Registry.CountryEligibleForPriceBook(ctx, priceBook, country)
}
