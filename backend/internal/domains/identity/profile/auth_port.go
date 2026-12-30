package profile

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// MarkProfileEmailVerifiedSQLTx marks a profile's email verified inside an
// existing database/sql transaction when its current email matches email.
func MarkProfileEmailVerifiedSQLTx(ctx context.Context, tx *sql.Tx, profileID, email string) (int64, error) {
	result, err := tx.ExecContext(ctx, `
update identity.users
set email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
where id = $1::uuid and lower(coalesce(email, '')) = lower($2)`,
		profileID, email)
	if err != nil {
		return 0, err
	}
	return result.RowsAffected()
}

// AccountFlagsByIDSQL reads admin_modules, email_verified_at, and terms_version.
func AccountFlagsByIDSQL(ctx context.Context, db *sql.DB, profileID string) (raw []byte, verifiedAt sql.NullTime, termsVersion sql.NullString, found bool, err error) {
	err = db.QueryRowContext(ctx,
		`select coalesce(ur.granted_modules, '{}'::jsonb), u.email_verified_at, u.terms_version
		 from identity.users u
		 left join identity.user_roles ur on ur.user_id = u.id
		 where u.id = $1::uuid`,
		profileID,
	).Scan(&raw, &verifiedAt, &termsVersion)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, sql.NullTime{}, sql.NullString{}, false, nil
	}
	if err != nil {
		return nil, sql.NullTime{}, sql.NullString{}, false, err
	}
	return raw, verifiedAt, termsVersion, true, nil
}

// EpochAndAccountFlagsByIDSQL reads session_epoch, admin_modules, email_verified_at, and terms_version.
func EpochAndAccountFlagsByIDSQL(ctx context.Context, db *sql.DB, profileID string) (epoch int, raw []byte, verifiedAt sql.NullTime, termsVersion sql.NullString, found bool, err error) {
	err = db.QueryRowContext(ctx,
		`select coalesce(u.session_epoch, 0), coalesce(ur.granted_modules, '{}'::jsonb), u.email_verified_at, u.terms_version
		 from identity.users u
		 left join identity.user_roles ur on ur.user_id = u.id
		 where u.id = $1::uuid`,
		profileID,
	).Scan(&epoch, &raw, &verifiedAt, &termsVersion)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, nil, sql.NullTime{}, sql.NullString{}, false, nil
	}
	if err != nil {
		return 0, nil, sql.NullTime{}, sql.NullString{}, false, err
	}
	return epoch, raw, verifiedAt, termsVersion, true, nil
}

// CreateExternalProfileTx inserts a new profile for an external sign-in.
// Returns (profileID, emailTaken, err).
func CreateExternalProfileTx(
	ctx context.Context,
	tx pgx.Tx,
	email, displayName string,
	emailVerified bool,
) (string, bool, error) {
	name := identitykit.NormalizeDisplayName(displayName)
	if name == "" {
		name = "Member"
	}
	for attempt := 0; attempt < 8; attempt++ {
		token, err := database.NewSessionToken()
		if err != nil {
			return "", false, err
		}
		var profileID string
		err = tx.QueryRow(ctx, `
			insert into identity.users (
				session_token, is_anonymous, email, display_name,
				email_verified_at
			) values ($1, false, nullif($2, ''), $3,
				case when $4 and $2 <> '' then now() end)
			on conflict do nothing
			returning id::text
		`, token, email, name, emailVerified).Scan(&profileID)
		if err == nil {
			return profileID, false, nil
		}
		if !database.IsNoRows(err) {
			return "", false, err
		}
		if email != "" {
			var emailProfileID string
			emailErr := tx.QueryRow(ctx, `
				select id::text from identity.users where lower(email) = lower($1)
			`, email).Scan(&emailProfileID)
			if emailErr == nil {
				return "", true, nil
			}
			if !database.IsNoRows(emailErr) {
				return "", false, emailErr
			}
		}
	}
	return "", false, fmt.Errorf("could not allocate unique session token")
}

