package learndrip

import (
	"context"
	"errors"
	"strings"
	"time"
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
	preloaded map[string]ProfileCandidate,
	requireUnpaid bool,
	requireNotMailedToday bool,
) ([]ProfileCandidate, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	profs := preloaded
	if profs == nil {
		var err error
		profs, err = w.profiles.DripProfilesByIDs(ctx, ids)
		if err != nil {
			return nil, err
		}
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
