package auth

import (
	"context"
	"encoding/json"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminTableSiteConfig is the canonical schema-qualified table name.
const AdminTableSiteConfig = "platform.site_config"

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
	Exec(context.Context, string, ...any) (pgconnCommandTag, error)
}

type pgconnCommandTag = interface{ RowsAffected() int64 }

// IdentityRow is one row from identity.auth_identities for admin user details.
type IdentityRow struct {
	Provider      string
	EmailVerified bool
	PhoneVerified bool
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

// SessionBlobRow is one raw unexpired row from identity.sessions matching a profile byte prefilter.
type SessionBlobRow struct {
	Token  string
	Data   []byte
	Expiry time.Time
}

// HasAuthIdentitiesTable reports whether identity.auth_identities exists.
func HasAuthIdentitiesTable(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select to_regclass('identity.auth_identities') is not null`).Scan(&ok)
	return ok, err
}

// ListAuthIdentitiesForProfile returns identity providers linked to uid ordered by created_at.
func ListAuthIdentitiesForProfile(ctx context.Context, q interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}, uid pgtype.UUID) ([]IdentityRow, error) {
	rows, err := q.Query(ctx, `
select provider, email_verified, phone_verified, created_at, updated_at
from identity.auth_identities where profile_id = $1 order by created_at`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []IdentityRow{}
	for rows.Next() {
		var r IdentityRow
		if err := rows.Scan(&r.Provider, &r.EmailVerified, &r.PhoneVerified, &r.CreatedAt, &r.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// HasVerifiedAuthIdentityEmail reports whether profileID has a verified auth_identities row matching email.
func HasVerifiedAuthIdentityEmail(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, profileID, email string) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `
select exists(
  select 1 from identity.auth_identities i
  where i.profile_id = $1::uuid and i.email_verified
    and lower(btrim(i.email)) = lower(btrim($2))
)`, profileID, email).Scan(&ok)
	return ok, err
}

// EarliestIdentityCreatedAtMap returns profile_id -> min(created_at) across identity.auth_identities.
func EarliestIdentityCreatedAtMap(ctx context.Context, q interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}) (map[string]time.Time, error) {
	rows, err := q.Query(ctx, `
select profile_id::text, min(created_at)
from identity.auth_identities
group by profile_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]time.Time{}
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

// BurnPasswordResetTokensTx marks all unused password reset tokens for uid as used.
func BurnPasswordResetTokensTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error {
	_, err := tx.Exec(ctx, `
update identity.password_reset_tokens
set used_at = coalesce(used_at, now())
where profile_id = $1 and used_at is null`, uid)
	return err
}

// HasSessionsTable reports whether identity.sessions exists.
func HasSessionsTable(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select to_regclass('identity.sessions') is not null`).Scan(&ok)
	return ok, err
}

// ListSessionBlobsForProfile returns unexpired session rows whose gob data contains profileID.
func ListSessionBlobsForProfile(ctx context.Context, q interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}, profileID string, now time.Time) ([]SessionBlobRow, error) {
	rows, err := q.Query(ctx, `
select token, data, expiry from identity.sessions
where expiry > $2 and position(convert_to($1, 'UTF8') in data) > 0`, profileID, now)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SessionBlobRow{}
	for rows.Next() {
		var r SessionBlobRow
		if err := rows.Scan(&r.Token, &r.Data, &r.Expiry); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// LockSessionForUpdate locks a session row by token inside tx. found=false when absent.
func LockSessionForUpdate(ctx context.Context, tx pgx.Tx, token string) (data []byte, expiry time.Time, found bool, err error) {
	err = tx.QueryRow(ctx, `select data, expiry from identity.sessions where token = $1 for update`, token).Scan(&data, &expiry)
	if database.IsNoRows(err) {
		return nil, time.Time{}, false, nil
	}
	if err != nil {
		return nil, time.Time{}, false, err
	}
	return data, expiry, true, nil
}

// DeleteSessionTx removes one session row by token inside tx.
func DeleteSessionTx(ctx context.Context, tx pgx.Tx, token string) error {
	_, err := tx.Exec(ctx, `delete from identity.sessions where token = $1`, token)
	return err
}

// GetSiteConfigValue reads one key from platform.site_config. found=false when missing.
func GetSiteConfigValue(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, key string) ([]byte, bool, error) {
	var raw []byte
	err := q.QueryRow(ctx, `select value from platform.site_config where key = $1`, key).Scan(&raw)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return raw, true, nil
}

// EnsureAndLockSiteConfigTx inserts defaultRaw if missing and returns the locked value.
func EnsureAndLockSiteConfigTx(ctx context.Context, tx pgx.Tx, key string, defaultRaw json.RawMessage) ([]byte, error) {
	if _, err := tx.Exec(ctx, `
insert into platform.site_config (key, value, updated_at)
values ($1, $2::jsonb, now())
on conflict (key) do nothing`, key, defaultRaw); err != nil {
		return nil, err
	}
	var beforeRaw []byte
	err := tx.QueryRow(ctx, `select value from platform.site_config where key = $1 for update`, key).Scan(&beforeRaw)
	return beforeRaw, err
}

// UpdateSiteConfigValueTx updates value and updated_at for key inside tx.
func UpdateSiteConfigValueTx(ctx context.Context, tx pgx.Tx, key string, value json.RawMessage) error {
	_, err := tx.Exec(ctx, `update platform.site_config set value = $1::jsonb, updated_at = now() where key = $2`, value, key)
	return err
}
