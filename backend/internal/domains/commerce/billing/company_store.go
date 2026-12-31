package billing

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// CompanyStore is the Postgres side of the Enterprise plan.
type CompanyStore struct {
	pool              *pgxpool.Pool
	profiles          ProfileStore
	checkoutSlotsOnce sync.Once
	checkoutSlots     chan struct{}
}

// NewCompanyStore reads and writes company plans through db.
func NewCompanyStore(db *database.DB, opts ...CompanyStoreOption) *CompanyStore {
	s := &CompanyStore{pool: db.Pool()}
	for _, opt := range opts {
		if opt != nil {
			opt(s)
		}
	}
	return s
}

type companyDB interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

const companyColumns = `
a.id::text, a.name, a.billing_mode, a.subscription_status, coalesce(a.billing_interval, ''),
a.seats, a.price_cap_seats, coalesce(a.unit_cents, 0), coalesce(a.currency, ''),
coalesce(a.stripe_customer_id, ''), coalesce(a.stripe_subscription_id, ''),
a.current_period_end, a.cancel_at_period_end, a.past_due_since,
a.access_revoked_through, a.access_until, coalesce(a.auto_join_domain, ''), a.created_at`

func companyFields(c *CompanyAccount) []any {
	return []any{
		&c.ID, &c.Name, &c.BillingMode, &c.Status, &c.Interval,
		&c.Seats, &c.PriceCapSeats, &c.UnitCents, &c.Currency,
		&c.StripeCustomerID, &c.StripeSubscriptionID,
		&c.CurrentPeriodEnd, &c.CancelAtPeriodEnd, &c.PastDueSince,
		&c.AccessRevokedThrough, &c.AccessUntil, &c.AutoJoinDomain, &c.CreatedAt,
	}
}

