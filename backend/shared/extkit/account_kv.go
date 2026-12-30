package extkit

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/pgkit"
)

// AccountKVStore provides direct per-(profile_id, extension_id, key) access to
// platform.extension_account_storage, which shared/extkit owns.
type AccountKVStore struct {
	pool *pgxpool.Pool
}

// AccountKVLimits bounds per-value, per-extension, and per-account storage.
type AccountKVLimits struct {
	MaxStoredValueBytes int
	MaxKeysPerExtension int
	MaxKeysPerAccount   int
	MaxBytesPerAccount  int64
	// ExpectedVersion optionally guards a write. "*" requires a new key.
	ExpectedVersion string
}

// DefaultAccountKVLimits returns the canonical shared storage quotas used by
// both AccountKVStore and PGKVResourceStore.
func DefaultAccountKVLimits() AccountKVLimits {
	return AccountKVLimits{
		MaxStoredValueBytes: 64 << 10,
		MaxKeysPerExtension: 100,
		MaxKeysPerAccount:   1000,
		MaxBytesPerAccount:  1 << 20,
	}
}

var (
	// ErrKVValueTooLarge reports a jsonb payload exceeding MaxStoredValueBytes.
	ErrKVValueTooLarge = errors.New("extkit: value too large")
	// ErrKVKeyLimit reports exceeding MaxKeysPerExtension.
	ErrKVKeyLimit = errors.New("extkit: extension key limit reached")
	// ErrKVAccountQuota reports exceeding MaxKeysPerAccount or MaxBytesPerAccount.
	ErrKVAccountQuota = errors.New("extkit: account storage quota reached")
	// ErrKVInvalidValue reports a payload rejected by Postgres jsonb/check constraints.
	ErrKVInvalidValue   = errors.New("extkit: invalid jsonb value")
	ErrKVVersionChanged = errors.New("extkit: stored value changed")
)

// AccountKVVersion identifies a stored JSON value using the same bytes returned by Get.
func AccountKVVersion(value json.RawMessage) string {
	return fmt.Sprintf(`"%x"`, sha256.Sum256(value))
}

// NewAccountKVStore returns a typed KV store over pool.
func NewAccountKVStore(pool *pgxpool.Pool) *AccountKVStore {
	return &AccountKVStore{pool: pool}
}

// Keys returns all stored keys for (profileID, extensionID) ordered lexicographically.
func (s *AccountKVStore) Keys(ctx context.Context, profileID, extensionID string) ([]string, error) {
	uid, err := pgkit.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := s.pool.Query(ctx, `
select key from platform.extension_account_storage
where profile_id = $1 and extension_id = $2
order by key`, uid, extensionID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// Get returns the raw jsonb value stored for (profileID, extensionID, key), or ErrNotFound.
func (s *AccountKVStore) Get(ctx context.Context, profileID, extensionID, key string) (json.RawMessage, error) {
	uid, err := pgkit.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	var value []byte
	err = s.pool.QueryRow(ctx, `
select value from platform.extension_account_storage
where profile_id = $1 and extension_id = $2 and key = $3`, uid, extensionID, key).Scan(&value)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return json.RawMessage(value), nil
}

// Put upserts one value under a transaction-scoped advisory lock on the account
// so concurrent writes cannot overshoot limits. Sizes are measured on Postgres's
// own jsonb text representation.
func (s *AccountKVStore) Put(
	ctx context.Context,
	profileID, extensionID, key string,
	value json.RawMessage,
	limits AccountKVLimits,
) error {
	uid, err := pgkit.ParseUUID(profileID)
	if err != nil {
		return err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('extension_account_storage:' || $1::text, 0))`,
		uid); err != nil {
		return err
	}
	if expected := limits.ExpectedVersion; expected != "" {
		var current []byte
		err := tx.QueryRow(ctx, `
select value from platform.extension_account_storage
where profile_id = $1 and extension_id = $2 and key = $3
for update`, uid, extensionID, key).Scan(&current)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if (errors.Is(err, pgx.ErrNoRows) && expected != "*") ||
			(err == nil && expected != AccountKVVersion(current)) {
			return ErrKVVersionChanged
		}
	}
	var size int64
	if err := tx.QueryRow(ctx, `select octet_length($1::jsonb::text)`, string(value)).Scan(&size); err != nil {
		return classifyKVError(err)
	}
	if size > int64(limits.MaxStoredValueBytes) {
		return ErrKVValueTooLarge
	}
	var extensionKeys, accountKeys int
	var accountBytes int64
	if err := tx.QueryRow(ctx, `
select count(*) filter (where extension_id = $2),
       count(*),
       coalesce(sum(octet_length(value::text)), 0)
from platform.extension_account_storage
where profile_id = $1 and not (extension_id = $2 and key = $3)`,
		uid, extensionID, key).Scan(&extensionKeys, &accountKeys, &accountBytes); err != nil {
		return err
	}
	if extensionKeys >= limits.MaxKeysPerExtension {
		return ErrKVKeyLimit
	}
	if accountKeys >= limits.MaxKeysPerAccount || accountBytes+size > limits.MaxBytesPerAccount {
		return ErrKVAccountQuota
	}
	if _, err := tx.Exec(ctx, `
insert into platform.extension_account_storage (profile_id, extension_id, key, value)
values ($1, $2, $3, $4::jsonb)
on conflict (profile_id, extension_id, key)
do update set value = excluded.value, updated_at = now()`, uid, extensionID, key, string(value)); err != nil {
		return classifyKVError(err)
	}
	return tx.Commit(ctx)
}

// Delete removes (profileID, extensionID, key). Deleting an absent key is a no-op.
func (s *AccountKVStore) Delete(ctx context.Context, profileID, extensionID, key string) error {
	uid, err := pgkit.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = s.pool.Exec(ctx, `
delete from platform.extension_account_storage
where profile_id = $1 and extension_id = $2 and key = $3`, uid, extensionID, key)
	return err
}

func classifyKVError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && (strings.HasPrefix(pgErr.Code, "22") || pgErr.Code == "23514") {
		return fmt.Errorf("%w: %s", ErrKVInvalidValue, pgErr.Message)
	}
	return err
}
