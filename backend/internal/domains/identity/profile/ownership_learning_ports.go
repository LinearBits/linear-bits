package profile

import (
	"context"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/planaccess"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// PublicHolderProfile carries public-verification holder identity fields.
type PublicHolderProfile struct {
	ID          string
	DisplayName string
	Username    string
}

// ProfilePublicHolderByID returns public credential verification holder fields.
func (r *Repository) ProfilePublicHolderByID(ctx context.Context, id string) (*PublicHolderProfile, error) {
	uid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	var out PublicHolderProfile
	var username pgtype.Text
	err := r.db.Pool().QueryRow(ctx, `
select id::text, display_name, username
from public.profiles
where id = $1`, uid).Scan(&out.ID, &out.DisplayName, &username)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if username.Valid {
		out.Username = username.String
	}
	return &out, nil
}

// LockProfileIDTx locks a profile row FOR UPDATE inside tx and reports whether it exists.
func LockProfileIDTx(ctx context.Context, tx pgx.Tx, id string) (bool, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return false, err
	}
	var locked pgtype.UUID
	err = tx.QueryRow(ctx, `select id from public.profiles where id = $1 for update`, uid).Scan(&locked)
	if database.IsNoRows(err) {
		return false, nil
	}
	return err == nil, err
}

// RewardBalance holds XP and level read from public.profiles.
type RewardBalance struct {
	XP    int
	Level int
}

// ProfileRewardBalance returns xp and level for a single profile.
func (r *Repository) ProfileRewardBalance(ctx context.Context, q database.DBTX, id string) (RewardBalance, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return RewardBalance{}, err
	}
	var bal RewardBalance
	var xp, level int32
	err = q.QueryRow(ctx, `select xp, level from public.profiles where id = $1`, uid).Scan(&xp, &level)
	if err != nil {
		return RewardBalance{}, err
	}
	bal.XP = int(xp)
	bal.Level = int(level)
	return bal, nil
}

// AddProfileXPTx increments profiles.xp inside the caller's transaction.
func AddProfileXPTx(ctx context.Context, tx pgx.Tx, id string, delta int) error {
	if delta == 0 {
		return nil
	}
	uid, err := database.ParseUUID(id)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `
update public.profiles
set xp = xp + $2, updated_at = now()
where id = $1`, uid, int32(delta))
	return err
}

// CoachingProfile is a narrow projection for coaching shares, assignments, and rosters.
type CoachingProfile struct {
	ID          string
	DisplayName string
	IsAnonymous bool
}

const eligibleEducatorPredicate = `is_anonymous = false and (is_admin = true or admin_role in ('admin', 'editor'))`

