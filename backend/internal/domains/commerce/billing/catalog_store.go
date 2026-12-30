package billing

import (
	"context"
	"errors"
	"log/slog"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// pgErrUndefinedTable is SQLSTATE 42P01 — relation does not exist.
const pgErrUndefinedTable = "42P01"

// CatalogStore serves single-owner reads of the billing.* catalog tables for
// commerce/entitlement. Every transaction-aware helper accepts database.DBTX.
type CatalogStore struct {
	db *database.DB
}

// NewCatalogStore returns a CatalogStore backed by db.
func NewCatalogStore(db *database.DB) *CatalogStore {
	return &CatalogStore{db: db}
}

// LoadCatalog reads the billing catalog inside a repeatable-read snapshot.
// includeInactive is false for public paths and true only for admin reads.
func (s *CatalogStore) LoadCatalog(ctx context.Context, includeInactive bool) (*entitlementkit.CatalogSnapshot, error) {
	tx, err := s.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	snap := &entitlementkit.CatalogSnapshot{
		Entitlements:        map[string]entitlementkit.EntitlementDef{},
		Plans:               map[string]entitlementkit.Plan{},
		PlanPriceAliases:    map[string]string{},
		PlanPriceAliasBooks: map[string]string{},
		PriceBookCountries:  map[string]map[string]bool{},
		Offers:              map[string]entitlementkit.Offer{},
		Paywalls:            map[string]entitlementkit.Paywall{},
		TokenPrices:         map[string]entitlementkit.TokenPrice{},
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

	if err := loadCatalogServices(ctx, tx, snap, includeInactive); err != nil {
		return nil, err
	}
	if err := loadCatalogEntitlements(ctx, tx, snap, includeInactive); err != nil {
		return nil, err
	}
	if err := loadCatalogPlans(ctx, tx, snap, includeInactive); err != nil {
		return nil, err
	}
	if hasPrices {
		if err := loadCatalogPlanPrices(ctx, tx, snap, includeInactive); err != nil {
			return nil, err
		}
	}
	if err := loadCatalogPlanPriceAliases(ctx, tx, snap); err != nil {
		return nil, err
	}
	if err := loadCatalogOffers(ctx, tx, snap, includeInactive); err != nil {
		return nil, err
	}
	if err := loadCatalogGrantRules(ctx, tx, snap); err != nil {
		return nil, err
	}
	if err := loadCatalogPaywalls(ctx, tx, snap); err != nil {
		return nil, err
	}
	if hasTokenPrices {
		if err := loadCatalogTokenPrices(ctx, tx, snap, includeInactive); err != nil {
			return nil, err
		}
	}
	if hasCountries {
		if err := loadCatalogPriceBookCountries(ctx, tx, snap); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return snap, nil
}

func (s *CatalogStore) LoadTokenPricesAll(ctx context.Context) ([]entitlementkit.TokenPrice, error) {
	snap := &entitlementkit.CatalogSnapshot{TokenPrices: map[string]entitlementkit.TokenPrice{}}
	if err := loadCatalogTokenPrices(ctx, s.db.Pool(), snap, true); err != nil {
		return nil, err
	}
	out := make([]entitlementkit.TokenPrice, 0, len(snap.TokenPrices))
	for _, tp := range snap.TokenPrices {
		out = append(out, tp)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ActionKey < out[j].ActionKey })
	return out, nil
}

// EntitlementKind looks up the kind column for key using q (may be a pgx.Tx).
func (s *CatalogStore) EntitlementKind(ctx context.Context, q database.DBTX, key string) (string, bool, error) {
	if q == nil {
		q = s.db.Pool()
	}
	var kind string
	err := q.QueryRow(ctx, `select kind from billing.entitlements where key = $1`, key).Scan(&kind)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return kind, true, nil
}

// OfferKind looks up an offer's kind, active or not.
func (s *CatalogStore) OfferKind(ctx context.Context, q database.DBTX, offerID string) (string, bool, error) {
	if q == nil {
		q = s.db.Pool()
	}
	var kind string
	err := q.QueryRow(ctx, `select kind from billing.offers where id = $1`, offerID).Scan(&kind)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	return kind, err == nil, err
}

// EntitlementKinds looks up kind values for the given keys using q.
func (s *CatalogStore) EntitlementKinds(ctx context.Context, q database.DBTX, keys []string) (map[string]string, error) {
	out := make(map[string]string, len(keys))
	if len(keys) == 0 {
		return out, nil
	}
	if q == nil {
		q = s.db.Pool()
	}
	rows, err := q.Query(ctx, `select key, kind from billing.entitlements where key = any($1::text[])`, keys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var key, kind string
		if err := rows.Scan(&key, &kind); err != nil {
			return nil, err
		}
		out[key] = kind
	}
	return out, rows.Err()
}

// AllTokenPriceActionKeys returns every action_key in billing.token_prices,
// including deactivated rows, so historical spend summaries remain accurate.
func (s *CatalogStore) AllTokenPriceActionKeys(ctx context.Context, q database.DBTX) ([]string, error) {
	if q == nil {
		q = s.db.Pool()
	}
	rows, err := q.Query(ctx, `select action_key from billing.token_prices`)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgErrUndefinedTable {
			return []string{}, nil
		}
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, err
		}
		out = append(out, key)
	}
	return out, rows.Err()
}

