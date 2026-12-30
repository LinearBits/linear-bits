package extstorage

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/extkit"
)

// Repository delegates platform.extension_account_storage operations to
// shared/extkit, which owns the table.
type Repository struct {
	kv *extkit.AccountKVStore
}

// NewRepository returns a Store over db (must be non-nil).
func NewRepository(db *database.DB) *Repository {
	return &Repository{kv: extkit.NewAccountKVStore(db.Pool())}
}

func (r *Repository) Keys(ctx context.Context, profileID, extensionID string) ([]string, error) {
	return r.kv.Keys(ctx, profileID, extensionID)
}

func (r *Repository) Get(ctx context.Context, profileID, extensionID, key string) (json.RawMessage, error) {
	value, err := r.kv.Get(ctx, profileID, extensionID, key)
	if errors.Is(err, extkit.ErrNotFound) {
		return nil, ErrNotFound
	}
	return value, err
}

// Put upserts one value. Limits are checked under a transaction-scoped
// advisory lock on the account, so concurrent writes cannot overshoot them.
func (r *Repository) Put(ctx context.Context, profileID, extensionID, key string, value json.RawMessage, limits Limits) error {
	err := r.kv.Put(ctx, profileID, extensionID, key, value, extkit.AccountKVLimits{
		MaxStoredValueBytes: limits.MaxStoredValueBytes,
		MaxKeysPerExtension: limits.MaxKeysPerExtension,
		MaxKeysPerAccount:   limits.MaxKeysPerAccount,
		MaxBytesPerAccount:  limits.MaxBytesPerAccount,
		ExpectedVersion:     limits.expectedVersion,
	})
	switch {
	case err == nil:
		return nil
	case errors.Is(err, extkit.ErrKVVersionChanged):
		return ErrVersionChanged
	case errors.Is(err, extkit.ErrKVValueTooLarge):
		return ErrValueTooLarge
	case errors.Is(err, extkit.ErrKVKeyLimit):
		return ErrKeyLimit
	case errors.Is(err, extkit.ErrKVAccountQuota):
		return ErrAccountQuota
	case errors.Is(err, extkit.ErrKVInvalidValue):
		return fmt.Errorf("%w: %w", ErrInvalidValue, err)
	default:
		return err
	}
}

func (r *Repository) Delete(ctx context.Context, profileID, extensionID, key string) error {
	return r.kv.Delete(ctx, profileID, extensionID, key)
}

var _ Store = (*Repository)(nil)
