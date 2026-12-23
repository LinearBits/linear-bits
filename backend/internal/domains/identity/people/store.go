package people

import (
	"context"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// ProfileDirectoryRow is one non-anonymous profile returned by identity/profile.
type ProfileDirectoryRow struct {
	ProfileID     string
	DisplayName   string
	Email         string
	EmailVerified bool
	AccountStatus string
	CreatedAt     time.Time
}

// ProfileDirectoryPort abstracts reads of public.profiles owned by
// domains/identity/profile.
type ProfileDirectoryPort interface {
	ListProfiles(ctx context.Context, q string, afterAt *time.Time, afterID *string, limit int) ([]ProfileDirectoryRow, bool, error)
	ProfileByID(ctx context.Context, profileID string) (ProfileDirectoryRow, bool, error)
	PersonalTenantID(ctx context.Context, profileID string) string
}

// Store reads profile directory rows and records staff directory audit events.
type Store interface {
	ListProfiles(ctx context.Context, q string, cursor *directoryCursor, limit int) ([]directoryProfile, bool, error)
	ProfileByID(ctx context.Context, profileID string) (directoryProfile, bool, error)
	PersonalTenantID(ctx context.Context, profileID string) string
	RecordAudit(ctx context.Context, actor *identitykit.Profile, r *http.Request, action, entityID, summary string)
}

type pgStore struct {
	db       *database.DB
	profiles ProfileDirectoryPort
}

func newPgStore(db *database.DB, profiles ProfileDirectoryPort) Store {
	return &pgStore{db: db, profiles: profiles}
}

func (s *pgStore) ListProfiles(ctx context.Context, q string, cursor *directoryCursor, limit int) ([]directoryProfile, bool, error) {
	if s.profiles == nil {
		return nil, false, nil
	}
	var afterAt *time.Time
	var afterID *string
	if cursor != nil {
		afterAt, afterID = &cursor.createdAt, &cursor.id
	}
	rows, more, err := s.profiles.ListProfiles(ctx, q, afterAt, afterID, limit)
	if err != nil {
		return nil, false, err
	}
	out := make([]directoryProfile, len(rows))
	for i, row := range rows {
		p := directoryProfile{
			DirectoryRow: DirectoryRow{
				ProfileID:     row.ProfileID,
				DisplayName:   row.DisplayName,
				Email:         row.Email,
				EmailVerified: row.EmailVerified,
				AccountStatus: row.AccountStatus,
				CreatedAt:     row.CreatedAt,
				Employers:     []EmployerMembership{},
			},
		}
		if p.EmailVerified {
			p.verifiedEmail = p.Email
		}
		out[i] = p
	}
	return out, more, nil
}

func (s *pgStore) ProfileByID(ctx context.Context, profileID string) (directoryProfile, bool, error) {
	if s.profiles == nil {
		return directoryProfile{}, false, nil
	}
	row, found, err := s.profiles.ProfileByID(ctx, profileID)
	if err != nil || !found {
		return directoryProfile{}, false, err
	}
	p := directoryProfile{
		DirectoryRow: DirectoryRow{
			ProfileID:     row.ProfileID,
			DisplayName:   row.DisplayName,
			Email:         row.Email,
			EmailVerified: row.EmailVerified,
			AccountStatus: row.AccountStatus,
			CreatedAt:     row.CreatedAt,
			Employers:     []EmployerMembership{},
		},
	}
	if p.EmailVerified {
		p.verifiedEmail = p.Email
	}
	return p, true, nil
}

func (s *pgStore) PersonalTenantID(ctx context.Context, profileID string) string {
	if s.profiles == nil {
		return ""
	}
	return s.profiles.PersonalTenantID(ctx, profileID)
}

func (s *pgStore) RecordAudit(ctx context.Context, actor *identitykit.Profile, r *http.Request, action, entityID, summary string) {
	audit.Record(ctx, s.db.Pool(), actor, r, action, "people", entityID, summary)
}
