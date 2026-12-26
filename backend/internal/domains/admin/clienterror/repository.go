package clienterror

import (
	"context"
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// RepositoryOption configures optional collaborators on clienterror.Repository.
type RepositoryOption func(*Repository)

// WithSourceMapStorage wires shared object storage so orphan source map pruning
// also removes bucket objects.
func WithSourceMapStorage(store SourceMapStorage) RepositoryOption {
	return func(r *Repository) {
		r.sourceMaps = store
	}
}

// Repository is the Postgres access layer for crash beacons. The single insert
// is hand-written rather than generated: it is one statement and it must stay
// readable next to the column checks in 132_client_error_reports.sql.
type Repository struct {
	db         *database.DB
	sourceMaps SourceMapStorage
}

// No statement has been sent when pool acquisition fails.
type acquireError struct{ error }

func (e *acquireError) Unwrap() error { return e.error }

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

func (r *Repository) Create(
	ctx context.Context,
	report Report,
	profileID *string,
	userAgent, ip string,
) error {
	tags, err := json.Marshal(report.Tags)
	if err != nil {
		return err
	}
	extra, err := json.Marshal(report.Extra)
	if err != nil {
		return err
	}
	conn, err := r.db.Pool().Acquire(ctx)
	if err != nil {
		return &acquireError{err}
	}
	defer conn.Release()
	_, err = conn.Exec(ctx, `
insert into platform.client_error_reports
  (profile_id, fingerprint, name, message, stack, where_at, url, release_id, app,
   tags, extra, user_agent, client_ip, occurred_at)
values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13, $14)`,
		profileID, report.Fingerprint, report.Name, report.Message, report.Stack,
		report.Where, report.URL, report.Release, report.App,
		string(tags), string(extra), userAgent, ip, report.OccurredAt,
	)
	return err
}

// DeleteOlderThan removes at most `limit` expired reports.
//
// The ctid subquery is what keeps this off the table for long: it plans as an
// index scan on client_error_reports_received_idx bounded by LIMIT, so the
// DELETE locks a known-small set of rows instead of every row behind the cutoff.
// A plain `delete ... where received_at < $1` would be one unbounded statement
// holding locks and WAL for its whole run, against a table whose insert path is
// an unauthenticated beacon that must never stall.
func (r *Repository) DeleteOlderThan(
	ctx context.Context,
	cutoff time.Time,
	limit int,
) (int64, error) {
	tag, err := r.db.Pool().Exec(ctx, `
delete from platform.client_error_reports
where ctid = any (array(
  select ctid from platform.client_error_reports
  where received_at < $1
  order by received_at
  limit $2
))`,
		cutoff, limit,
	)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// DeleteOrphanSourceMaps removes at most `limit` maps older than cutoff whose
// release no longer has any report. client_error_reports has no release_id
// index, so the anti-join reads the whole table: the sweep runs it once per
// pass, after the report batches, not once per batch.
func (r *Repository) DeleteOrphanSourceMaps(ctx context.Context, cutoff time.Time, limit int) (int64, error) {
	rows, err := r.db.Pool().Query(ctx, `delete from platform.error_source_maps
 where (release_id, asset) in (
  select m.release_id, m.asset from platform.error_source_maps m
  where m.created_at < $1 and not exists (
    select 1 from platform.client_error_reports r where r.release_id = m.release_id
  ) order by m.created_at limit $2
 )
 returning coalesce(storage_key, '')`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	var (
		removed int64
		keys    []string
	)
	for rows.Next() {
		var key string
		if scanErr := rows.Scan(&key); scanErr != nil {
			rows.Close()
			return removed, scanErr
		}
		removed++
		if key != "" {
			keys = append(keys, key)
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return removed, err
	}
	rows.Close()
	for _, key := range keys {
		deleteSourceMapObject(ctx, r.sourceMaps, key)
	}
	return removed, nil
}

var (
	_ pruner          = (*Repository)(nil)
	_ sourceMapPruner = (*Repository)(nil)
)