// ProfileAuthStatusTx reads is_anonymous and account_status inside tx.
func ProfileAuthStatusTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (isAnonymous bool, accountStatus string, found bool, err error) {
	err = tx.QueryRow(ctx,
		`select is_anonymous, coalesce(account_status, '') from identity.users where id = $1`, uid,
	).Scan(&isAnonymous, &accountStatus)
	if database.IsNoRows(err) {
		return false, "", false, nil
	}
	if err != nil {
		return false, "", false, err
	}
	return isAnonymous, accountStatus, true, nil
}

// ProfileIDByEmailTx resolves a profile ID by lowercased email inside tx.
func ProfileIDByEmailTx(ctx context.Context, tx pgx.Tx, email string) (string, bool, error) {
	var id string
	err := tx.QueryRow(ctx,
		`select id::text from identity.users where lower(email) = lower($1)`, email,
	).Scan(&id)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return id, true, nil
}

// MarkEmailVerifiedByIDTx stamps email_verified_at if unset inside tx.
func MarkEmailVerifiedByIDTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error {
	_, err := tx.Exec(ctx, `
		update identity.users
		set email_verified_at = coalesce(email_verified_at, now()),
			updated_at = now()
		where id = $1
	`, uid)
	return err
}

// ProfileEmailUnconfirmedTx reports whether the profile has a non-null email
// that has not yet been verified.
func ProfileEmailUnconfirmedTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (bool, error) {
	var unconfirmed bool
	err := tx.QueryRow(ctx, `
		select email is not null and email_verified_at is null
		from identity.users where id = $1
	`, uid).Scan(&unconfirmed)
	if database.IsNoRows(err) {
		return false, nil
	}
	return unconfirmed, err
}

// PromoteOrFillProfileEmailTx promotes an anonymous profile and fills its email
// if currently unset inside tx.
func PromoteOrFillProfileEmailTx(
	ctx context.Context,
	tx pgx.Tx,
	uid pgtype.UUID,
	email string,
	emailVerified bool,
) error {
	_, err := tx.Exec(ctx, `
		update identity.users
		set is_anonymous = false,
			email_verified_at = case
				when email is null and $2 <> '' and $3 then now()
				else email_verified_at end,
			email = case when email is null and $2 <> '' then $2 else email end,
			updated_at = now()
		where id = $1
	`, uid, email, emailVerified)
	return err
}

// ResetProfileLock holds the locked profile row checked during password reset.
type ResetProfileLock struct {
	AccountStatus string
	IsAnonymous   bool
	Email         string
	EmailVerified bool
}

// LockProfileForResetTx locks the profile row FOR UPDATE inside tx.
func LockProfileForResetTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (ResetProfileLock, bool, error) {
	var out ResetProfileLock
	var email *string
	err := tx.QueryRow(ctx, `
		select account_status, is_anonymous, email, email_verified_at is not null
		from identity.users
		where id = $1
		for update
	`, uid).Scan(&out.AccountStatus, &out.IsAnonymous, &email, &out.EmailVerified)
	if database.IsNoRows(err) {
		return out, false, nil
	}
	if err != nil {
		return out, false, err
	}
	if email != nil {
		out.Email = strings.TrimSpace(*email)
	}
	return out, true, nil
}

// UpdateResetPasswordTx stores the new password hash, bumps session_epoch, and
// verifies email if set inside tx.
func UpdateResetPasswordTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, passwordHash string) (int64, error) {
	tag, err := tx.Exec(ctx, `
		update identity.users
		set password_hash = $2, session_epoch = session_epoch + 1,
			email_verified_at = case
				when email is not null then coalesce(email_verified_at, now())
				else email_verified_at end,
			updated_at = now()
		where id = $1 and account_status <> 'suspended' and not is_anonymous
	`, uid, passwordHash)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
