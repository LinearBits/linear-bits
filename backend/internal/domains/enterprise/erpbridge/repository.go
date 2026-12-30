package erpbridge

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Repository reads ERP bridge state and delegates cross-owner reads through
// OwnershipPorts wired by internal/app.
type Repository struct {
	db    *database.DB
	ports OwnershipPorts
}

// NewRepository constructs a bridge repository over Linear Pad's Postgres pool.
// db must be non-nil.
func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

// ProfileEmail returns a Pad profile's email and whether it is verified;
// found is false for an unknown profile.
func (r *Repository) ProfileEmail(ctx context.Context, profileID string) (email string, verified, found bool, err error) {
	trimmed := strings.TrimSpace(profileID)
	if _, perr := uuid.Parse(trimmed); perr != nil {
		//nolint:nilerr // malformed profile UUID is not found
		return "", false, false, nil
	}
	if r.ports.Profiles == nil {
		return "", false, false, nil
	}
	return r.ports.Profiles.EmailStatus(ctx, trimmed)
}
