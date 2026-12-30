package billing

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	billingkit "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// Canonical table name constants for generic admin explorer resolution.
const (
	AdminTablePlanCatalog         = "billing.plan_catalog"
	AdminTableStripeWebhookEvents = "billing.stripe_webhook_events"
)

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

// AdminPlanPriceRow is one row of billing.plan_prices (active and inactive).
type AdminPlanPriceRow struct {
	PlanID        string
	PriceBook     string
	Interval      string
	PriceCents    int
	Currency      string
	StripePriceID string
	TrialDays     int
	SortOrder     int
	Visible       bool
	Active        bool
}

// AdminPlanPatch carries optional column updates for billing.plans.
type AdminPlanPatch struct {
	Name        *string
	Currency    *string
	Interval    *string
	Description *string
	Highlight   *bool
	SortOrder   *int
	Visible     *bool
	Active      *bool
}

// AdminTokenPricePatch carries optional updates for billing.token_prices.
type AdminTokenPricePatch struct {
	Cost        *int
	Active      *bool
	DisplayName *string
	Description *string
}

func optionalJSONRow(row pgx.Row) (json.RawMessage, error) {
	var raw []byte
	if err := row.Scan(&raw); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	return json.RawMessage(raw), nil
}

func isUndefinedTableErr(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "42P01"
}

