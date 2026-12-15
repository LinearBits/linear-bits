package clienterror

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Repository is the Postgres access layer for crash beacons. The single insert
// is hand-written rather than generated: it is one statement and it must stay
// readable next to the column checks in 132_client_error_reports.sql.
type Repository struct{ db *database.DB }

// No statement has been sent when pool acquisition fails.
type acquireError struct{ error }

func (e *acquireError) Unwrap() error { return e.error }

func NewRepository(db *database.DB) *Repository { return &Repository{db: db} }

func (r *Repository) Create(
	ctx context.Context,
	report Report,
	profileID *string,
	userAgent, ip string,
) error {
	if r == nil || r.db == nil {
		return errors.New("client error storage unavailable")
	}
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
insert into public.client_error_reports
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
	if r == nil || r.db == nil {
		return 0, errors.New("client error storage unavailable")
	}
	tag, err := r.db.Pool().Exec(ctx, `
delete from public.client_error_reports
where ctid = any (array(
  select ctid from public.client_error_reports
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
	if r == nil || r.db == nil {
		return 0, errors.New("client error storage unavailable")
	}
	tag, err := r.db.Pool().Exec(ctx, `delete from public.error_source_maps
 where (release_id, asset) in (
  select m.release_id, m.asset from public.error_source_maps m
  where m.created_at < $1 and not exists (
    select 1 from public.client_error_reports r where r.release_id = m.release_id
  ) order by m.created_at limit $2
 )`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

var (
	_ pruner          = (*Repository)(nil)
	_ sourceMapPruner = (*Repository)(nil)
)
