package extkit

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/pgkit"
)

// PGKVResourceStore stores generic JSON entity records inside the shared
// platform.extension_account_storage table, giving any module durable PostgreSQL
// CRUD + GDPR cascade without creating custom SQL tables or migrations.
type PGKVResourceStore struct {
	pool        *pgxpool.Pool
	extensionID string
	keyPrefix   string
	limits      AccountKVLimits
}

// NewPGKVStore creates a persistent Postgres KV ResourceStore for (module, entity).
func NewPGKVStore(pool *pgxpool.Pool, moduleName, entityName string) *PGKVResourceStore {
	return &PGKVResourceStore{
		pool:        pool,
		extensionID: strings.TrimSpace(moduleName),
		keyPrefix:   "entity:" + strings.TrimSpace(entityName) + ":",
		limits:      DefaultAccountKVLimits(),
	}
}

func (s *PGKVResourceStore) storageKey(id string) string {
	return s.keyPrefix + id
}

var (
	safeJSONFieldPattern = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_]{0,63}$`)
	errStorageFull       = fmt.Errorf("%w: storage quota exceeded: extensions share 1 MiB per account; delete or shorten an entry", ErrBadInput)
)

func (s *PGKVResourceStore) effectiveLimits() AccountKVLimits {
	l := s.limits
	def := DefaultAccountKVLimits()
	if l.MaxStoredValueBytes <= 0 {
		l.MaxStoredValueBytes = def.MaxStoredValueBytes
	}
	if l.MaxKeysPerExtension <= 0 {
		l.MaxKeysPerExtension = def.MaxKeysPerExtension
	}
	if l.MaxKeysPerAccount <= 0 {
		l.MaxKeysPerAccount = def.MaxKeysPerAccount
	}
	if l.MaxBytesPerAccount <= 0 {
		l.MaxBytesPerAccount = def.MaxBytesPerAccount
	}
	return l
}

func acquireStorageLock(ctx context.Context, tx pgx.Tx, uid any) error {
	_, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('extension_account_storage:' || $1::text, 0))`, uid)
	return err
}

func checkStorageQuotaLocked(
	ctx context.Context,
	tx pgx.Tx,
	uid any,
	extensionID string,
	newBytes int64,
	existingKey string,
	isCreate bool,
	limits AccountKVLimits,
) error {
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
		case extKeys >= limits.MaxKeysPerExtension:
			return fmt.Errorf("%w: storage quota exceeded: this extension already keeps %d entries; delete one first", ErrBadInput, limits.MaxKeysPerExtension)
		case totalKeys >= limits.MaxKeysPerAccount:
			return fmt.Errorf("%w: storage quota exceeded: the account already keeps %d entries; delete one first", ErrBadInput, limits.MaxKeysPerAccount)
		case totalBytes+newBytes > limits.MaxBytesPerAccount:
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
	if totalBytes+newBytes > limits.MaxBytesPerAccount {
		return errStorageFull
	}
	return nil
}