// ListAdminPlanPrices returns all plan_prices rows (inactive included).
func ListAdminPlanPrices(ctx context.Context, q AdminQueryer) ([]AdminPlanPriceRow, error) {
	out := []AdminPlanPriceRow{}
	rows, err := q.Query(ctx, `
select plan_id, price_book, interval, price_cents, coalesce(currency, 'usd'),
       coalesce(stripe_price_id, ''), trial_days, sort_order, visible, active
from billing.plan_prices order by plan_id, sort_order, price_cents`)
	if err != nil {
		if isUndefinedTableErr(err) {
			return out, nil
		}
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var p AdminPlanPriceRow
		if err := rows.Scan(&p.PlanID, &p.PriceBook, &p.Interval, &p.PriceCents, &p.Currency,
			&p.StripePriceID, &p.TrialDays, &p.SortOrder, &p.Visible, &p.Active); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// LoadProPriceCandidates reads pro plan_prices candidates for a price book.
func LoadProPriceCandidates(ctx context.Context, tx pgx.Tx, priceBook string, includeInactive bool) ([]billingkit.RegionalPriceCandidate, error) {
	rows, err := tx.Query(ctx, `
select interval, price_cents, stripe_price_id
from billing.plan_prices
where plan_id='pro' and price_book=$1 and interval in ('week','month','year') and ($2 or active)
order by sort_order`, priceBook, includeInactive)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	candidates := make([]billingkit.RegionalPriceCandidate, 0, 3)
	for rows.Next() {
		var c billingkit.RegionalPriceCandidate
		if err := rows.Scan(&c.Interval, &c.PriceCents, &c.StripePriceID); err != nil {
			return nil, err
		}
		candidates = append(candidates, c)
	}
	return candidates, rows.Err()
}

// HasActiveAccessBook reports whether pro's access price book is active.
func HasActiveAccessBook(ctx context.Context, tx pgx.Tx) (bool, error) {
	var active bool
	err := tx.QueryRow(ctx, `select exists (
select 1 from billing.plan_prices where plan_id = 'pro' and price_book = 'access' and active)`).Scan(&active)
	return active, err
}

// HasStripePriceCollisionForPlanPrice checks stripe_price_id collisions across offers, plan_prices, and aliases.
func HasStripePriceCollisionForPlanPrice(ctx context.Context, tx pgx.Tx, stripeID, planID, priceBook, interval string) (bool, error) {
	var collision bool
	err := tx.QueryRow(ctx, `select exists (
select 1 from billing.offers where nullif(btrim(stripe_price_id),'')=$1
union all
select 1 from billing.plan_prices
where nullif(btrim(stripe_price_id),'')=$1
  and (plan_id, price_book, interval) <> ($2, $3, $4)
union all
select 1 from billing.plan_price_aliases
where stripe_price_id=$1
  and (plan_id, price_book, interval) <> ($2, $3, $4)
)`, stripeID, planID, priceBook, interval).Scan(&collision)
	return collision, err
}

// HasStripePriceCollisionForOffer checks stripe_price_id collisions across plan_prices, aliases, and other offers.
func HasStripePriceCollisionForOffer(ctx context.Context, tx pgx.Tx, stripeID, offerID string) (bool, error) {
	var collision bool
	err := tx.QueryRow(ctx, `select exists (
select 1 from billing.plan_prices where nullif(btrim(stripe_price_id),'')=$1
union all
select 1 from billing.plan_price_aliases where stripe_price_id=$1
union all
select 1 from billing.offers where nullif(btrim(stripe_price_id),'')=$1 and id <> $2
)`, stripeID, offerID).Scan(&collision)
	return collision, err
}

// PlanPriceJSONTx returns the JSON snapshot of one plan_prices row, optionally locked.
func PlanPriceJSONTx(ctx context.Context, tx pgx.Tx, planID, priceBook, interval string, lock bool) (json.RawMessage, error) {
	suffix := ""
	if lock {
		suffix = " for update"
	}
	return optionalJSONRow(tx.QueryRow(ctx,
		`select to_jsonb(pp) from billing.plan_prices pp where plan_id = $1 and price_book = $2 and interval = $3`+suffix,
		planID, priceBook, interval))
}

// UpsertPlanPriceRowTx inserts or updates one row in billing.plan_prices.
func UpsertPlanPriceRowTx(ctx context.Context, tx pgx.Tx, p AdminPlanPriceRow) error {
	_, err := tx.Exec(ctx, `
insert into billing.plan_prices
  (plan_id, price_book, interval, price_cents, currency, stripe_price_id, trial_days, sort_order, visible, active, updated_at)
values ($1,$2,$3,$4,coalesce(nullif($5,''),'usd'),nullif($6,''),$7,$8,$9,$10, now())
on conflict (plan_id, interval, price_book) do update set
  price_cents=excluded.price_cents, currency=excluded.currency,
  stripe_price_id=excluded.stripe_price_id, trial_days=excluded.trial_days,
  sort_order=excluded.sort_order, visible=excluded.visible, active=excluded.active,
  updated_at=now()`,
		p.PlanID, p.PriceBook, p.Interval, p.PriceCents, p.Currency, p.StripePriceID,
		p.TrialDays, p.SortOrder, p.Visible, p.Active)
	return err
}

// SetAccessBookActiveTx activates or deactivates the access price book rows for planID.
func SetAccessBookActiveTx(ctx context.Context, tx pgx.Tx, planID string, active bool) error {
	if !active {
		_, err := tx.Exec(ctx, `update billing.plan_prices set active = false, updated_at = now() where plan_id = $1 and price_book = 'access' and active`, planID)
		return err
	}
	_, err := tx.Exec(ctx, `update billing.plan_prices set active = true, updated_at = now() where plan_id = $1 and price_book = 'access' and interval in ('week','month','year')`, planID)
	return err
}

// AccessBookCompleteness returns (rows, configured, distinctStripeIDs) for planID's access book.
func AccessBookCompleteness(ctx context.Context, tx pgx.Tx, planID string) (rows, configured, distinctIDs int, err error) {
	err = tx.QueryRow(ctx, `
select count(*)::int,
       count(*) filter (where currency = 'usd' and visible and trial_days = 0
         and stripe_price_id is not null and (
           (interval = 'week' and price_cents = 200) or
           (interval = 'month' and price_cents = 600) or
           (interval = 'year' and price_cents = 3000)))::int,
       count(distinct nullif(btrim(stripe_price_id), ''))::int
from billing.plan_prices
where plan_id = $1 and price_book = 'access' and interval in ('week','month','year')`, planID).Scan(&rows, &configured, &distinctIDs)
	return rows, configured, distinctIDs, err
}

// DeletePlanPriceRowTx deletes one plan_prices row.
func DeletePlanPriceRowTx(ctx context.Context, tx pgx.Tx, planID, priceBook, interval string) error {
	_, err := tx.Exec(ctx, `delete from billing.plan_prices where plan_id = $1 and price_book = $2 and interval = $3`, planID, priceBook, interval)
	return err
}

// UpsertPlanTx upserts one billing.plans row and returns (before, after) JSON snapshots.
func UpsertPlanTx(ctx context.Context, tx pgx.Tx, id string, body AdminPlanPatch) (before, after json.RawMessage, err error) {
	before, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(p) from billing.plans p where id = $1 for update`, id))
	if err != nil {
		return nil, nil, err
	}
	_, err = tx.Exec(ctx, `
insert into billing.plans
  (id, name, price_cents, currency, interval, description,
   trial_days, highlight, sort_order, visible, active, updated_at)
values ($1,coalesce($2,''),0,coalesce(nullif($3,''),'usd'),coalesce(nullif($4,''),'month'),coalesce($5,''),
        0, coalesce($6,false), coalesce($7,0), coalesce($8,false), coalesce($9,false), now())
on conflict (id) do update set
  name=coalesce($2, plans.name), currency=coalesce(nullif($3,''), plans.currency),
  interval=coalesce(nullif($4,''), plans.interval), description=coalesce($5, plans.description),
  highlight=coalesce($6, plans.highlight), sort_order=coalesce($7, plans.sort_order),
  visible=coalesce($8, plans.visible), active=coalesce($9, plans.active), updated_at=now()`,
		id, body.Name, body.Currency, body.Interval, body.Description, body.Highlight,
		body.SortOrder, body.Visible, body.Active)
	if err != nil {
		return nil, nil, err
	}
	after, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(p) from billing.plans p where id = $1`, id))
	return before, after, err
}

