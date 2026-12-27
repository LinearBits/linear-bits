package extkit

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PGKVResourceStore stores generic JSON entity records inside the shared
// platform.extension_account_storage table, giving any module durable PostgreSQL
// CRUD + GDPR cascade without creating custom SQL tables or migrations.
type PGKVResourceStore struct {
	pool        *pgxpool.Pool
	extensionID string
	keyPrefix   string
}

// NewPGKVStore creates a persistent Postgres KV ResourceStore for (module, entity).
func NewPGKVStore(pool *pgxpool.Pool, moduleName, entityName string) *PGKVResourceStore {
	return &PGKVResourceStore{
		pool:        pool,
		extensionID: strings.TrimSpace(moduleName),
		keyPrefix:   "entity:" + strings.TrimSpace(entityName) + ":",
	}
}

func (s *PGKVResourceStore) storageKey(id string) string {
	return s.keyPrefix + id
}

const (
	maxExtensionDocBytes  = 64 << 10
	maxExtensionKeys      = 100
	maxAccountStorageKeys = 1000
	maxAccountStorageByte = 1 << 20
)

var errStorageFull = fmt.Errorf("%w: storage quota exceeded: extensions share 1 MiB per account; delete or shorten an entry", ErrBadInput)

func lockAndCheckStorageQuota(
	ctx context.Context,
	tx pgx.Tx,
	uid any,
	extensionID string,
	newBytes int64,
	existingKey string,
	isCreate bool,
) error {
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('extension_account_storage:' || $1::text, 0))`, uid); err != nil {
		return err
	}
	var extKeys, totalKeys int
	var totalBytes int64
	if isCreate {
		if err := tx.QueryRow(ctx, `
select count(*) filter (where extension_id = $2),
       count(*),
       coalesce(sum(octet_length(value::text)), 0)
from platform.extension_account_storage
where profile_id = $1`, uid, extensionID).Scan(&extKeys, &totalKeys, &totalBytes); err != nil {
			return err
		}
		switch {
		case extKeys >= maxExtensionKeys:
			return fmt.Errorf("%w: storage quota exceeded: this extension already keeps %d entries; delete one first", ErrBadInput, maxExtensionKeys)
		case totalKeys >= maxAccountStorageKeys:
			return fmt.Errorf("%w: storage quota exceeded: the account already keeps %d entries; delete one first", ErrBadInput, maxAccountStorageKeys)
		case totalBytes+newBytes > maxAccountStorageByte:
			return errStorageFull
		}
		return nil
	}
	if err := tx.QueryRow(ctx, `
select coalesce(sum(octet_length(value::text)), 0)
from platform.extension_account_storage
where profile_id = $1 and not (extension_id = $2 and key = $3)`, uid, extensionID, existingKey).Scan(&totalBytes); err != nil {
		return err
	}
	if totalBytes+newBytes > maxAccountStorageByte {
		return errStorageFull
	}
	return nil
}

func escapeLikePrefix(prefix string) string {
	return pgkit.EscapeLike(prefix)
}

func (s *PGKVResourceStore) List(ctx context.Context, params ListParams) (ListPage[map[string]any], error) {
	if s.pool == nil {
		return ListPage[map[string]any]{}, errors.New("database unavailable")
	}
	uid, err := pgkit.ParseUUID(params.ViewerID)
	if err != nil {
		return ListPage[map[string]any]{}, err
	}
	rows, err := s.pool.Query(ctx, `
select value
from platform.extension_account_storage
where profile_id = $1 and extension_id = $2 and key like $3 || '%' escape '\'
order by updated_at desc
limit 1000`, uid, s.extensionID, escapeLikePrefix(s.keyPrefix))
	if err != nil {
		return ListPage[map[string]any]{}, err
	}
	defer rows.Close()

	var docs []map[string]any
	for rows.Next() {
		var raw []byte
		if err := rows.Scan(&raw); err != nil {
			return ListPage[map[string]any]{}, err
		}
		var doc map[string]any
		if err := json.Unmarshal(raw, &doc); err == nil && doc != nil {
			docs = append(docs, doc)
		}
	}
	if err := rows.Err(); err != nil {
		return ListPage[map[string]any]{}, err
	}
	return queryDocuments(docs, params), nil
}

func (s *PGKVResourceStore) Get(ctx context.Context, viewerID, id string) (map[string]any, error) {
	if s.pool == nil {
		return nil, errors.New("database unavailable")
	}
	uid, err := pgkit.ParseUUID(viewerID)
	if err != nil {
		return nil, err
	}
	var raw []byte
	err = s.pool.QueryRow(ctx, `
