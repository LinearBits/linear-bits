package profile

import (
	"context"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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
from identity.users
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
	err = tx.QueryRow(ctx, `select id from identity.users where id = $1 for update`, uid).Scan(&locked)
	if database.IsNoRows(err) {
		return false, nil
	}
	return err == nil, err
}

// CoachingProfile is a narrow projection for coaching shares, assignments, and rosters.
type CoachingProfile struct {
	ID          string
	DisplayName string
	IsAnonymous bool
}

const eligibleEducatorPredicate = `u.is_anonymous = false and ur.role in ('owner', 'admin', 'editor')`

// ListEligibleEducatorProfiles lists non-anonymous owner/admin/editor accounts other than learnerID.
func (r *Repository) ListEligibleEducatorProfiles(ctx context.Context, learnerID string, limit int) ([]CoachingProfile, error) {
	learner, err := database.ParseUUID(learnerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select u.id::text, u.display_name
from identity.users u
join identity.user_roles ur on ur.user_id = u.id
where u.id <> $1 and `+eligibleEducatorPredicate+`
order by u.display_name, u.id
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
select u.id::text, u.display_name
from identity.users u
join identity.user_roles ur on ur.user_id = u.id
where u.id = $1 and `+eligibleEducatorPredicate, uid).Scan(&p.ID, &p.DisplayName)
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
		`select exists(select 1 from identity.users where id = $1 and is_anonymous = false)`,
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
from identity.users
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
select u.id::text, coalesce(u.display_name, ''), coalesce(u.email, ''), u.created_at,
       u.is_anonymous, u.is_test, coalesce(ur.role in ('owner', 'admin'), false), coalesce(btrim(ur.role), '')
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id = any($1::uuid[])`, ids)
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
from identity.users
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
from identity.users p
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
from identity.users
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
from identity.users p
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

// DigestViewerIdentity describes a profile's staff entitlement and creation time.
type DigestViewerIdentity struct {
	IsStaff   bool
	CreatedAt time.Time
	Found     bool
}

// DigestViewerIdentityByID reads staff entitlement and creation timestamp for profileID.
func (r *Repository) DigestViewerIdentityByID(ctx context.Context, profileID string) (DigestViewerIdentity, error) {
	if _, err := database.ParseUUID(profileID); err != nil {
		return DigestViewerIdentity{}, nil //nolint:nilerr // malformed IDs resolve as missing viewer rather than an error
	}
	p, err := r.ProfileByID(ctx, profileID)
	if err != nil {
		return DigestViewerIdentity{}, err
	}
	if p == nil {
		return DigestViewerIdentity{}, nil
	}
	return DigestViewerIdentity{
		IsStaff:   p.HasStaffEntitlements(),
		CreatedAt: p.CreatedAt,
		Found:     true,
	}, nil
}

// FilterDripEligibleCandidatesByIDs filters ordered candidate IDs to active,
// non-anonymous profiles with non-empty email, preserving input order.
func (r *Repository) FilterDripEligibleCandidatesByIDs(ctx context.Context, ids []string) ([]DripProfileCandidate, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select p.id::text, p.email, coalesce(p.display_name, ''), p.email_verified_at,
       p.is_anonymous, p.is_test, p.account_status, p.created_at
from identity.users p
where p.id = any($1::uuid[])
  and not p.is_anonymous and p.account_status = 'active'
  and nullif(btrim(p.email), '') is not null`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	byID := make(map[string]DripProfileCandidate, len(ids))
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
		byID[p.ID] = p
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	out := make([]DripProfileCandidate, 0, len(byID))
	for _, id := range ids {
		if p, ok := byID[id]; ok {
			out = append(out, p)
		}
	}
	return out, nil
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
