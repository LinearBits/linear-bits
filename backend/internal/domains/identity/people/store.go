package people

import (
	"context"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Store reads profile directory rows and records staff directory audit events.
type Store interface {
	ListProfiles(ctx context.Context, q string, cursor *directoryCursor, limit int) ([]directoryProfile, bool, error)
	ProfileByID(ctx context.Context, profileID string) (directoryProfile, bool, error)
	PersonalTenantID(ctx context.Context, profileID string) string
	RecordAudit(ctx context.Context, actor *identitykit.Profile, r *http.Request, action, entityID, summary string)
}

type pgStore struct {
	db *database.DB
}

func newPgStore(db *database.DB) Store {
	return &pgStore{db: db}
}

func (s *pgStore) ListProfiles(ctx context.Context, q string, cursor *directoryCursor, limit int) ([]directoryProfile, bool, error) {
	var afterAt *time.Time
	var afterID *string
	if cursor != nil {
		afterAt, afterID = &cursor.createdAt, &cursor.id
	}
	rows, err := s.db.Pool().Query(ctx, `
		select id::text, coalesce(display_name, ''), coalesce(email, ''),
		       email_verified_at is not null, coalesce(account_status, 'active'), created_at
		  from public.profiles
		 where not is_anonymous
		   and ($1 = ''
		        or id::text = $1
		        or email ilike '%' || $1 || '%'
		        or display_name ilike '%' || $1 || '%')
		   and ($2::timestamptz is null or (created_at, id) < ($2::timestamptz, $3::uuid))
		 order by created_at desc, id desc
		 limit $4`, q, afterAt, afterID, limit+1)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()
	out := make([]directoryProfile, 0, limit)
	for rows.Next() {
		var p directoryProfile
		if err := rows.Scan(&p.ProfileID, &p.DisplayName, &p.Email, &p.EmailVerified, &p.AccountStatus, &p.CreatedAt); err != nil {
			return nil, false, err
		}
		if p.EmailVerified {
			p.verifiedEmail = p.Email
		}
		p.Employers = []EmployerMembership{}
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		return nil, false, err
	}
	more := len(out) > limit
	if more {
		out = out[:limit]
	}
	return out, more, nil
}

func (s *pgStore) ProfileByID(ctx context.Context, profileID string) (directoryProfile, bool, error) {
	var p directoryProfile
	err := s.db.Pool().QueryRow(ctx, `
		select id::text, coalesce(display_name, ''), coalesce(email, ''),
		       email_verified_at is not null, coalesce(account_status, 'active'), created_at
		  from public.profiles
		 where id = $1::uuid and not is_anonymous`, profileID,
	).Scan(&p.ProfileID, &p.DisplayName, &p.Email, &p.EmailVerified, &p.AccountStatus, &p.CreatedAt)
	if database.IsNoRows(err) {
		return p, false, nil
	}
	if err != nil {
		return p, false, err
	}
	if p.EmailVerified {
		p.verifiedEmail = p.Email
	}
	p.Employers = []EmployerMembership{}
	return p, true, nil
}

func (s *pgStore) PersonalTenantID(ctx context.Context, profileID string) string {
	var personalTenantID *string
	if err := s.db.Pool().QueryRow(ctx,
		`select personal_tenant_id::text from public.profiles where id = $1::uuid`, profileID,
	).Scan(&personalTenantID); err == nil && personalTenantID != nil {
		return *personalTenantID
	}
	return ""
}

func (s *pgStore) RecordAudit(ctx context.Context, actor *identitykit.Profile, r *http.Request, action, entityID, summary string) {
	audit.Record(ctx, s.db.Pool(), actor, r, action, "people", entityID, summary)
}
