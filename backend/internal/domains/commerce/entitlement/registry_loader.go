package entitlement

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// loadCatalogFromDB reads the catalog. includeInactive is false on every public path;
// only Registry.CatalogAll (admin) passes true, so there is one query set and
// one code path for both.
func loadCatalogFromDB(ctx context.Context, db *database.DB, includeInactive bool) (*catalogSnapshot, error) {
	tx, err := db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	snap := &catalogSnapshot{
		Entitlements:        map[string]EntitlementDef{},
		Plans:               map[string]Plan{},
		PlanPriceAliases:    map[string]string{},
		PlanPriceAliasBooks: map[string]string{},
		PriceBookCountries:  map[string]map[string]bool{},
		Offers:              map[string]Offer{},
		Paywalls:            map[string]Paywall{},
		TokenPrices:         map[string]TokenPrice{},
		LoadedAt:            time.Now().UTC(),
	}
	var versionTS pgtype.Timestamptz
	var hasPrices, hasTokenPrices, hasCountries bool
	if err := tx.QueryRow(ctx, `
select to_regclass('billing.plan_prices') is not null, to_regclass('billing.token_prices') is not null,
       to_regclass('billing.price_book_countries') is not null, coalesce(max(v), '1970-01-01'::timestamptz) from (
  select max(updated_at) v from billing.services
  union all select max(updated_at) from billing.entitlements
  union all select max(updated_at) from billing.plans
  union all select max(updated_at) from billing.offers
) s`).Scan(&hasPrices, &hasTokenPrices, &hasCountries, &versionTS); err != nil {
		return nil, err
	}
	if versionTS.Valid {
		snap.Version = versionTS.Time.UTC().Format(time.RFC3339Nano)
	} else {
		snap.Version = strconv.FormatInt(time.Now().Unix(), 10)
	}

	rows, err := tx.Query(ctx, `
select id, name, coalesce(description,''), sort_order, active
from billing.services where ($1 or active) order by sort_order, id`, includeInactive)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var s Service
		if err := rows.Scan(&s.ID, &s.Name, &s.Description, &s.SortOrder, &s.Active); err != nil {
			rows.Close()
			return nil, err
		}
		snap.Services = append(snap.Services, s)
	}
	rows.Close()
	// rows.Next() reports false for a mid-stream failure (reset connection,
	// statement_timeout) exactly as it does for a clean end. Every loop in this
	// function therefore has to ask rows.Err(): the result is cached as THE
	// billing catalog, so a silently truncated read would hand FulfillOffer a
	// short grant-rule set and under-grant what a customer actually paid for.
	if err := rows.Err(); err != nil {
		return nil, err
	}

	rows, err = tx.Query(ctx, `
select key, service_id, kind, unit, reset_period, rollover, rollover_cap_periods,
       display_name, coalesce(description,''), active
from billing.entitlements where ($1 or active) order by key`, includeInactive)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var e EntitlementDef
		scanErr := rows.Scan(&e.Key, &e.ServiceID, &e.Kind, &e.Unit, &e.ResetPeriod, &e.Rollover,
			&e.RolloverCapPeriods, &e.DisplayName, &e.Description, &e.Active)
		if scanErr != nil {
			rows.Close()
			return nil, scanErr
		}
		snap.Entitlements[e.Key] = e
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	rows, err = tx.Query(ctx, `
select id, name, price_cents, currency, interval, coalesce(description,''),
       trial_days, highlight, sort_order, visible, active
from billing.plans where ($1 or active) order by sort_order, price_cents`, includeInactive)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var p Plan
		if err := rows.Scan(&p.ID, &p.Name, &p.PriceCents, &p.Currency, &p.Interval, &p.Description,
			&p.TrialDays, &p.Highlight, &p.SortOrder, &p.Visible, &p.Active); err != nil {
			rows.Close()
			return nil, err
		}
		snap.Plans[p.ID] = p
		snap.PlanOrder = append(snap.PlanOrder, p.ID)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if hasPrices {
		if err := loadPlanPrices(ctx, tx, snap, includeInactive); err != nil {
			return nil, err
		}
	}
	if err := loadPlanPriceAliases(ctx, tx, snap); err != nil {
		return nil, err
	}

	rows, err = tx.Query(ctx, `
select id, kind, title, coalesce(description,''), price_cents, currency,
       coalesce(stripe_price_id,''), coalesce(ref_type,''), coalesce(ref_id,''),
       max_quantity, sort_order, visible, active
from billing.offers where ($1 or active) order by sort_order, id`, includeInactive)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var o Offer
		if err := rows.Scan(&o.ID, &o.Kind, &o.Title, &o.Description, &o.PriceCents, &o.Currency,
			&o.StripePriceID, &o.RefType, &o.RefID, &o.MaxQuantity, &o.SortOrder, &o.Visible, &o.Active); err != nil {
			rows.Close()
			return nil, err
		}
		snap.Offers[o.ID] = o
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	rows, err = tx.Query(ctx, `
select id, source_kind, source_id, coalesce(entitlement_key,''), amount,
       coalesce(content_ref_type,''), coalesce(content_ref_id,'')
from billing.grant_rules order by source_kind, source_id, id`)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var rule GrantRule
		var amount pgtype.Int4
		if err := rows.Scan(&rule.ID, &rule.SourceKind, &rule.SourceID, &rule.EntitlementKey, &amount, &rule.ContentRefType, &rule.ContentRefID); err != nil {
			rows.Close()
			return nil, err
		}
		if amount.Valid {
			v := int(amount.Int32)
			rule.Amount = &v
		}
		snap.GrantRules = append(snap.GrantRules, rule)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	rows, err = tx.Query(ctx, `
select id, ref_type, ref_id, coalesce(required_entitlement,''), coalesce(required_offer_id,''), preview
from billing.paywalls`)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var p Paywall
		if err := rows.Scan(&p.ID, &p.RefType, &p.RefID, &p.RequiredEntitlement, &p.RequiredOfferID, &p.Preview); err != nil {
			rows.Close()
			return nil, err
		}
		snap.Paywalls[entitlementkit.ContentKey(p.RefType, p.RefID)] = p
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if hasTokenPrices {
		if err := loadTokenPrices(ctx, tx, snap, includeInactive); err != nil {
			return nil, err
		}
	}
	if hasCountries {
		if err := loadPriceBookCountries(ctx, tx, snap); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return snap, nil
}