func loadCatalogServices(ctx context.Context, tx pgx.Tx, snap *entitlementkit.CatalogSnapshot, includeInactive bool) error {
	rows, err := tx.Query(ctx, `
select id, name, coalesce(description,''), sort_order, active
from billing.services where ($1 or active) order by sort_order, id`, includeInactive)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var svc entitlementkit.Service
		if err := rows.Scan(&svc.ID, &svc.Name, &svc.Description, &svc.SortOrder, &svc.Active); err != nil {
			return err
		}
		snap.Services = append(snap.Services, svc)
	}
	return rows.Err()
}

func loadCatalogEntitlements(ctx context.Context, tx pgx.Tx, snap *entitlementkit.CatalogSnapshot, includeInactive bool) error {
	rows, err := tx.Query(ctx, `
select key, service_id, kind, unit, reset_period, rollover, rollover_cap_periods,
       display_name, coalesce(description,''), active
from billing.entitlements where ($1 or active) order by key`, includeInactive)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var e entitlementkit.EntitlementDef
		if err := rows.Scan(&e.Key, &e.ServiceID, &e.Kind, &e.Unit, &e.ResetPeriod, &e.Rollover,
			&e.RolloverCapPeriods, &e.DisplayName, &e.Description, &e.Active); err != nil {
			return err
		}
		snap.Entitlements[e.Key] = e
	}
	return rows.Err()
}

func loadCatalogPlans(ctx context.Context, tx pgx.Tx, snap *entitlementkit.CatalogSnapshot, includeInactive bool) error {
	rows, err := tx.Query(ctx, `
select id, name, price_cents, currency, interval, coalesce(description,''),
       trial_days, highlight, sort_order, visible, active
from billing.plans where ($1 or active) order by sort_order, price_cents`, includeInactive)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var p entitlementkit.Plan
		if err := rows.Scan(&p.ID, &p.Name, &p.PriceCents, &p.Currency, &p.Interval, &p.Description,
			&p.TrialDays, &p.Highlight, &p.SortOrder, &p.Visible, &p.Active); err != nil {
			return err
		}
		snap.Plans[p.ID] = p
		snap.PlanOrder = append(snap.PlanOrder, p.ID)
	}
	return rows.Err()
}

func loadCatalogOffers(ctx context.Context, tx pgx.Tx, snap *entitlementkit.CatalogSnapshot, includeInactive bool) error {
	rows, err := tx.Query(ctx, `
select id, kind, title, coalesce(description,''), price_cents, currency,
       coalesce(stripe_price_id,''), coalesce(ref_type,''), coalesce(ref_id,''),
       max_quantity, sort_order, visible, active
from billing.offers where ($1 or active) order by sort_order, id`, includeInactive)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var o entitlementkit.Offer
		if err := rows.Scan(&o.ID, &o.Kind, &o.Title, &o.Description, &o.PriceCents, &o.Currency,
			&o.StripePriceID, &o.RefType, &o.RefID, &o.MaxQuantity, &o.SortOrder, &o.Visible, &o.Active); err != nil {
			return err
		}
		snap.Offers[o.ID] = o
	}
	return rows.Err()
}

