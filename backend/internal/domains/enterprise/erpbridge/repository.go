package erpbridge

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/google/uuid"
)

// Repository reads Pad profile metadata needed by the ERP workspace routes.
// Profile-to-workspace identity links live directly on ERP's users.pad_profile_id
// in the shared PostgreSQL database.
type Repository struct {
	db *database.DB
}

// NewRepository constructs a profile lookup repository over Linear Pad's Postgres pool.
func NewRepository(db *database.DB) *Repository {
	if db == nil || db.Pool() == nil {
		return nil
	}
	return &Repository{db: db}
}

// ProfileEmail returns a Pad profile's email and whether it is verified;
// found is false for an unknown profile.
func (r *Repository) ProfileEmail(ctx context.Context, profileID string) (email string, verified, found bool, err error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return "", false, false, errors.New("pad database unavailable")
	}
	if _, perr := uuid.Parse(strings.TrimSpace(profileID)); perr != nil {
		return "", false, false, nil
	}
	err = r.db.Pool().QueryRow(ctx, `
		SELECT COALESCE(email, ''), email_verified_at IS NOT NULL
		  FROM public.profiles
		 WHERE id = $1::uuid`, strings.TrimSpace(profileID)).Scan(&email, &verified)
	if database.IsNoRows(err) {
		return "", false, false, nil
	}
	if err != nil {
		return "", false, false, err
	}
	return email, verified, true, nil
}