// loadTokenPrices reads the priced token actions. A missing table is tolerated
// so the binary boots against a pre-222 schema; the effect is an empty price
// map, which makes every token spend a 404 rather than a guessed cost.
func loadTokenPrices(ctx context.Context, db postgres.DBTX, snap *catalogSnapshot, includeInactive bool) error {
	rows, err := db.Query(ctx, `
select action_key, target_kind, cost, display_name, coalesce(description,''), active
from billing.token_prices where ($1 or active) order by action_key`, includeInactive)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgErrUndefinedTable {
			slog.Warn("entitlement: billing.token_prices missing, token spending unavailable")
			return nil
		}
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var tp TokenPrice
		if err := rows.Scan(&tp.ActionKey, &tp.TargetKind, &tp.Cost, &tp.DisplayName, &tp.Description, &tp.Active); err != nil {
			return err
		}
		snap.TokenPrices[tp.ActionKey] = tp
	}
	return rows.Err()
}

// TokenPriceFor returns the active priced action for actionKey.
func (r *Registry) TokenPriceFor(ctx context.Context, actionKey string) (TokenPrice, bool) {
	tp, ok, _ := r.TokenPriceForE(ctx, actionKey)
	return tp, ok
}

// TokenPriceForE is TokenPriceFor with the catalog load error kept.
//
// The distinction matters wherever "no price" opens a gate. TokenPriceFor
// collapses a LOAD FAILURE into the same (zero, false) as a genuinely absent
// row, and callers that read absence as "this surface is not metered" then turn
// a transient registry outage into free, unlimited access to whatever the meter
// was protecting. Callers that fail open MUST use this form and treat a non-nil
// error as unavailable rather than as unpriced.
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
// from the database. It is the admin console's read: TokenPrices serves the
// active-only snapshot, so a row an operator deactivated — the documented kill
// switch — would drop out of the list with no way to switch it back on.
func (r *Registry) TokenPricesAll(ctx context.Context) ([]TokenPrice, error) {
	if r == nil {
		return nil, fmt.Errorf("registry unavailable")
	}
	if r.tokenPricesAllLoader == nil {
		// Memory/test registry: every cached row is live by construction.
		out := r.TokenPrices(ctx)
		for i := range out {
			out[i].Active = true
		}
		return out, nil
	}
	return r.tokenPricesAllLoader(ctx)
}