// ListEligibleEducatorProfiles lists non-anonymous admin/editor accounts other than learnerID.
func (r *Repository) ListEligibleEducatorProfiles(ctx context.Context, learnerID string, limit int) ([]CoachingProfile, error) {
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, display_name
from public.profiles
where id <> $1 and `+eligibleEducatorPredicate+`
order by display_name, id
limit $2`, learner, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]CoachingProfile, 0)
	for rows.Next() {
		var p CoachingProfile
		if err := rows.Scan(&p.ID, &p.DisplayName); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// EligibleEducatorProfile returns educatorID's name when eligible for coaching shares.
func (r *Repository) EligibleEducatorProfile(ctx context.Context, educatorID string) (CoachingProfile, bool, error) {
	uid, err := database.ParseUUID(educatorID)
	if err != nil {
		return CoachingProfile{}, false, err
	}
	var p CoachingProfile
	err = r.db.Pool().QueryRow(ctx, `
select id::text, display_name
from public.profiles
where id = $1 and `+eligibleEducatorPredicate, uid).Scan(&p.ID, &p.DisplayName)
	if database.IsNoRows(err) {
		return CoachingProfile{}, false, nil
	}
	if err != nil {
		return CoachingProfile{}, false, err
	}
	return p, true, nil
}

// NonAnonymousProfileExists reports whether id refers to a non-anonymous profile.
func (r *Repository) NonAnonymousProfileExists(ctx context.Context, id string) (bool, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return false, err
	}
	var exists bool
	err = r.db.Pool().QueryRow(ctx,
		`select exists(select 1 from public.profiles where id = $1 and is_anonymous = false)`,
		uid,
	).Scan(&exists)
	return exists, err
}

// CoachingProfilesByIDs returns display names and anonymous flags keyed by profile ID.
func (r *Repository) CoachingProfilesByIDs(ctx context.Context, ids []string) (map[string]CoachingProfile, error) {
	out := make(map[string]CoachingProfile, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, display_name, is_anonymous
from public.profiles
where id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var p CoachingProfile
		if err := rows.Scan(&p.ID, &p.DisplayName, &p.IsAnonymous); err != nil {
			return nil, err
		}
		out[p.ID] = p
	}
	return out, rows.Err()
}

// MLProfileRow holds profile fields used by the ML gateway.
type MLProfileRow struct {
	ID          string
	DisplayName string
	Email       string
	CreatedAt   time.Time
	IsAnonymous bool
	IsTest      bool
	IsAdmin     bool
	AdminRole   string
}

// MLProfileRowsByIDs loads profile metadata for ML feature scoring.
func (r *Repository) MLProfileRowsByIDs(ctx context.Context, ids []string) (map[string]MLProfileRow, error) {
	out := make(map[string]MLProfileRow, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, coalesce(display_name, ''), coalesce(email, ''), created_at,
       is_anonymous, is_test, is_admin, coalesce(btrim(admin_role), '')
from public.profiles
where id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var p MLProfileRow
		if err := rows.Scan(&p.ID, &p.DisplayName, &p.Email, &p.CreatedAt, &p.IsAnonymous, &p.IsTest, &p.IsAdmin, &p.AdminRole); err != nil {
			return nil, err
		}
		out[p.ID] = p
	}
	return out, rows.Err()
}

// MLRecentCreatedProfiles returns (profile_id, created_at) for profiles created in [since, asOf).
func (r *Repository) MLRecentCreatedProfiles(ctx context.Context, since, asOf time.Time) (map[string]time.Time, error) {
	rows, err := r.db.Pool().Query(ctx, `
select id::text, created_at
from public.profiles
where created_at >= $1 and created_at < $2`, since.UTC(), asOf.UTC())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]time.Time)
	for rows.Next() {
		var id string
		var at time.Time
		if err := rows.Scan(&id, &at); err != nil {
			return nil, err
		}
		out[id] = at
	}
	return out, rows.Err()
}

// MLDailySignupCounts returns non-anonymous, non-test signup counts per UTC day in [from, to].
func (r *Repository) MLDailySignupCounts(ctx context.Context, from, to time.Time) (map[string]float64, error) {
	rows, err := r.db.Pool().Query(ctx, `
select to_char((p.registered_at at time zone 'UTC')::date, 'YYYY-MM-DD'),
       count(*)::float8
from public.profiles p
where not p.is_anonymous and not p.is_test
  and p.registered_at >= ($1::date)::timestamp at time zone 'UTC'
  and p.registered_at < ($2::date + 1)::timestamp at time zone 'UTC'
group by 1`,
		from.UTC().Format(time.DateOnly), to.UTC().Format(time.DateOnly))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]float64)
	for rows.Next() {
		var day string
		var n float64
		if err := rows.Scan(&day, &n); err != nil {
			return nil, err
		}
		out[day] = n
	}
	return out, rows.Err()
}

// DripProfileCandidate holds profile fields needed by learndrip and reminders eligibility checks.
type DripProfileCandidate struct {
	ID              string
	Email           string
	DisplayName     string
	EmailVerifiedAt *time.Time
	IsAnonymous     bool
	IsTest          bool
	AccountStatus   string
	CreatedAt       time.Time
}

// DripProfilesByIDs returns eligibility projections keyed by profile ID.
func (r *Repository) DripProfilesByIDs(ctx context.Context, ids []string) (map[string]DripProfileCandidate, error) {
	out := make(map[string]DripProfileCandidate, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, lower(btrim(coalesce(email, ''))), coalesce(display_name, ''),
       email_verified_at, is_anonymous, is_test, coalesce(account_status, 'active'), created_at
from public.profiles
where id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var p DripProfileCandidate
		var verified pgtype.Timestamptz
		if err := rows.Scan(&p.ID, &p.Email, &p.DisplayName, &verified, &p.IsAnonymous, &p.IsTest, &p.AccountStatus, &p.CreatedAt); err != nil {
			return nil, err
		}
		if verified.Valid {
			t := verified.Time
			p.EmailVerifiedAt = &t
		}
		out[p.ID] = p
	}
	return out, rows.Err()
}

// ActiveRecipientEmailsByIDs returns lowercased trimmed emails for non-anonymous profiles.
func (r *Repository) ActiveRecipientEmailsByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select p.id::text, lower(btrim(p.email))
from public.profiles p
where p.id = any($1::uuid[])
  and not p.is_anonymous
  and nullif(btrim(p.email), '') is not null`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, email string
		if err := rows.Scan(&id, &email); err != nil {
			return nil, err
		}
		out[id] = email
	}
	return out, rows.Err()
}