// buildListSQL constructs a parameterized PostgreSQL query that performs
// filtering, search, sorting, and pagination directly in SQL with exact total
// count so collections above 1,000 rows are never silently truncated.
func (s *PGKVResourceStore) buildListSQL(uid any, params ListParams) (sqlQuery string, args []any, canPushDown bool) {
	page := max(1, params.Page)
	size := params.Size
	if size <= 0 {
		size = 25
	}
	size = min(size, 200)
	if page-1 > 1_000_000/size {
		return "", nil, false
	}
	offset := (page - 1) * size

	var q strings.Builder
	args = make([]any, 0, 8+len(params.Filter)*2+len(params.SearchFields)*2)
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}

	q.WriteString("select value, count(*) over() as total_count from platform.extension_account_storage where profile_id = ")
	q.WriteString(addArg(uid))
	q.WriteString(" and extension_id = ")
	q.WriteString(addArg(s.extensionID))
	q.WriteString(" and key like ")
	q.WriteString(addArg(pgkit.EscapeLike(s.keyPrefix)))
	q.WriteString(` || '%' escape '\'`)

	for field, want := range params.Filter {
		if !safeJSONFieldPattern.MatchString(field) {
			return "", nil, false
		}
		if sub, ok := want.(map[string]any); ok {
			rawList, hasIn := sub["$in"]
			if !hasIn {
				return "", nil, false
			}
			list, ok := rawList.([]any)
			if !ok || len(list) == 0 {
				q.WriteString(" and false")
				continue
			}
			vals := make([]string, len(list))
			for i, item := range list {
				vals[i] = fmt.Sprint(item)
			}
			q.WriteString(" and value->>")
			q.WriteString(addArg(field))
			q.WriteString(" = any(")
			q.WriteString(addArg(vals))
			q.WriteString("::text[])")
			continue
		}
		if want == nil {
			q.WriteString(" and (value->")
			q.WriteString(addArg(field))
			q.WriteString(" is null or value->")
			q.WriteString(addArg(field))
			q.WriteString(" = 'null'::jsonb)")
			continue
		}
		q.WriteString(" and value->>")
		q.WriteString(addArg(field))
		q.WriteString(" = ")
		q.WriteString(addArg(fmt.Sprint(want)))
	}

	if queryText := strings.TrimSpace(params.Query); queryText != "" {
		likePattern := "%" + pgkit.EscapeLike(strings.ToLower(queryText)) + "%"
		if len(params.SearchFields) > 0 {
			for _, field := range params.SearchFields {
				if !safeJSONFieldPattern.MatchString(field) {
					return "", nil, false
				}
			}
			q.WriteString(" and (")
			for i, field := range params.SearchFields {
				if i > 0 {
					q.WriteString(" or ")
				}
				q.WriteString("lower(coalesce(value->>")
				q.WriteString(addArg(field))
				q.WriteString(", '')) like ")
				q.WriteString(addArg(likePattern))
				q.WriteString(` escape '\'`)
			}
			q.WriteString(")")
		} else {
			q.WriteString(" and lower(value::text) like ")
			q.WriteString(addArg(likePattern))
			q.WriteString(` escape '\'`)
		}
	}

	sortField := strings.TrimSpace(params.Sort)
	dir := "asc"
	if strings.HasPrefix(sortField, "-") {
		dir = "desc"
		sortField = strings.TrimPrefix(sortField, "-")
	}
	if sortField == "" {
		q.WriteString(" order by updated_at desc, key asc")
	} else if !safeJSONFieldPattern.MatchString(sortField) {
		return "", nil, false
	} else {
		q.WriteString(" order by lower(coalesce(value->>")
		q.WriteString(addArg(sortField))
		q.WriteString(", '')) ")
		q.WriteString(dir)
		q.WriteString(", key asc")
	}

	q.WriteString(" limit ")
	q.WriteString(addArg(size))
	q.WriteString(" offset ")
	q.WriteString(addArg(offset))
	return q.String(), args, true
}

func (s *PGKVResourceStore) List(ctx context.Context, params ListParams) (ListPage[map[string]any], error) {
	if s.pool == nil {
		return ListPage[map[string]any]{}, errors.New("database unavailable")
	}
	uid, err := pgkit.ParseUUID(params.ViewerID)
	if err != nil {
		return ListPage[map[string]any]{}, err
	}
	query, args, ok := s.buildListSQL(uid, params)
	if !ok {
		page := max(1, params.Page)
		size := params.Size
		if size <= 0 {
			size = 25
		}
		size = min(size, 200)
		if page-1 > 1_000_000/size {
			return ListPage[map[string]any]{}, fmt.Errorf("%w: page offset exceeds limit", ErrBadInput)
		}
		return ListPage[map[string]any]{}, fmt.Errorf("%w: invalid filter or sort field", ErrBadInput)
	}
	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return ListPage[map[string]any]{}, err
	}
	defer rows.Close()

	page := max(1, params.Page)
	size := params.Size
	if size <= 0 {
		size = 25
	}
	size = min(size, 200)

	docs := make([]map[string]any, 0)
	total := 0
	for rows.Next() {
		var raw []byte
		var rowTotal int
		if err := rows.Scan(&raw, &rowTotal); err != nil {
			return ListPage[map[string]any]{}, err
		}
		total = rowTotal
		var doc map[string]any
		if err := json.Unmarshal(raw, &doc); err == nil && doc != nil {
			docs = append(docs, doc)
		}
	}
	if err := rows.Err(); err != nil {
		return ListPage[map[string]any]{}, err
	}
	return ListPage[map[string]any]{
		Items:   docs,
		Total:   total,
		Page:    page,
		Size:    size,
		HasMore: (page-1)*size+len(docs) < total,
	}, nil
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
	} else if !isValidRecordID(id) {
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
	limits := s.effectiveLimits()
	if len(safeJSON) > limits.MaxStoredValueBytes {
		return nil, fmt.Errorf("%w: document exceeds %d bytes", ErrBadInput, limits.MaxStoredValueBytes)
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := acquireStorageLock(ctx, tx, uid); err != nil {
		return nil, err
	}
	if err := checkStorageQuotaLocked(ctx, tx, uid, s.extensionID, int64(len(safeJSON)), "", true, limits); err != nil {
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
	// Acquire the per-account advisory lock exactly once per transaction.
	if err := acquireStorageLock(ctx, tx, uid); err != nil {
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
	limits := s.effectiveLimits()
	if len(safeJSON) > limits.MaxStoredValueBytes {
		return nil, fmt.Errorf("%w: document exceeds %d bytes", ErrBadInput, limits.MaxStoredValueBytes)
	}
	if err := checkStorageQuotaLocked(ctx, tx, uid, s.extensionID, int64(len(safeJSON)), storageKey, false, limits); err != nil {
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
