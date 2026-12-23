package profile

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// EngagementProfileMeta holds the profile attributes engagement reports join on.
type EngagementProfileMeta struct {
	IsTest      bool
	IsAnonymous bool
	PlanID      string
	CreatedAt   time.Time
}

// EngagementSignupStats holds non-test, non-anonymous signup counts for a report window.
type EngagementSignupStats struct {
	RegisteredUsers  int
	NewUsers         int
	PreviousNewUsers int
}

// EngagementNewProfile pairs a newly registered profile with its creation time.
type EngagementNewProfile struct {
	ID        string
	CreatedAt time.Time
}

// EngagementCohortProfile holds a cohort member's creation timestamp and UTC cohort week.
type EngagementCohortProfile struct {
	ID        string
	CreatedAt time.Time
	Week      string
}

// EngagementEmailEligibility holds the email verification attributes for campaign
// eligibility and email analytics metrics.
type EngagementEmailEligibility struct {
	ID            string
	Email         string
	EmailVerified bool
}

// EngagementTestProfileIDs returns the IDs of all profiles marked is_test.
func EngagementTestProfileIDs(ctx context.Context, q database.DBTX) ([]string, error) {
	rows, err := q.Query(ctx, `select id::text from public.profiles where is_test`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// EngagementProfileMetaByIDs fetches flags, plan_id, and created_at for ids.
func EngagementProfileMetaByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]EngagementProfileMeta, error) {
	out := make(map[string]EngagementProfileMeta, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select p.id::text, p.is_test, p.is_anonymous, coalesce(p.plan_id, ''), p.created_at
from public.profiles p
where p.id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var m EngagementProfileMeta
		if err := rows.Scan(&id, &m.IsTest, &m.IsAnonymous, &m.PlanID, &m.CreatedAt); err != nil {
			return nil, err
		}
		out[id] = m
	}
	return out, rows.Err()
}

// QueryEngagementSignupStats returns registered, new, and previous-window new counts.
func QueryEngagementSignupStats(ctx context.Context, q database.DBTX, from, to, prevFrom time.Time) (EngagementSignupStats, error) {
	var out EngagementSignupStats
	err := q.QueryRow(ctx, `
select
  count(*) filter (where p.created_at < $2)::int,
  count(*) filter (where p.created_at >= $1 and p.created_at < $2)::int,
  count(*) filter (where p.created_at >= $3 and p.created_at < $1)::int
from public.profiles p
where not p.is_anonymous and not p.is_test and p.created_at < $2`,
		from, to, prevFrom).Scan(&out.RegisteredUsers, &out.NewUsers, &out.PreviousNewUsers)
	return out, err
}

// CountInactiveNonTestProfilesBefore counts non-test, non-anonymous profiles
// created before cutoff whose ID is absent from activeIDs.
func CountInactiveNonTestProfilesBefore(ctx context.Context, q database.DBTX, cutoff time.Time, activeIDs []string) (int, error) {
	if activeIDs == nil {
		activeIDs = []string{}
	}
	var n int
	err := q.QueryRow(ctx, `
select count(*)::int
from public.profiles p
where not p.is_anonymous and not p.is_test
  and p.created_at < $1
  and not (p.id = any($2::uuid[]))`, cutoff, activeIDs).Scan(&n)
	return n, err
}

// ListNewNonTestProfiles lists non-test, non-anonymous profiles created in [from, to).
func ListNewNonTestProfiles(ctx context.Context, q database.DBTX, from, to time.Time) ([]EngagementNewProfile, error) {
	rows, err := q.Query(ctx, `
select p.id::text, p.created_at
from public.profiles p
where not p.is_anonymous and not p.is_test
  and p.created_at >= $1 and p.created_at < $2`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementNewProfile{}
	for rows.Next() {
		var r EngagementNewProfile
		if err := rows.Scan(&r.ID, &r.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// DailyNonTestSignups returns UTC-day signup counts for non-test, non-anonymous
// profiles created in [from, to).
func DailyNonTestSignups(ctx context.Context, q database.DBTX, from, to time.Time) (map[string]int, error) {
	rows, err := q.Query(ctx, `
select (p.created_at at time zone 'UTC')::date, count(*)::int
from public.profiles p
where not p.is_test and not p.is_anonymous
  and p.created_at >= $1 and p.created_at < $2
group by 1`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var day time.Time
		var n int
		if err := rows.Scan(&day, &n); err != nil {
			return nil, err
		}
		out[day.Format("2006-01-02")] = n
	}
	return out, rows.Err()
}

// ListCohortProfiles returns non-test, non-anonymous profiles created in [since, to)
// along with their UTC cohort week (YYYY-MM-DD).
func ListCohortProfiles(ctx context.Context, q database.DBTX, since, to time.Time) ([]EngagementCohortProfile, error) {
	rows, err := q.Query(ctx, `
select p.id::text, p.created_at, date_trunc('week', p.created_at at time zone 'UTC')::date
from public.profiles p
where not p.is_test and not p.is_anonymous
  and p.created_at >= $1 and p.created_at < $2`, since, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementCohortProfile{}
	for rows.Next() {
		var r EngagementCohortProfile
		var week time.Time
		if err := rows.Scan(&r.ID, &r.CreatedAt, &week); err != nil {
			return nil, err
		}
		r.Week = week.Format("2006-01-02")
		out = append(out, r)
	}
	return out, rows.Err()
}

// ActiveEmailEligibilityByIDs returns active, non-anonymous, non-test profiles
// among ids that have a non-empty email address.
func ActiveEmailEligibilityByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]EngagementEmailEligibility, error) {
	out := make(map[string]EngagementEmailEligibility, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select p.id::text, lower(btrim(p.email)), p.email_verified_at is not null
from public.profiles p
where p.id = any($1::uuid[])
  and not p.is_anonymous and not p.is_test
  and p.account_status = 'active'
  and nullif(btrim(p.email), '') is not null`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var r EngagementEmailEligibility
		if err := rows.Scan(&r.ID, &r.Email, &r.EmailVerified); err != nil {
			return nil, err
		}
		out[r.ID] = r
	}
	return out, rows.Err()
}

// ListEmailAccountsForMetrics returns all non-anonymous, non-test profiles with
// a non-empty email address (matching email metrics eligibility, which does not
// filter on account_status).
func ListEmailAccountsForMetrics(ctx context.Context, q database.DBTX) ([]EngagementEmailEligibility, error) {
	rows, err := q.Query(ctx, `
select p.id::text, lower(btrim(p.email)), p.email_verified_at is not null
from public.profiles p
where not p.is_anonymous and not p.is_test
  and nullif(btrim(p.email), '') is not null`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementEmailEligibility{}
	for rows.Next() {
		var r EngagementEmailEligibility
		if err := rows.Scan(&r.ID, &r.Email, &r.EmailVerified); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
