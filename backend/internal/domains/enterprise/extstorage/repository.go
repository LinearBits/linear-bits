package extstorage

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Repository is the PostgreSQL Store over public.extension_account_storage.
type Repository struct{ db *database.DB }

// NewRepository returns a Store, or nil when db is nil.
func NewRepository(db *database.DB) *Repository {
	if db == nil {
		return nil
	}
	return &Repository{db: db}
}

func (r *Repository) Keys(ctx context.Context, profileID, extensionID string) ([]string, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select key from public.extension_account_storage
where profile_id = $1 and extension_id = $2
order by key`, uid, extensionID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func (r *Repository) Get(ctx context.Context, profileID, extensionID, key string) (json.RawMessage, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	var value []byte
	err = r.db.Pool().QueryRow(ctx, `
select value from public.extension_account_storage
where profile_id = $1 and extension_id = $2 and key = $3`, uid, extensionID, key).Scan(&value)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return json.RawMessage(value), nil
}

// Put upserts one value. Limits are checked under a transaction-scoped
// advisory lock on the account, so concurrent writes cannot overshoot them.
// Sizes are measured on Postgres's own jsonb text, which is what is stored.
func (r *Repository) Put(ctx context.Context, profileID, extensionID, key string, value json.RawMessage, limits Limits) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('extension_account_storage:' || $1::text, 0))`,
		uid); err != nil {
		return err
	}
	var size int64
	if err := tx.QueryRow(ctx, `select octet_length($1::jsonb::text)`, string(value)).Scan(&size); err != nil {
		return classify(err)
	}
	if size > int64(limits.MaxStoredValueBytes) {
		return ErrValueTooLarge
	}
	var extensionKeys, accountKeys int
	var accountBytes int64
	if err := tx.QueryRow(ctx, `
select count(*) filter (where extension_id = $2),
       count(*),
       coalesce(sum(octet_length(value::text)), 0)
from public.extension_account_storage
where profile_id = $1 and not (extension_id = $2 and key = $3)`,
		uid, extensionID, key).Scan(&extensionKeys, &accountKeys, &accountBytes); err != nil {
		return err
	}
	if extensionKeys >= limits.MaxKeysPerExtension {
		return ErrKeyLimit
	}
	if accountKeys >= limits.MaxKeysPerAccount || accountBytes+size > limits.MaxBytesPerAccount {
		return ErrAccountQuota
	}
	if _, err := tx.Exec(ctx, `
insert into public.extension_account_storage (profile_id, extension_id, key, value)
values ($1, $2, $3, $4::jsonb)
on conflict (profile_id, extension_id, key)
do update set value = excluded.value, updated_at = now()`, uid, extensionID, key, string(value)); err != nil {
		return classify(err)
	}
	return tx.Commit(ctx)
}

// classify turns Postgres rejections of client input into ErrInvalidValue:
// data exceptions (class 22, e.g. a \u0000 escape jsonb cannot store) and the
// table's check constraints.
func classify(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && (strings.HasPrefix(pgErr.Code, "22") || pgErr.Code == "23514") {
		return fmt.Errorf("%w: %s", ErrInvalidValue, pgErr.Message)
	}
	return err
}

func (r *Repository) Delete(ctx context.Context, profileID, extensionID, key string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
delete from public.extension_account_storage
where profile_id = $1 and extension_id = $2 and key = $3`, uid, extensionID, key)
	return err
}

var _ Store = (*Repository)(nil)
