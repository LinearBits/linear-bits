package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// Synced record collections: learner work the browser used to keep only on the
// device. Each is one route (see synced_records_api.go) and one value of
// learner_synced_records.collection.
const (
	SyncedCollectionScratchPads     = "scratch-pads"
	SyncedCollectionRunHistory      = "run-history"
	SyncedCollectionTypeAlongRecord = "typealong-records"
)

// SyncedRecordLimits bound one account's rows in one collection. Byte sizes are
// measured on the stored jsonb text, which can be longer than what was sent.
type SyncedRecordLimits struct {
	MaxRecordBytes     int
	MaxRecords         int
	MaxCollectionBytes int64
}

// DefaultSyncedRecordLimits: a scratch pad or a run-history ring is far below
// the record cap; the collection caps hold a heavy learner's whole device.
var DefaultSyncedRecordLimits = SyncedRecordLimits{
	MaxRecordBytes:     512 << 10,
	MaxRecords:         4000,
	MaxCollectionBytes: 16 << 20,
}

const (
	maxSyncedRecordKeyLength = 512
	// maxSyncedRecordPush bounds one PUT; the client chunks under the 2 MiB body
	// ceiling well before this.
	maxSyncedRecordPush = 1000
	// syncedRecordFutureSkew caps how far ahead a client clock may stamp a
	// record, so one skewed device cannot win every later write.
	syncedRecordFutureSkew = 24 * time.Hour
)

var (
	// ErrSyncedRecordQuota: the write would leave the collection over its limits.
	ErrSyncedRecordQuota = errors.New("synced records: collection full")
	// ErrSyncedRecordTooLarge: one record's stored form exceeds MaxRecordBytes.
	ErrSyncedRecordTooLarge = errors.New("synced records: record too large")
	// ErrSyncedRecordInvalid: valid JSON that Postgres cannot store as jsonb.
	ErrSyncedRecordInvalid = errors.New("synced records: record cannot be stored")
)

// SyncedRecordDTO is one record as the client sends and reads it.
type SyncedRecordDTO struct {
	Key       string          `json:"key"`
	Body      json.RawMessage `json:"body"`
	UpdatedAt time.Time       `json:"updatedAt"`
}