func oneCompany(ctx context.Context, db companyDB, where string, args ...any) (*CompanyAccount, error) {
	var c CompanyAccount
	err := db.QueryRow(ctx, `select `+companyColumns+` from billing.company_accounts a `+where, args...).Scan(companyFields(&c)...)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// lockCompany serializes every change to one company's seats, people and plan.
func lockCompany(ctx context.Context, tx pgx.Tx, companyID string) (*CompanyAccount, error) {
	c, err := oneCompany(ctx, tx, `where a.id = $1::uuid for update`, companyID)
	if err == nil && c == nil {
		return nil, ErrCompanyNotFound
	}
	return c, err
}

// seatsUsed counts the people holding a seat and the open invitations, each of
// which holds one until it is accepted, revoked or expires.
func seatsUsed(ctx context.Context, db companyDB, companyID string) (int, error) {
	var used int
	err := db.QueryRow(ctx, `select `+seatsUsedSQL("$1::uuid"), companyID).Scan(&used)
	return used, err
}

func seatsUsedSQL(companyID string) string {
	return `(select count(*) from billing.company_members sm where sm.company_id = ` + companyID + ` and sm.has_seat)
     + (select count(*) from billing.company_invitations si
         where si.company_id = ` + companyID + ` and si.accepted_at is null and si.revoked_at is null and si.expires_at > now())`
}

// SeatsUsed is seatsUsed outside a transaction.
func (s *CompanyStore) SeatsUsed(ctx context.Context, companyID string) (int, error) {
	return seatsUsed(ctx, s.pool, companyID)
}

const seatPriceColumns = `"interval", unit_cents, currency, min_seats, price_cap_seats,
coalesce(stripe_price_id, ''), coalesce(stripe_product_id, ''), active, updated_at`

func scanSeatPrice(row pgx.Row) (SeatPrice, error) {
	var p SeatPrice
	err := row.Scan(&p.Interval, &p.UnitCents, &p.Currency, &p.MinSeats, &p.PriceCapSeats,
		&p.StripePriceID, &p.StripeProductID, &p.Active, &p.UpdatedAt)
	return p, err
}

// SeatPrices lists the seat price of each billing cycle, monthly first.
func (s *CompanyStore) SeatPrices(ctx context.Context) ([]SeatPrice, error) {
	rows, err := s.pool.Query(ctx, `select `+seatPriceColumns+` from billing.seat_prices order by "interval"`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (SeatPrice, error) { return scanSeatPrice(row) })
}

// SaveSeatPrice replaces the price of one billing cycle.
func (s *CompanyStore) SaveSeatPrice(ctx context.Context, p SeatPrice) (SeatPrice, error) {
	return scanSeatPrice(s.pool.QueryRow(ctx, `
insert into billing.seat_prices
  ("interval", unit_cents, currency, min_seats, price_cap_seats, stripe_price_id, stripe_product_id, active)
values ($1, $2, $3, $4, $5, nullif($6, ''), nullif($7, ''), $8)
on conflict ("interval") do update set
  unit_cents = excluded.unit_cents, currency = excluded.currency, min_seats = excluded.min_seats,
  price_cap_seats = excluded.price_cap_seats, stripe_price_id = excluded.stripe_price_id,
  stripe_product_id = excluded.stripe_product_id, active = excluded.active, updated_at = now()
returning `+seatPriceColumns,
		p.Interval, p.UnitCents, p.Currency, p.MinSeats, p.PriceCapSeats, p.StripePriceID, p.StripeProductID, p.Active))
}

// ByID returns the company, or nil.
func (s *CompanyStore) ByID(ctx context.Context, companyID string) (*CompanyAccount, error) {
	if _, ok := database.ResourceUUID(companyID); !ok {
		return nil, nil
	}
	return oneCompany(ctx, s.pool, `where a.id = $1::uuid`, companyID)
}

// ByStripeCustomer returns the company billed through customerID, or nil.
func (s *CompanyStore) ByStripeCustomer(ctx context.Context, customerID string) (*CompanyAccount, error) {
	if strings.TrimSpace(customerID) == "" {
		return nil, nil
	}
	return oneCompany(ctx, s.pool, `where a.stripe_customer_id = $1`, customerID)
}

// ForMember returns the company profileID belongs to and their place in it, or
// nils.
func (s *CompanyStore) ForMember(ctx context.Context, profileID string) (*CompanyAccount, *CompanyMember, error) {
	return companyForMember(ctx, s.pool, profileID)
}

func companyForMember(ctx context.Context, db companyDB, profileID string) (*CompanyAccount, *CompanyMember, error) {
	var c CompanyAccount
	m := CompanyMember{ProfileID: profileID}
	err := db.QueryRow(ctx, `
select `+companyColumns+`, m.role, m.has_seat, m.joined_at
from billing.company_members m join billing.company_accounts a on a.id = m.company_id
where m.profile_id = $1::uuid`, profileID).Scan(append(companyFields(&c), &m.Role, &m.HasSeat, &m.JoinedAt)...)
	if database.IsNoRows(err) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	m.CompanyID = c.ID
	return &c, &m, nil
}

// CreateDraft starts a company with profileID as its owner. It has no seats and
// gives no access until its subscription is paid.
func (s *CompanyStore) CreateDraft(ctx context.Context, profileID, name string) (*CompanyAccount, error) {
	var created *CompanyAccount
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		var id string
		if err := tx.QueryRow(ctx, `
insert into billing.company_accounts (name, created_by_profile_id) values ($1, $2::uuid) returning id::text`,
			name, profileID).Scan(&id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
insert into billing.company_members (profile_id, company_id, role) values ($1::uuid, $2::uuid, 'owner')`,
			profileID, id); err != nil {
			if database.IsUniqueViolation(err) {
				return ErrAlreadyInCompany
			}
			return err
		}
		var err error
		created, err = oneCompany(ctx, tx, `where a.id = $1::uuid`, id)
		return err
	})
	return created, err
}

// DeleteDraft removes a company that never had a plan.
func (s *CompanyStore) DeleteDraft(ctx context.Context, companyID string) error {
	tag, err := s.pool.Exec(ctx, `
delete from billing.company_accounts
where id = $1::uuid and billing_mode = 'stripe'
  and (stripe_subscription_id is null or subscription_status in ('incomplete', 'incomplete_expired'))`, companyID)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrCompanyHasPlan
	}
	return err
}

// Rename changes the company's display name.
func (s *CompanyStore) Rename(ctx context.Context, companyID, name string) error {
	_, err := s.pool.Exec(ctx, `
update billing.company_accounts set name = $2, updated_at = now() where id = $1::uuid`, companyID, name)
	return err
}

// ChangeAutoJoinDomain lets people with a verified address on domain join by
// themselves; an empty domain turns that off. A company without access gives
// its domain up to one that asks for it.
func (s *CompanyStore) ChangeAutoJoinDomain(ctx context.Context, companyID, domain string) error {
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `
update billing.company_accounts set auto_join_domain = null, updated_at = now()
where auto_join_domain = $2 and id <> $1::uuid and (access_until is null or access_until <= now())`,
			companyID, domain); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
update billing.company_accounts set auto_join_domain = nullif($2, ''), updated_at = now() where id = $1::uuid`,
			companyID, domain)
		return err
	})
	if database.IsUniqueViolation(err) {
		return ErrCompanyDomainTaken
	}
	return err
}