func loadCatalogGrantRules(ctx context.Context, tx pgx.Tx, snap *entitlementkit.CatalogSnapshot) error {
	rows, err := tx.Query(ctx, `
select id, source_kind, source_id, coalesce(entitlement_key,''), amount,
       coalesce(content_ref_type,''), coalesce(content_ref_id,'')
from billing.grant_rules order by source_kind, source_id, id`)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var rule entitlementkit.GrantRule
		var amount pgtype.Int4
		if err := rows.Scan(&rule.ID, &rule.SourceKind, &rule.SourceID, &rule.EntitlementKey, &amount, &rule.ContentRefType, &rule.ContentRefID); err != nil {
			return err
		}
		if amount.Valid {
			v := int(amount.Int32)
			rule.Amount = &v
		}
		snap.GrantRules = append(snap.GrantRules, rule)
	}
	return rows.Err()
}

func loadCatalogPaywalls(ctx context.Context, tx pgx.Tx, snap *entitlementkit.CatalogSnapshot) error {
	rows, err := tx.Query(ctx, `
select id, ref_type, ref_id, coalesce(required_entitlement,''), coalesce(required_offer_id,''), preview
from billing.paywalls`)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var p entitlementkit.Paywall
		if err := rows.Scan(&p.ID, &p.RefType, &p.RefID, &p.RequiredEntitlement, &p.RequiredOfferID, &p.Preview); err != nil {
			return err
		}
		snap.Paywalls[entitlementkit.ContentKey(p.RefType, p.RefID)] = p
	}
	return rows.Err()
}

func loadCatalogTokenPrices(ctx context.Context, q database.DBTX, snap *entitlementkit.CatalogSnapshot, includeInactive bool) error {
	rows, err := q.Query(ctx, `
select action_key, target_kind, cost, display_name, coalesce(description,''), active
from billing.token_prices where ($1 or active) order by action_key`, includeInactive)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgErrUndefinedTable {
			slog.WarnContext(ctx, "billing: billing.token_prices missing, token spending unavailable")
			return nil
		}
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var tp entitlementkit.TokenPrice
		if err := rows.Scan(&tp.ActionKey, &tp.TargetKind, &tp.Cost, &tp.DisplayName, &tp.Description, &tp.Active); err != nil {
			return err
		}
		snap.TokenPrices[tp.ActionKey] = tp
	}
	return rows.Err()
}

func loadCatalogPlanPrices(ctx context.Context, q database.DBTX, snap *entitlementkit.CatalogSnapshot, includeInactive bool) error {
	rows, err := q.Query(ctx, `
select plan_id, price_book, interval, price_cents, coalesce(currency, 'usd'),
       coalesce(stripe_price_id, ''), trial_days, sort_order, visible, active
from billing.plan_prices where ($1 or active) order by plan_id, sort_order, price_cents`, includeInactive)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgErrUndefinedTable {
			slog.WarnContext(ctx, "billing: billing.plan_prices missing, paid checkout unavailable")
			return nil
		}
		return err
	}
	defer rows.Close()
	byPlan := make(map[string][]entitlementkit.PlanPrice, len(snap.Plans))
	for rows.Next() {
		var planID string
		var p entitlementkit.PlanPrice
		if err := rows.Scan(&planID, &p.PriceBook, &p.Interval, &p.PriceCents, &p.Currency,
			&p.StripePriceID, &p.TrialDays, &p.SortOrder, &p.Visible, &p.Active); err != nil {
			return err
		}
		p.StripeConfigured = strings.TrimSpace(p.StripePriceID) != ""
		byPlan[planID] = append(byPlan[planID], p)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	for planID, prices := range byPlan {
		plan, ok := snap.Plans[planID]
		if !ok {
			continue
		}
		plan.Prices = prices
		snap.Plans[planID] = plan
	}
	return nil
}

func loadCatalogPlanPriceAliases(ctx context.Context, q database.DBTX, snap *entitlementkit.CatalogSnapshot) error {
	rows, err := q.Query(ctx, `
select stripe_price_id, plan_id, price_book
from billing.plan_price_aliases`)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var priceID, planID, priceBook string
		if err := rows.Scan(&priceID, &planID, &priceBook); err != nil {
			return err
		}
		priceID = strings.TrimSpace(priceID)
		if priceID != "" {
			snap.PlanPriceAliases[priceID] = planID
			snap.PlanPriceAliasBooks[priceID] = strings.ToLower(strings.TrimSpace(priceBook))
		}
	}
	return rows.Err()
}

func loadCatalogPriceBookCountries(ctx context.Context, q database.DBTX, snap *entitlementkit.CatalogSnapshot) error {
	rows, err := q.Query(ctx, `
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