// ReviewDigestViewer describes a profile's full-library access and creation time.
type ReviewDigestViewer struct {
	FullLibrary bool
	CreatedAt   time.Time
	Found       bool
}

var reviewDigestViewerSQL = `
select (` + `coalesce(p.is_admin, false) or ` +
	planaccess.CompanySeatSQL(2) + ` or (lower(btrim(coalesce(p.plan_id, ''))) = '` +
	planaccess.PlanPro + `' and ` + planaccess.ProfileSubscriptionSQL(2) + `)),
       p.created_at
from public.profiles p
where p.id = $1::uuid`

// ReviewDigestViewerByID evaluates full-library access at now for profileID.
func (r *Repository) ReviewDigestViewerByID(ctx context.Context, profileID string, now time.Time) (ReviewDigestViewer, error) {
	var out ReviewDigestViewer
	err := r.db.Pool().QueryRow(ctx, reviewDigestViewerSQL, profileID, now.UTC()).Scan(&out.FullLibrary, &out.CreatedAt)
	if database.IsNoRows(err) {
		return ReviewDigestViewer{}, nil
	}
	if err != nil {
		return ReviewDigestViewer{}, err
	}
	out.Found = true
	return out, nil
}

// ListYearOfferProfileCandidates lists active weekly Pro accounts approaching renewal.
func (r *Repository) ListYearOfferProfileCandidates(
	ctx context.Context, now time.Time, held []string, limit int,
) ([]DripProfileCandidate, error) {
	if limit <= 0 {
		limit = 100
	}
	rows, err := r.db.Pool().Query(ctx, `
select p.id::text, p.email, coalesce(p.display_name, ''), p.email_verified_at,
       p.is_anonymous, p.is_test, p.account_status, p.created_at
from public.profiles p
where p.subscription_status = 'active'
  and not p.subscription_cancel_at_period_end
  and p.subscription_cancel_at is null
  and p.billing_interval = 'week'
  and coalesce(lower(btrim(p.plan_id)), '') = 'pro'
  and coalesce(lower(btrim(p.subscription_status)), '') = 'active'
  and not p.is_anonymous and p.account_status = 'active'
  and nullif(btrim(p.email), '') is not null
  and p.id <> all(coalesce($3::uuid[], '{}'::uuid[]))
  and p.current_period_end is not null
  and p.current_period_end - interval '2 days' <= $1
  and p.current_period_end > $1
order by p.current_period_end
limit $2`, now.UTC(), limit, held)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []DripProfileCandidate
	for rows.Next() {
		var p DripProfileCandidate
		var verified pgtype.Timestamptz
		if err := rows.Scan(&p.ID, &p.Email, &p.DisplayName, &verified, &p.IsAnonymous, &p.IsTest, &p.AccountStatus, &p.CreatedAt); err != nil {
			return nil, err
		}
		if verified.Valid {
			t := verified.Time
			p.EmailVerifiedAt = &t
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// ActiveProfilePaidStatus reports whether each profile ID has an active paid plan or live seat.
func (r *Repository) ActiveProfilePaidStatus(ctx context.Context, ids []string, now time.Time) (map[string]bool, error) {
	out := make(map[string]bool, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select p.id::text,
       (`+planaccess.CompanySeatSQL(2)+`
        or (coalesce(lower(btrim(p.plan_id)), '') in ('pro', 'starter')
            and `+planaccess.ProfileSubscriptionSQL(2)+`))
from public.profiles p
where p.id = any($1::uuid[])`, ids, now.UTC())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var paid bool
		if err := rows.Scan(&id, &paid); err != nil {
			return nil, err
		}
		out[id] = paid
	}
	return out, rows.Err()
}

// DripEligibleProfileIDs trims rawIDs and filters to existing non-empty values.
func DripEligibleProfileIDs(rawIDs []string) []string {
	out := make([]string, 0, len(rawIDs))
	seen := make(map[string]struct{}, len(rawIDs))
	for _, raw := range rawIDs {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" {
			continue
		}
		if _, dup := seen[trimmed]; dup {
			continue
		}
		seen[trimmed] = struct{}{}
		out = append(out, trimmed)
	}
	return out
}