// BindStripeCustomer records the company's Stripe customer once. Concurrent
// first checkouts agree on whichever was bound first.
func (s *CompanyStore) BindStripeCustomer(ctx context.Context, companyID, customerID string) (string, error) {
	var bound string
	err := s.pool.QueryRow(ctx, `
update billing.company_accounts
set stripe_customer_id = coalesce(stripe_customer_id, $2), updated_at = now()
where id = $1::uuid returning stripe_customer_id`, companyID, customerID).Scan(&bound)
	if database.IsNoRows(err) {
		return "", ErrCompanyNotFound
	}
	return bound, err
}

func (s *CompanyStore) acquireCheckoutSlot(ctx context.Context) (func(), error) {
	s.checkoutSlotsOnce.Do(func() {
		maxConcurrent := 1
		if s.pool != nil && s.pool.Config() != nil {
			if n := int(s.pool.Config().MaxConns / 2); n > maxConcurrent {
				maxConcurrent = n
			}
		}
		s.checkoutSlots = make(chan struct{}, maxConcurrent)
	})
	select {
	case s.checkoutSlots <- struct{}{}:
		return func() { <-s.checkoutSlots }, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// WithCheckoutLock runs fn while no other request can open, close or discard a
// checkout for the company. It holds a session-level advisory lock on a
// dedicated pooled connection with no open Postgres transaction, so Stripe HTTP
// calls inside fn never hold an idle-in-transaction lock.
func (s *CompanyStore) WithCheckoutLock(
	ctx context.Context, companyID string, fn func(company *CompanyAccount, seated int) error,
) error {
	lockCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	releaseSlot, err := s.acquireCheckoutSlot(lockCtx)
	if err != nil {
		return err
	}
	defer releaseSlot()
	conn, err := s.pool.Acquire(lockCtx)
	if err != nil {
		return err
	}
	if _, err := conn.Exec(lockCtx, `
select pg_advisory_lock(hashtextextended('billing.company_checkout:' || $1, 0))`, companyID); err != nil {
		dropLeaseConn(context.Background(), conn)
		return err
	}
	defer func() {
		unlockCtx, unlockCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer unlockCancel()
		if _, err := conn.Exec(unlockCtx, `
select pg_advisory_unlock(hashtextextended('billing.company_checkout:' || $1, 0))`, companyID); err != nil {
			dropLeaseConn(context.Background(), conn)
			return
		}
		conn.Release()
	}()
	company, err := oneCompany(ctx, conn, `where a.id = $1::uuid`, companyID)
	if err != nil {
		return err
	}
	if company == nil {
		return ErrCompanyNotFound
	}
	var seated int
	if err := conn.QueryRow(ctx, `
select count(*) from billing.company_members where company_id = $1::uuid and has_seat`, companyID).Scan(&seated); err != nil {
		return err
	}
	return fn(company, seated)
}

// UpdateBilling loads the company under its row lock, lets apply compute its
// next billing state with the seats in use, and stores the result. apply may
// call Stripe: holding the lock is what keeps a seat from being handed out
// between the count and the change. A nil result leaves the company as it is.
func (s *CompanyStore) UpdateBilling(
	ctx context.Context, companyID string,
	apply func(current CompanyAccount, used int) (*CompanyAccount, error),
) (before, after *CompanyAccount, err error) {
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		current, err := lockCompany(ctx, tx, companyID)
		if err != nil {
			return err
		}
		before = current
		used, err := seatsUsed(ctx, tx, companyID)
		if err != nil {
			return err
		}
		next, err := apply(*current, used)
		if err != nil {
			return err
		}
		if next == nil {
			after = current
			return nil
		}
		next.AccessUntil = companyAccessUntil(*next)
		_, err = tx.Exec(ctx, `
update billing.company_accounts set
  name = $2, subscription_status = $3, billing_interval = nullif($4, ''), seats = $5, price_cap_seats = $6,
  unit_cents = nullif($7, 0), currency = nullif($8, ''), stripe_subscription_id = nullif($9, ''),
  current_period_end = $10, cancel_at_period_end = $11, past_due_since = $12,
  access_revoked_through = $13, access_until = $14, synced_at = now(), updated_at = now()
where id = $1::uuid`,
			companyID, next.Name, next.Status, next.Interval, next.Seats, next.PriceCapSeats,
			next.UnitCents, next.Currency, next.StripeSubscriptionID,
			next.CurrentPeriodEnd, next.CancelAtPeriodEnd, next.PastDueSince,
			next.AccessRevokedThrough, next.AccessUntil)
		after = next
		return err
	})
	if err != nil {
		return nil, nil, err
	}
	return before, after, nil
}

