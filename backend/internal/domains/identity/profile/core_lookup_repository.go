package profile

import (
	"context"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// ProfileSummary is a narrow projection of public.profiles for cross-schema
// consumers that must not query public.profiles directly.
type ProfileSummary struct {
	ID              string
	DisplayName     string
	AvatarSeed      string
	Email           string
	EmailVerifiedAt *time.Time
	IsAnonymous     bool
	AccountStatus   string
	CreatedAt       time.Time
}

func scanProfileSummary(row pgx.Row) (*ProfileSummary, error) {
	var p ProfileSummary
	var email pgtype.Text
	var verifiedAt pgtype.Timestamptz
	var createdAt pgtype.Timestamptz
	err := row.Scan(
		&p.ID,
		&p.DisplayName,
		&p.AvatarSeed,
		&email,
		&verifiedAt,
		&p.IsAnonymous,
		&p.AccountStatus,
		&createdAt,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if email.Valid {
		p.Email = email.String
	}
	if verifiedAt.Valid {
		t := verifiedAt.Time
		p.EmailVerifiedAt = &t
	}
	p.CreatedAt = database.PgTimestamptzTime(createdAt)
	return &p, nil
}

const profileSummarySelect = `
	select id::text,
	       coalesce(display_name, ''),
	       coalesce(avatar_seed, ''),
	       email,
	       email_verified_at,
	       is_anonymous,
	       coalesce(account_status, 'active'),
	       created_at
	from public.profiles`

// ProfileSummaryByID returns a narrow projection of a single profile, or nil when absent.
func (r *Repository) ProfileSummaryByID(ctx context.Context, id string) (*ProfileSummary, error) {
	uid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	return scanProfileSummary(r.db.Pool().QueryRow(ctx, profileSummarySelect+` where id = $1`, uid))
}

// ProfileSummariesByIDs returns narrow projections keyed by profile ID.
func (r *Repository) ProfileSummariesByIDs(ctx context.Context, ids []string) (map[string]ProfileSummary, error) {
	out := make(map[string]ProfileSummary, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	uuids := make([]pgtype.UUID, 0, len(ids))
	seen := make(map[string]struct{}, len(ids))
	for _, raw := range ids {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" {
			continue
		}
		if _, dup := seen[trimmed]; dup {
			continue
		}
		if uid, ok := database.ResourceUUID(trimmed); ok {
			seen[trimmed] = struct{}{}
			uuids = append(uuids, uid)
		}
	}
	if len(uuids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, profileSummarySelect+` where id = any($1::uuid[])`, uuids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var p ProfileSummary
		var email pgtype.Text
		var verifiedAt pgtype.Timestamptz
		var createdAt pgtype.Timestamptz
		if err := rows.Scan(
			&p.ID,
			&p.DisplayName,
			&p.AvatarSeed,
			&email,
			&verifiedAt,
			&p.IsAnonymous,
			&p.AccountStatus,
			&createdAt,
		); err != nil {
			return nil, err
		}
		if email.Valid {
			p.Email = email.String
		}
		if verifiedAt.Valid {
			t := verifiedAt.Time
			p.EmailVerifiedAt = &t
		}
		p.CreatedAt = database.PgTimestamptzTime(createdAt)
		out[p.ID] = p
	}
	return out, rows.Err()
}

// ProfileSummaryByVerifiedEmail resolves a non-anonymous profile that proved it
// owns email (email_verified_at is not null).
func (r *Repository) ProfileSummaryByVerifiedEmail(ctx context.Context, email string) (*ProfileSummary, error) {
	normalized := strings.ToLower(strings.TrimSpace(email))
	if normalized == "" {
		return nil, nil
	}
	return scanProfileSummary(r.db.Pool().QueryRow(ctx,
		profileSummarySelect+`
		where lower(email) = $1
		  and email_verified_at is not null
		  and not is_anonymous
		limit 1`,
		normalized,
	))
}

// LockProfileSummaryTx locks a profile row FOR UPDATE inside the caller's transaction.
func (r *Repository) LockProfileSummaryTx(ctx context.Context, tx pgx.Tx, id string) (*ProfileSummary, error) {
	uid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	return scanProfileSummary(tx.QueryRow(ctx, profileSummarySelect+` where id = $1 for update`, uid))
}

// ListProfileSummariesWithEmail pages profiles with a non-empty email ordered by ID.
func (r *Repository) ListProfileSummariesWithEmail(ctx context.Context, afterID string, limit int) ([]ProfileSummary, error) {
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	var after pgtype.UUID
	if trimmed := strings.TrimSpace(afterID); trimmed != "" {
		uid, err := database.ParseUUID(trimmed)
		if err != nil {
			return nil, err
		}
		after = uid
	}
	rows, err := r.db.Pool().Query(ctx,
		profileSummarySelect+`
		where coalesce(email, '') <> ''
		  and ($1::uuid is null or id > $1::uuid)
		order by id
		limit $2`,
		after, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ProfileSummary
	for rows.Next() {
		var p ProfileSummary
		var email pgtype.Text
		var verifiedAt pgtype.Timestamptz
		var createdAt pgtype.Timestamptz
		if err := rows.Scan(
			&p.ID,
			&p.DisplayName,
			&p.AvatarSeed,
			&email,
			&verifiedAt,
			&p.IsAnonymous,
			&p.AccountStatus,
			&createdAt,
		); err != nil {
			return nil, err
		}
		if email.Valid {
			p.Email = email.String
		}
		if verifiedAt.Valid {
			t := verifiedAt.Time
			p.EmailVerifiedAt = &t
		}
		p.CreatedAt = database.PgTimestamptzTime(createdAt)
		out = append(out, p)
	}
	return out, rows.Err()
}

// ListProfileIDsMatchingNameOrEmail returns profile IDs whose display_name or
// email contains query (case-insensitive literal substring).
func (r *Repository) ListProfileIDsMatchingNameOrEmail(ctx context.Context, query string, limit int) ([]string, error) {
	q := strings.ToLower(strings.TrimSpace(query))
	if q == "" {
		return nil, nil
	}
	if limit <= 0 || limit > 1000 {
		limit = 500
	}
	rows, err := r.db.Pool().Query(ctx, `
		select id::text
		from public.profiles
		where strpos(lower(coalesce(display_name, '')), $1) > 0
		   or strpos(lower(coalesce(email, '')), $1) > 0
		limit $2`,
		q, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// ListProfileIDsMatchingEmail returns profile IDs whose email contains query
// (case-insensitive literal substring).
func (r *Repository) ListProfileIDsMatchingEmail(ctx context.Context, query string, limit int) ([]string, error) {
	q := strings.ToLower(strings.TrimSpace(query))
	if q == "" {
		return nil, nil
	}
	if limit <= 0 || limit > 1000 {
		limit = 500
	}
	rows, err := r.db.Pool().Query(ctx, `
		select id::text
		from public.profiles
		where strpos(lower(coalesce(email, '')), $1) > 0
		limit $2`,
		q, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