// UpsertOfferTx upserts one billing.offers row and returns (before, after) JSON snapshots.
func UpsertOfferTx(ctx context.Context, tx pgx.Tx, id string, body entitlementkit.Offer) (before, after json.RawMessage, err error) {
	before, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(o) from billing.offers o where id = $1 for update`, id))
	if err != nil {
		return nil, nil, err
	}
	_, err = tx.Exec(ctx, `
insert into billing.offers
  (id, kind, title, description, price_cents, currency, stripe_price_id, ref_type, ref_id,
   max_quantity, sort_order, visible, active, updated_at)
values ($1,$2,$3,$4,$5,coalesce(nullif($6,''),'usd'),nullif($7,''),nullif($8,''),nullif($9,''),
        $10,$11,$12,$13, now())
on conflict (id) do update set
  kind=excluded.kind, title=excluded.title, description=excluded.description,
  price_cents=excluded.price_cents, currency=excluded.currency, stripe_price_id=excluded.stripe_price_id,
  ref_type=excluded.ref_type, ref_id=excluded.ref_id, max_quantity=excluded.max_quantity,
  sort_order=excluded.sort_order, visible=excluded.visible, active=excluded.active, updated_at=now()`,
		body.ID, body.Kind, body.Title, body.Description, body.PriceCents, body.Currency,
		body.StripePriceID, body.RefType, body.RefID, body.MaxQuantity, body.SortOrder,
		body.Visible, body.Active)
	if err != nil {
		return nil, nil, err
	}
	after, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(o) from billing.offers o where id = $1`, id))
	return before, after, err
}

