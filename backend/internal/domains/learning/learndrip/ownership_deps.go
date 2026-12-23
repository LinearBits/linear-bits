package learndrip

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// ProfileCandidate holds narrow eligibility fields read from domains/identity/profile.
type ProfileCandidate struct {
	ID              string
	Email           string
	DisplayName     string
	EmailVerifiedAt *time.Time
	IsAnonymous     bool
	AccountStatus   string
}

// QuietActivity holds the last activity day and instant for a quiet profile.
type QuietActivity struct {
	ProfileID    string
	LastDay      time.Time
	LastActiveAt time.Time
}

// ProfilePort reads profile eligibility state owned by domains/identity/profile.
type ProfilePort interface {
	DripProfilesByIDs(ctx context.Context, ids []string) (map[string]ProfileCandidate, error)
	ActiveProfilePaidStatus(ctx context.Context, ids []string, now time.Time) (map[string]bool, error)
	ListYearOfferProfileCandidates(ctx context.Context, now time.Time, held []string, limit int) ([]ProfileCandidate, error)
}

// AuthPort verifies email ownership via domains/identity/auth.
type AuthPort interface {
	VerifiedEmailIdentityProfileIDs(ctx context.Context, emailsByProfile map[string]string) (map[string]bool, error)
}

// LearningPort reads activity state owned by domains/learning/learning.
type LearningPort interface {
	RanCodeProfileIDs(ctx context.Context, profileIDs []string) (map[string]bool, error)
	ListQuietActivityProfiles(ctx context.Context, cutoff time.Time) ([]QuietActivity, error)
}

// BillingPort reads subscription events owned by domains/commerce/billing.
type BillingPort interface {
	ListCanceledProProfiles(ctx context.Context, before time.Time, heldIDs []string, limit int) ([]string, error)
}

// EntitlementPort reads meter balances and ledger owned by domains/commerce/entitlement.
type EntitlementPort interface {
	ListQuotaExhaustedProfiles(ctx context.Context, now time.Time, heldIDs []string, limit int) ([]string, error)
}

// WorkerOption configures cross-domain ownership ports on Worker.
type WorkerOption func(*Worker)

// WithOwnershipPorts wires profile, auth, and learning ports into Worker.
func WithOwnershipPorts(profiles ProfilePort, auth AuthPort, learning LearningPort) WorkerOption {
	return func(w *Worker) {
		w.profiles = profiles
		w.auth = auth
		w.learning = learning
	}
}

// WithBillingPorts wires billing and entitlement ports into Worker.
func WithBillingPorts(billing BillingPort, entitlement EntitlementPort) WorkerOption {
	return func(w *Worker) {
		w.billing = billing
		w.entitlement = entitlement
	}
}

func (w *Worker) requirePorts() error {
	if w.profiles == nil || w.auth == nil || w.learning == nil {
		return errors.New("learndrip ownership ports not configured")
	}
	return nil
}

func (w *Worker) filterEligibleProfiles(
	ctx context.Context,
	now time.Time,
	ids []string,
	requireUnpaid bool,
	requireNotMailedToday bool,
) ([]ProfileCandidate, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	profs, err := w.profiles.DripProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	optedOut, err := w.optedOutSet(ctx, ids)
	if err != nil {
		return nil, err
	}
	var mailedToday map[string]bool
	if requireNotMailedToday {
		mailedToday, err = w.mailedTodaySet(ctx, ids, now)
		if err != nil {
			return nil, err
		}
	}
	var paid map[string]bool
	if requireUnpaid {
		paid, err = w.profiles.ActiveProfilePaidStatus(ctx, ids, now)
		if err != nil {
			return nil, err
		}
	}
	needVerify := make(map[string]string)
	for _, id := range ids {
		p, ok := profs[id]
		if !ok || p.IsAnonymous || p.AccountStatus != "active" || strings.TrimSpace(p.Email) == "" {
			continue
		}
		if optedOut[id] || (requireNotMailedToday && mailedToday[id]) || (requireUnpaid && paid[id]) {
			continue
		}
		if p.EmailVerifiedAt == nil {
			needVerify[id] = p.Email
		}
	}
	verifiedIDs, err := w.auth.VerifiedEmailIdentityProfileIDs(ctx, needVerify)
	if err != nil {
		return nil, err
	}
	out := make([]ProfileCandidate, 0, len(ids))
	for _, id := range ids {
		p, ok := profs[id]
		if !ok || p.IsAnonymous || p.AccountStatus != "active" || strings.TrimSpace(p.Email) == "" {
			continue
		}
		if optedOut[id] || (requireNotMailedToday && mailedToday[id]) || (requireUnpaid && paid[id]) {
			continue
		}
		if p.EmailVerifiedAt == nil && !verifiedIDs[id] {
			continue
		}
		out = append(out, p)
	}
	return out, nil
}