// StaleCompanies lists companies whose subscription Stripe has sent nothing
// about since quietSince, leaving out those whose last re-read just failed.
func (s *CompanyStore) StaleCompanies(ctx context.Context, quietSince time.Time, limit int) ([]CompanyAccount, error) {
	rows, err := s.pool.Query(ctx, `
select `+companyColumns+` from billing.company_accounts a
where a.stripe_subscription_id is not null
  and a.subscription_status in ('active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused')
  and (a.synced_at is null or a.synced_at < $1)
  and (a.reconcile_after is null or a.reconcile_after <= now())
order by a.synced_at nulls first limit $2`, quietSince, limit)
	if err != nil {
		return nil, err
	}
	return collectCompanies(rows)
}

// DeferReconcile keeps a company that could not be re-read out of the way of
// the rest for a day.
func (s *CompanyStore) DeferReconcile(ctx context.Context, companyID string) error {
	_, err := s.pool.Exec(ctx, `
update billing.company_accounts set reconcile_after = now() + interval '1 day' where id = $1::uuid`, companyID)
	return err
}

func collectCompanies(rows pgx.Rows) ([]CompanyAccount, error) {
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (CompanyAccount, error) {
		var c CompanyAccount
		err := row.Scan(companyFields(&c)...)
		return c, err
	})
}

// CompanySummary is one row of the staff list.
type CompanySummary struct {
	CompanyAccount
	OwnerEmail string
	// HasOwner is false until the owner accepts their invitation.
	HasOwner  bool
	Members   int
	SeatsUsed int
}

// Companies lists every company, newest first.
func (s *CompanyStore) Companies(ctx context.Context, limit int) ([]CompanySummary, error) {
	if s.profiles == nil {
		return nil, ErrProfileStoreUnavailable
	}
	rows, err := s.pool.Query(ctx, `
select `+companyColumns+`,
  coalesce((select m.profile_id::text from billing.company_members m
             where m.company_id = a.id and m.role = 'owner' limit 1), ''),
  coalesce((select i.email from billing.company_invitations i
             where i.company_id = a.id and i.role = 'owner' and i.accepted_at is null and i.revoked_at is null
             order by i.created_at desc limit 1), ''),
  (select count(*) from billing.company_members m where m.company_id = a.id),
  `+seatsUsedSQL("a.id")+`,
  exists (select 1 from billing.company_members m where m.company_id = a.id and m.role = 'owner')
from billing.company_accounts a order by a.created_at desc limit $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []CompanySummary
	var ownerIDs []string
	var inviteEmails []string
	for rows.Next() {
		var c CompanySummary
		var ownerID, inviteEmail string
		if err := rows.Scan(append(companyFields(&c.CompanyAccount), &ownerID, &inviteEmail, &c.Members, &c.SeatsUsed, &c.HasOwner)...); err != nil {
			return nil, err
		}
		if ownerID != "" {
			ownerIDs = append(ownerIDs, ownerID)
		}
		c.OwnerEmail = ownerID
		inviteEmails = append(inviteEmails, inviteEmail)
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	contacts, err := s.profiles.ProfileContactsByIDs(ctx, s.pool, ownerIDs)
	if err != nil {
		return nil, err
	}
	for i := range out {
		if ownerID := out[i].OwnerEmail; ownerID != "" {
			out[i].OwnerEmail = contacts[ownerID].Email
		} else {
			out[i].OwnerEmail = inviteEmails[i]
		}
	}
	return out, nil
}

// CreateInvoiced stores a company that pays by invoice, with access until
// endsAt and an open invitation for its owner.
func (s *CompanyStore) CreateInvoiced(
	ctx context.Context, actorID, name string, seats, capSeats int, endsAt time.Time, owner NewInvitation,
) (*CompanyAccount, error) {
	var created *CompanyAccount
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		var id string
		if err := tx.QueryRow(ctx, `
insert into billing.company_accounts
  (name, billing_mode, subscription_status, seats, price_cap_seats, current_period_end, access_until, created_by_profile_id)
values ($1, 'invoice', 'active', $2, $3, $4, $4, $5::uuid) returning id::text`,
			name, seats, capSeats, endsAt, actorID).Scan(&id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
insert into billing.company_invitations (company_id, email, role, token_hash, invited_by_profile_id, expires_at)
values ($1::uuid, $2, 'owner', $3, $4::uuid, now() + $5::interval)`,
			id, owner.Email, owner.TokenHash, actorID, companyInvitationTTL); err != nil {
			return err
		}
		var err error
		created, err = oneCompany(ctx, tx, `where a.id = $1::uuid`, id)
		return err
	})
	return created, err
}