// UpsertEntitlementTx upserts one billing.entitlements row and returns (before, after) JSON snapshots.
func UpsertEntitlementTx(ctx context.Context, tx pgx.Tx, key string, def entitlementkit.EntitlementDef, rolloverCapPeriods *int) (before, after json.RawMessage, err error) {
	before, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(e) from billing.entitlements e where key = $1 for update`, key))
	if err != nil {
		return nil, nil, err
	}
	_, err = tx.Exec(ctx, `
insert into billing.entitlements
  (key, service_id, kind, unit, reset_period, rollover, rollover_cap_periods,
   display_name, description, active, updated_at)
values ($1,$2,$3,coalesce($4,''),coalesce(nullif($5,''),'never'),$6,coalesce($7,0),$8,coalesce($9,''),$10, now())
on conflict (key) do update set
  service_id=excluded.service_id, kind=excluded.kind, unit=excluded.unit,
  reset_period=excluded.reset_period, rollover=excluded.rollover,
  rollover_cap_periods=coalesce($7, entitlements.rollover_cap_periods),
  display_name=excluded.display_name,
  description=excluded.description, active=excluded.active, updated_at=now()`,
		def.Key, def.ServiceID, def.Kind, def.Unit, def.ResetPeriod, def.Rollover,
		rolloverCapPeriods, def.DisplayName, def.Description, def.Active)
	if err != nil {
		return nil, nil, err
	}
	after, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(e) from billing.entitlements e where key = $1`, key))
	return before, after, err
}

// UpsertServiceTx upserts one billing.services row and returns (before, after) JSON snapshots.
func UpsertServiceTx(ctx context.Context, tx pgx.Tx, body entitlementkit.Service) (before, after json.RawMessage, err error) {
	before, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(s) from billing.services s where id = $1 for update`, body.ID))
	if err != nil {
		return nil, nil, err
	}
	_, err = tx.Exec(ctx, `
insert into billing.services (id, name, description, sort_order, active, updated_at)
values ($1,$2,coalesce($3,''),$4,$5, now())
on conflict (id) do update set
  name=excluded.name, description=excluded.description, sort_order=excluded.sort_order,
  active=excluded.active, updated_at=now()`,
		body.ID, body.Name, body.Description, body.SortOrder, body.Active)
	if err != nil {
		return nil, nil, err
	}
	after, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(s) from billing.services s where id = $1`, body.ID))
	return before, after, err
}

// UpdateTokenPriceTx updates one seeded billing.token_prices row. found=false when absent.
func UpdateTokenPriceTx(ctx context.Context, tx pgx.Tx, action string, body AdminTokenPricePatch) (before, after json.RawMessage, found bool, err error) {
	before, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(p) from billing.token_prices p where action_key = $1 for update`, action))
	if err != nil || before == nil {
		return nil, nil, false, err
	}
	if _, err := tx.Exec(ctx, `
update billing.token_prices set
  cost = coalesce($2, cost),
  active = coalesce($3, active),
  display_name = coalesce($4, display_name),
  description = coalesce($5, description),
  updated_at = now()
where action_key = $1`,
		action, body.Cost, body.Active, body.DisplayName, body.Description); err != nil {
		return nil, nil, true, err
	}
	after, err = optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(p) from billing.token_prices p where action_key = $1`, action))
	return before, after, true, err
}

// ListTokenPriceActionKeys returns all action_key values from billing.token_prices.
func ListTokenPriceActionKeys(ctx context.Context, q AdminQueryer) ([]string, error) {
	rows, err := q.Query(ctx, `select action_key from billing.token_prices`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var k string
		if err := rows.Scan(&k); err != nil {
			return nil, err
		}
		out = append(out, k)
	}
	return out, rows.Err()
}

// KnownPlanIDs returns the subset of planIDs that exist in billing.plans.
func KnownPlanIDs(ctx context.Context, tx pgx.Tx, planIDs []string) ([]string, error) {
	var known []string
	err := tx.QueryRow(ctx, `select coalesce(array_agg(id), '{}') from billing.plans where id = any($1::text[])`, planIDs).Scan(&known)
	return known, err
}

// EntitlementKindsByKeys returns key -> kind from billing.entitlements.
func EntitlementKindsByKeys(ctx context.Context, q AdminQueryer, keys []string) (map[string]string, error) {
	out := make(map[string]string, len(keys))
	if len(keys) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `select key, kind from billing.entitlements where key = any($1::text[])`, keys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var k, kind string
		if err := rows.Scan(&k, &kind); err != nil {
			return nil, err
		}
		out[k] = kind
	}
	return out, rows.Err()
}