// nextEligible returns up to one page of mailable accounts. list reads candidates
// in due order, leaving out the ids it is given, and unsent drops those already
// mailed. Other domains own what makes an account mailable, so that is checked
// after the read: it goes on until the page is full or list runs out, or
// accounts that can never be mailed would hide everyone behind them.
func (w *Worker) nextEligible(
	ctx context.Context,
	now time.Time,
	held []string,
	list func(exclude []string, limit int) ([]string, error),
	unsent func(ids []string) ([]string, error),
	requireUnpaid, requireNotMailedToday bool,
) ([]ProfileCandidate, error) {
	exclude := slices.Clone(held)
	batch := w.limit() * 4
	var out []ProfileCandidate
	for len(out) < w.limit() {
		ids, err := list(exclude, batch)
		if err != nil {
			return nil, err
		}
		open := ids
		if unsent != nil && len(ids) > 0 {
			if open, err = unsent(ids); err != nil {
				return nil, err
			}
		}
		eligible, err := w.filterEligibleProfiles(ctx, now, open, requireUnpaid, requireNotMailedToday)
		if err != nil {
			return nil, err
		}
		out = append(out, eligible...)
		if len(ids) < batch {
			break
		}
		exclude = append(exclude, ids...)
	}
	return out[:min(len(out), w.limit())], nil
}

// without returns ids less the ones query reports, given ids as $1.
func (w *Worker) without(ctx context.Context, ids []string, query string, args ...any) ([]string, error) {
	rows, err := w.pool.Query(ctx, query, append([]any{ids}, args...)...)
	if err != nil {
		return nil, err
	}
	found, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, err
	}
	drop := idSet(found)
	return slices.DeleteFunc(slices.Clone(ids), func(id string) bool { return drop[id] }), nil
}

func (w *Worker) optedOutSet(ctx context.Context, ids []string) (map[string]bool, error) {
	out := make(map[string]bool)
	rows, err := w.pool.Query(ctx, `
select dp.profile_id::text
from public.learning_drip_preferences dp
where dp.profile_id = any($1::uuid[]) and dp.opted_out_at is not null`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = true
	}
	return out, rows.Err()
}

func (w *Worker) mailedTodaySet(ctx context.Context, ids []string, now time.Time) (map[string]bool, error) {
	out := make(map[string]bool)
	rows, err := w.pool.Query(ctx, `
select distinct id::text from (
  select lm.profile_id as id from public.learning_lifecycle_mail lm
  where lm.profile_id = any($1::uuid[])
    and lm.sent_on = ($2::timestamptz at time zone 'utc')::date
  union all
  select wo.profile_id as id from public.learning_winback_offer wo
  where wo.profile_id = any($1::uuid[])
    and (wo.sent_at at time zone 'utc')::date = ($2::timestamptz at time zone 'utc')::date
  union all
  select dm.profile_id as id from public.learning_onboarding_drip dm
  where dm.profile_id = any($1::uuid[])
    and ($2::timestamptz at time zone 'utc')::date in (
      (dm.recall_sent_at at time zone 'utc')::date,
      (dm.timeline_sent_at at time zone 'utc')::date,
      (dm.day7_sent_at at time zone 'utc')::date,
      (dm.day14_sent_at at time zone 'utc')::date
    )
) t`, ids, now.UTC())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = true
	}
	return out, rows.Err()
}