func loadTokenPricesAllFromDB(ctx context.Context, db *database.DB) ([]TokenPrice, error) {
	snap := &catalogSnapshot{TokenPrices: map[string]TokenPrice{}}
	if err := loadTokenPrices(ctx, db.Pool(), snap, true); err != nil {
		return nil, err
	}
	out := make([]TokenPrice, 0, len(snap.TokenPrices))
	for _, tp := range snap.TokenPrices {
		out = append(out, tp)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ActionKey < out[j].ActionKey })
	return out, nil
}

// loadPlanPrices attaches billing.plan_prices rows to the plans already in the
// snapshot. Loaded in the same refresh pass as billing.plans so per-interval
// price lookups stay a map read on a hot path rather than a query per plan.
//
// A missing table is tolerated so entitlement resolution remains available,
// but paid checkout fails closed because no normalized cycle can be resolved.
func loadPlanPrices(ctx context.Context, db postgres.DBTX, snap *catalogSnapshot, includeInactive bool) error {
	rows, err := db.Query(ctx, `
select plan_id, price_book, interval, price_cents, coalesce(currency, 'usd'),
       coalesce(stripe_price_id, ''), trial_days, sort_order, visible, active
from billing.plan_prices where ($1 or active) order by plan_id, sort_order, price_cents`, includeInactive)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgErrUndefinedTable {
			slog.Warn("entitlement: billing.plan_prices missing, paid checkout unavailable")
			return nil
		}
		return err
	}
	defer rows.Close()

	byPlan := make(map[string][]PlanPrice, len(snap.Plans))
	for rows.Next() {
		var planID string
		var p PlanPrice
		scanErr := rows.Scan(&planID, &p.PriceBook, &p.Interval, &p.PriceCents, &p.Currency,
			&p.StripePriceID, &p.TrialDays, &p.SortOrder, &p.Visible, &p.Active)
		if scanErr != nil {
			return scanErr
		}
		// Clients decide whether to render a cycle from this, never from the id.
		p.StripeConfigured = strings.TrimSpace(p.StripePriceID) != ""
		byPlan[planID] = append(byPlan[planID], p)
	}
	if err := rows.Err(); err != nil {
		return err
	}

	for planID, prices := range byPlan {
		plan, ok := snap.Plans[planID]
		if !ok {
			// A price row for a plan that is inactive or absent from this
			// snapshot. Dropping it is correct: the plan is not sellable.
			continue
		}
		plan.Prices = prices
		snap.Plans[planID] = plan
	}
	return nil
}

// loadPlanPriceAliases loads retired Stripe Price IDs for reverse lookup only.
func loadPlanPriceAliases(ctx context.Context, db postgres.DBTX, snap *catalogSnapshot) error {
	rows, err := db.Query(ctx, `
select stripe_price_id, plan_id, price_book
from billing.plan_price_aliases`)
	if err != nil {
		return err
	}
	defer rows.Close()

	for rows.Next() {
		var priceID, planID, priceBook string
		scanErr := rows.Scan(&priceID, &planID, &priceBook)
		if scanErr != nil {
			return scanErr
		}
		priceID = strings.TrimSpace(priceID)
		if priceID != "" {
			snap.PlanPriceAliases[priceID] = planID
			snap.PlanPriceAliasBooks[priceID] = strings.ToLower(strings.TrimSpace(priceBook))
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	return nil
}

func loadPriceBookCountries(ctx context.Context, db postgres.DBTX, snap *catalogSnapshot) error {
	rows, err := db.Query(ctx, `
select price_book, country_code
from billing.price_book_countries
where active`)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgErrUndefinedTable {
			return nil
		}
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var priceBook, countryCode string
		if err := rows.Scan(&priceBook, &countryCode); err != nil {
			return err
		}
		priceBook = strings.ToLower(strings.TrimSpace(priceBook))
		countryCode = strings.ToUpper(strings.TrimSpace(countryCode))
		if snap.PriceBookCountries[priceBook] == nil {
			snap.PriceBookCountries[priceBook] = map[string]bool{}
		}
		snap.PriceBookCountries[priceBook][countryCode] = true
	}
	return rows.Err()
}