// SyncedRecordDeleteDTO removes a record the client last saw at UpdatedAt. A
// row another device has written since is newer and stays.
type SyncedRecordDeleteDTO struct {
	Key       string    `json:"key"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// SyncedRecordsSaveResult counts what a push changed. A record older than the
// stored row, or a delete of a row written since, changes nothing.
type SyncedRecordsSaveResult struct {
	Saved   int `json:"saved"`
	Deleted int `json:"deleted"`
}

func validSyncedRecordKey(key string) bool {
	return key != "" && len(key) <= maxSyncedRecordKeyLength &&
		strings.TrimSpace(key) == key && !strings.ContainsRune(key, 0)
}

// ListSyncedRecords returns every record the caller owns in collection. The
// writer's row cap bounds this read, so the limit here never truncates.
func (r *Repository) ListSyncedRecords(ctx context.Context, ownerID, collection string) ([]SyncedRecordDTO, error) {
	if r == nil || r.db == nil || r.db.Q == nil {
		return nil, errors.New("synced records store unavailable")
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.ListLearnerSyncedRecords(ctx, postgres.ListLearnerSyncedRecordsParams{
		ProfileID:  uid,
		Collection: collection,
		Limit:      int32(DefaultSyncedRecordLimits.MaxRecords),
	})
	if err != nil {
		return nil, err
	}
	out := make([]SyncedRecordDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, SyncedRecordDTO{
			Key:       row.RecordKey,
			Body:      json.RawMessage(row.Body),
			UpdatedAt: row.ClientUpdatedAt.Time.UTC(),
		})
	}
	return out, nil
}

// SaveSyncedRecords applies one push: newer records replace older rows, and a
// delete removes a row no newer than the copy the client last saw. Limits are
// checked after the writes, under a transaction-scoped advisory lock on the
// account, so concurrent pushes cannot overshoot them together.
func (r *Repository) SaveSyncedRecords(
	ctx context.Context,
	ownerID, collection string,
	records []SyncedRecordDTO,
	deleted []SyncedRecordDeleteDTO,
	limits SyncedRecordLimits,
) (SyncedRecordsSaveResult, error) {
	var result SyncedRecordsSaveResult
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return result, errors.New("synced records store unavailable")
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return result, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return result, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	q := r.db.Q.WithTx(tx)
	if err := q.LockLearnerSyncedRecords(ctx, uid); err != nil {
		return result, err
	}
	// One pipelined round trip: a push carries up to maxSyncedRecordPush rows of
	// each kind, and a statement per row held the account lock and a pooled
	// connection for thousands of sequential round trips on a first sync.
	batch := &pgx.Batch{}
	for _, del := range deleted {
		batch.Queue(deleteSyncedRecordSQL, uid, collection, del.Key,
			pgtype.Timestamptz{Time: del.UpdatedAt, Valid: true})
	}
	for _, rec := range records {
		batch.Queue(upsertSyncedRecordSQL, uid, collection, rec.Key, []byte(rec.Body),
			pgtype.Timestamptz{Time: rec.UpdatedAt, Valid: true})
	}
	if batch.Len() > 0 {
		br := tx.SendBatch(ctx, batch)
		for i := range batch.Len() {
			tag, err := br.Exec()
			if err != nil {
				_ = br.Close()
				if i >= len(deleted) {
					return result, classifySyncedRecordErr(err)
				}
				return result, err
			}
			if i < len(deleted) {
				result.Deleted += int(tag.RowsAffected())
			} else {
				result.Saved += int(tag.RowsAffected())
			}
		}
		if err := br.Close(); err != nil {
			return result, err
		}
	}
	usage, err := q.LearnerSyncedRecordUsage(ctx, postgres.LearnerSyncedRecordUsageParams{
		ProfileID:  uid,
		Collection: collection,
	})
	if err != nil {
		return result, err
	}
	if int(usage.Records) > limits.MaxRecords || usage.Bytes > limits.MaxCollectionBytes {
		return SyncedRecordsSaveResult{}, ErrSyncedRecordQuota
	}
	if err := tx.Commit(ctx); err != nil {
		return SyncedRecordsSaveResult{}, err
	}
	return result, nil
}

// deleteSyncedRecordSQL and upsertSyncedRecordSQL are queued in one batch by
// SaveSyncedRecords. An older write never replaces or deletes a newer one.
const (
	deleteSyncedRecordSQL = `
delete from public.learner_synced_records
where profile_id = $1 and collection = $2 and record_key = $3 and client_updated_at <= $4`
	upsertSyncedRecordSQL = `
insert into public.learner_synced_records (profile_id, collection, record_key, body, client_updated_at)
values ($1, $2, $3, $4, $5)
on conflict (profile_id, collection, record_key) do update
set body = excluded.body,
    client_updated_at = excluded.client_updated_at,
    updated_at = now()
where learner_synced_records.client_updated_at <= excluded.client_updated_at`
)

// classifySyncedRecordErr turns Postgres rejections of client input into
// ErrSyncedRecordInvalid (class 22, e.g. a \u0000 escape jsonb cannot store)
// and the table's size check into ErrSyncedRecordTooLarge.
func classifySyncedRecordErr(err error) error {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return err
	}
	if pgErr.Code == "23514" && strings.Contains(pgErr.ConstraintName, "body") {
		return fmt.Errorf("%w: %s", ErrSyncedRecordTooLarge, pgErr.Message)
	}
	if strings.HasPrefix(pgErr.Code, "22") || pgErr.Code == "23514" {
		return fmt.Errorf("%w: %s", ErrSyncedRecordInvalid, pgErr.Message)
	}
	return err
}