select value
from platform.extension_account_storage
where profile_id = $1 and extension_id = $2 and key = $3`,
		uid, s.extensionID, s.storageKey(id)).Scan(&raw)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, err
	}
	return doc, nil
}

func (s *PGKVResourceStore) Create(ctx context.Context, viewerID string, payload json.RawMessage) (map[string]any, error) {
	if s.pool == nil {
		return nil, errors.New("database unavailable")
	}
	uid, err := pgkit.ParseUUID(viewerID)
	if err != nil {
		return nil, err
	}
	doc, err := decodeObjectPayload(payload)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	id, _ := doc["id"].(string)
	id = strings.TrimSpace(id)
	if id == "" {
		id, err = pgkit.NewUUID()
		if err != nil {
			return nil, err
		}
	} else if !safeIDPattern.MatchString(id) {
		return nil, fmt.Errorf("%w: invalid id", ErrBadInput)
	}
	doc["id"] = id
	doc["createdAt"] = now
	doc["updatedAt"] = now
	encoded, err := json.Marshal(doc)
	if err != nil {
		return nil, err
	}
	safeJSON, err := pgkit.JSONBSafe(encoded)
	if err != nil {
		return nil, fmt.Errorf("%w: invalid jsonb", ErrBadInput)
	}
	if len(safeJSON) > maxExtensionDocBytes {
		return nil, fmt.Errorf("%w: document exceeds 64 KiB", ErrBadInput)
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockAndCheckStorageQuota(ctx, tx, uid, s.extensionID, int64(len(safeJSON)), "", true); err != nil {
		return nil, err
	}
	tag, err := tx.Exec(ctx, `
insert into platform.extension_account_storage (profile_id, extension_id, key, value, updated_at)
values ($1, $2, $3, $4::jsonb, now())
on conflict do nothing`, uid, s.extensionID, s.storageKey(id), string(safeJSON))
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrConflict
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return doc, nil
}

func (s *PGKVResourceStore) Update(
	ctx context.Context,
	viewerID, id string,
	payload json.RawMessage,
	expectedUpdatedAt string,
) (map[string]any, error) {
	if s.pool == nil {
		return nil, errors.New("database unavailable")
	}
	uid, err := pgkit.ParseUUID(viewerID)
	if err != nil {
		return nil, err
	}
	patch, err := decodeObjectPayload(payload)
	if err != nil {
		return nil, err
	}
	delete(patch, "expectedUpdatedAt")

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	storageKey := s.storageKey(id)
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('extension_account_storage:' || $1::text, 0))`, uid); err != nil {
		return nil, err
	}
	var raw []byte
	err = tx.QueryRow(ctx, `
select value
from platform.extension_account_storage
where profile_id = $1 and extension_id = $2 and key = $3
for update`,
		uid, s.extensionID, storageKey).Scan(&raw)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	var existing map[string]any
	if err := json.Unmarshal(raw, &existing); err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, ErrNotFound
	}
	if expectedUpdatedAt != "" {
		if cur, _ := existing["updatedAt"].(string); cur != "" && cur != expectedUpdatedAt {
			return nil, ErrConflict
		}
	}
	createdAt, hasCreatedAt := existing["createdAt"]
	for k, v := range patch {
		existing[k] = v
	}
	if hasCreatedAt {
		existing["createdAt"] = createdAt
	}
	existing["id"] = id
	existing["updatedAt"] = time.Now().UTC().Format(time.RFC3339Nano)
	encoded, err := json.Marshal(existing)
	if err != nil {
		return nil, err
	}
	safeJSON, err := pgkit.JSONBSafe(encoded)
	if err != nil {
		return nil, fmt.Errorf("%w: invalid jsonb", ErrBadInput)
	}
	if len(safeJSON) > maxExtensionDocBytes {
		return nil, fmt.Errorf("%w: document exceeds 64 KiB", ErrBadInput)
	}
	if err := lockAndCheckStorageQuota(ctx, tx, uid, s.extensionID, int64(len(safeJSON)), storageKey, false); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `
update platform.extension_account_storage
set value = $4::jsonb, updated_at = now()
where profile_id = $1 and extension_id = $2 and key = $3`,
		uid, s.extensionID, storageKey, string(safeJSON)); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return existing, nil
}

func (s *PGKVResourceStore) Delete(ctx context.Context, viewerID, id string) error {
	if s.pool == nil {
		return errors.New("database unavailable")
	}
	uid, err := pgkit.ParseUUID(viewerID)
	if err != nil {
		return err
	}
	tag, err := s.pool.Exec(ctx, `
delete from platform.extension_account_storage
where profile_id = $1 and extension_id = $2 and key = $3`,
		uid, s.extensionID, s.storageKey(id))
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
