package entitlement

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func loadCatalogFromSource(ctx context.Context, src CatalogSource, includeInactive bool) (*catalogSnapshot, error) {
	if src == nil {
		return nil, ErrCatalogSourceUnavailable
	}
	data, err := src.LoadCatalog(ctx, includeInactive)
	if err != nil {
		return nil, err
	}
	if data == nil {
		return nil, fmt.Errorf("entitlement: empty catalog snapshot")
	}
	return &catalogSnapshot{
		Version:             data.Version,
		LoadedAt:            data.LoadedAt,
		Services:            data.Services,
		Entitlements:        data.Entitlements,
		Plans:               data.Plans,
		PlanPriceAliases:    data.PlanPriceAliases,
		PlanPriceAliasBooks: data.PlanPriceAliasBooks,
		PriceBookCountries:  data.PriceBookCountries,
		PlanOrder:           data.PlanOrder,
		Offers:              data.Offers,
		GrantRules:          data.GrantRules,
		Paywalls:            data.Paywalls,
		TokenPrices:         data.TokenPrices,
	}, nil
}

// TokenPriceFor returns the active priced action for actionKey.
func (r *Registry) TokenPriceFor(ctx context.Context, actionKey string) (TokenPrice, bool) {
	tp, ok, _ := r.TokenPriceForE(ctx, actionKey)
	return tp, ok
}

// TokenPriceForE is TokenPriceFor with the catalog load error kept.
func (r *Registry) TokenPriceForE(ctx context.Context, actionKey string) (TokenPrice, bool, error) {
	snap, err := r.Load(ctx)
	if err != nil {
		return TokenPrice{}, false, err
	}
	if snap == nil {
		return TokenPrice{}, false, fmt.Errorf("entitlement catalog unavailable")
	}
	tp, ok := snap.TokenPrices[strings.TrimSpace(actionKey)]
	return tp, ok, nil
}

// TokenPrices lists the active priced actions in a stable order.
func (r *Registry) TokenPrices(ctx context.Context) []TokenPrice {
	snap, err := r.Load(ctx)
	if err != nil || snap == nil {
		return nil
	}
	out := make([]TokenPrice, 0, len(snap.TokenPrices))
	for _, tp := range snap.TokenPrices {
		out = append(out, tp)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ActionKey < out[j].ActionKey })
	return out
}

// TokenPricesAll reads every priced action, inactive rows included, straight
// from the catalog source.
func (r *Registry) TokenPricesAll(ctx context.Context) ([]TokenPrice, error) {
	if r == nil {
		return nil, fmt.Errorf("registry unavailable")
	}
	if r.tokenPricesAllLoader == nil {
		out := r.TokenPrices(ctx)
		for i := range out {
			out[i].Active = true
		}
		return out, nil
	}
	return r.tokenPricesAllLoader(ctx)
}

// RecurringOfferIDs returns all offer IDs in the cached snapshot whose kind is
// OfferAddonRecurring.
func (r *Registry) RecurringOfferIDs(ctx context.Context) ([]string, error) {
	snap, err := r.Load(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]string, 0)
	if snap == nil {
		return out, nil
	}
	for id, offer := range snap.Offers {
		if offer.Kind == OfferAddonRecurring {
			out = append(out, id)
		}
	}
	return out, nil
}

// AllTokenPriceActionKeys returns every priced action key (including inactive)
// from the billing catalog source.
func (r *Registry) AllTokenPriceActionKeys(ctx context.Context, q database.DBTX) ([]string, error) {
	if r == nil || r.catalogSource == nil {
		return nil, ErrCatalogSourceUnavailable
	}
	return r.catalogSource.AllTokenPriceActionKeys(ctx, q)
}

var _ = (*entitlementkit.CatalogSnapshot)(nil)
