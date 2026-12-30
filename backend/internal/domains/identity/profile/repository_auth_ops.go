package profile

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func (r *Repository) RotateSessionToken(ctx context.Context, profileID string) (string, *identitykit.Profile, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return "", nil, err
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", nil, err
	}
	row, err := r.q.RotateSessionToken(ctx, sqlcgen.RotateSessionTokenParams{
		ID:           uid,
		SessionToken: pgtype.Text{String: token, Valid: true},
	})
	if database.IsNoRows(err) {
		return "", nil, nil
	}
	if err != nil {
		return "", nil, err
	}
	p := profileFromRotateRow(row)
	if err := r.hydrateProfile(ctx, &p); err != nil {
		return "", nil, err
	}
	return token, &p, nil
}

func (r *Repository) PromoteAdmin(ctx context.Context, email string) (bool, error) {
	email = strings.TrimSpace(strings.ToLower(email))
	if email == "" || email != identitykit.ConfiguredPlatformAdminEmail() {
		return false, nil
	}
	n, err := r.q.SetAdminByEmail(ctx, email)
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

func (r *Repository) MarkTestByEmail(ctx context.Context, email string) (bool, error) {
	email = strings.TrimSpace(strings.ToLower(email))
	if email == "" {
		return false, nil
	}
	tag, err := r.db.Pool().Exec(ctx, `
		update identity.users
		set is_test = true, updated_at = now()
		where lower(email) = lower($1)`, email)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// MarkEmailVerifiedByEmail records the address as confirmed for operator-owned
// bootstrap accounts (platform admin and reserved non-production QA users).
func (r *Repository) MarkEmailVerifiedByEmail(ctx context.Context, email string) error {
	_, err := r.db.Pool().Exec(ctx, `
		update identity.users
		set email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
		where lower(email) = lower($1)`, strings.TrimSpace(email))
	return err
}

func (r *Repository) UpdatePasswordHashByID(ctx context.Context, profileID, passwordHash string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	n, err := r.q.UpdatePasswordHashByID(ctx, sqlcgen.UpdatePasswordHashByIDParams{
		ID:           uid,
		PasswordHash: pgtype.Text{String: passwordHash, Valid: true},
	})
	if err != nil {
		return err
	}
	if n == 0 {
		return fmt.Errorf("profile not found for %s", profileID)
	}
	return nil
}
