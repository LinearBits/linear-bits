package clienterror

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
)

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

// GroupedErrorRow is one aggregated crash group from platform.client_error_reports.
type GroupedErrorRow struct {
	Fingerprint   string
	Count         int
	AffectedUsers int
	FirstSeen     time.Time
	LastSeen      time.Time
	Name          string
	Message       string
	Where         string
	App           string
	Release       string
}

// AdminReportRow is one raw report row from platform.client_error_reports.
type AdminReportRow struct {
	ID         string
	ProfileID  *string
	Name       string
	Message    string
	Stack      string
	Where      string
	URL        string
	Release    string
	App        string
	Tags       json.RawMessage
	Extra      json.RawMessage
	UserAgent  string
	OccurredAt *time.Time
	ReceivedAt time.Time
}

// ListGroupedReports returns all crash groups inside window (pre-validated interval literal).
func ListGroupedReports(ctx context.Context, q AdminQueryer, window string) ([]GroupedErrorRow, error) {
	rows, err := q.Query(ctx, `
with windowed as (
  select fingerprint, profile_id, received_at, id, name, message, where_at, app, release_id
  from platform.client_error_reports
  where received_at > now() - interval '`+window+`'
),
counts as (
  select
    fingerprint,
    count(*)::int as n,
    count(distinct profile_id)::int as affected,
    min(received_at) as first_seen,
    max(received_at) as last_seen
  from windowed
  group by fingerprint
),
latest as (
  select distinct on (fingerprint)
    fingerprint, name, message, where_at, app, release_id
  from windowed
  order by fingerprint, received_at desc, id desc
)
select c.fingerprint, c.n, c.affected, c.first_seen, c.last_seen,
       l.name, l.message, l.where_at, l.app, l.release_id
from counts c
join latest l on l.fingerprint = c.fingerprint
order by c.last_seen desc, c.fingerprint`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GroupedErrorRow{}
	for rows.Next() {
		var g GroupedErrorRow
		if err := rows.Scan(
			&g.Fingerprint, &g.Count, &g.AffectedUsers, &g.FirstSeen, &g.LastSeen,
			&g.Name, &g.Message, &g.Where, &g.App, &g.Release,
		); err != nil {
			return nil, err
		}
		out = append(out, g)
	}
	return out, rows.Err()
}

// ListReportsByFingerprint returns paginated raw error reports inside window.
func ListReportsByFingerprint(ctx context.Context, q AdminQueryer, fingerprint, window string, offset, limit int) ([]AdminReportRow, error) {
	rows, err := q.Query(ctx, `
select id::text, profile_id::text, name, message, stack, where_at, url,
       release_id, app, tags, extra, user_agent, occurred_at, received_at
from platform.client_error_reports
where fingerprint = $1 and received_at > now() - interval '`+window+`'
order by received_at desc, id desc
limit $2 offset $3`, fingerprint, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]AdminReportRow, 0, limit)
	for rows.Next() {
		var rep AdminReportRow
		var tags, extra []byte
		if err := rows.Scan(
			&rep.ID, &rep.ProfileID, &rep.Name, &rep.Message, &rep.Stack, &rep.Where,
			&rep.URL, &rep.Release, &rep.App, &tags, &extra, &rep.UserAgent,
			&rep.OccurredAt, &rep.ReceivedAt,
		); err != nil {
			return nil, err
		}
		rep.Tags = json.RawMessage(tags)
		rep.Extra = json.RawMessage(extra)
		out = append(out, rep)
	}
	return out, rows.Err()
}

// HasReportByFingerprint reports whether any error report exists for fingerprint.
func HasReportByFingerprint(ctx context.Context, q AdminQueryer, fingerprint string) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select exists(select 1 from platform.client_error_reports where fingerprint = $1)`, fingerprint).Scan(&ok)
	return ok, err
}

// InsertSourceMapResult reports the outcome of InsertSourceMapTx.
type InsertSourceMapResult int

const (
	SourceMapInserted InsertSourceMapResult = iota
	SourceMapIdentical
	SourceMapConflict
)

// InsertSourceMapTx stores a release source map in PostgreSQL, treating
// identical re-uploads as idempotent.
func InsertSourceMapTx(ctx context.Context, tx pgx.Tx, release, asset string, raw []byte) (InsertSourceMapResult, error) {
	return InsertSourceMapTxWithStorage(ctx, tx, nil, release, asset, raw)
}

// InsertSourceMapTxWithStorage stores a release source map in durable shared
// object storage (Railway Bucket / S3) when configured, keeping only metadata
// and canonical SHA-256 in PostgreSQL. When store is nil or non-durable, it
// stores the JSON payload in platform.error_source_maps.source_map.
func InsertSourceMapTxWithStorage(
	ctx context.Context,
	tx pgx.Tx,
	store SourceMapStorage,
	release, asset string,
	raw []byte,
) (InsertSourceMapResult, error) {
	if storage.IsDurable(store) {
		digest, err := canonicalSourceMapHash(raw)
		if err != nil {
			return 0, err
		}
		// Check whether an entry already exists before uploading multi-MB bytes.
		var (
			existingSHA        string
			existingStorageKey string
			hasLegacyJSON      bool
		)
		err = tx.QueryRow(ctx, `
select coalesce(content_sha256, ''), coalesce(storage_key, ''), (source_map is not null)
from platform.error_source_maps
where release_id = $1 and asset = $2`, release, asset).Scan(&existingSHA, &existingStorageKey, &hasLegacyJSON)
		if err == nil {
			if existingSHA != "" {
				if existingSHA == digest {
					return SourceMapIdentical, nil
				}
				return SourceMapConflict, nil
			}
			if hasLegacyJSON {
				var identical bool
				if cmpErr := tx.QueryRow(ctx,
					`select source_map = $3::jsonb from platform.error_source_maps where release_id=$1 and asset=$2`,
					release, asset, string(raw)).Scan(&identical); cmpErr == nil && identical {
					return SourceMapIdentical, nil
				}
			}
			return SourceMapConflict, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return 0, err
		}

		key, uploadedSHA, uploaded, upErr := uploadSourceMapObject(ctx, store, release, asset, raw)
		if upErr != nil {
			return 0, upErr
		}
		if uploaded {
			res, insErr := tx.Exec(ctx, `
insert into platform.error_source_maps(release_id, asset, source_map, storage_key, content_sha256)
values($1, $2, null, $3, $4)
on conflict(release_id, asset) do nothing`,
				release, asset, key, uploadedSHA)
			if insErr != nil {
				deleteSourceMapObject(ctx, store, key)
				return 0, insErr
			}
			if res.RowsAffected() > 0 {
				return SourceMapInserted, nil
			}
			// Concurrent writer beat us; check equality and clean up if key differs.
			var winnerKey, winnerSHA string
			var winnerLegacy bool
			if err := tx.QueryRow(ctx, `
select coalesce(storage_key, ''), coalesce(content_sha256, ''), (source_map is not null)
from platform.error_source_maps
where release_id=$1 and asset=$2`, release, asset).Scan(&winnerKey, &winnerSHA, &winnerLegacy); err == nil {
				if winnerKey != key {
					deleteSourceMapObject(ctx, store, key)
				}
				if winnerSHA != "" {
					if winnerSHA == uploadedSHA {
						return SourceMapIdentical, nil
					}
					return SourceMapConflict, nil
				}
				if winnerLegacy {
					var identical bool
					if cmpErr := tx.QueryRow(ctx,
						`select source_map = $3::jsonb from platform.error_source_maps where release_id=$1 and asset=$2`,
						release, asset, string(raw)).Scan(&identical); cmpErr == nil && identical {
						return SourceMapIdentical, nil
					}
				}
			}
			return SourceMapConflict, nil
		}
	}

	res, err := tx.Exec(ctx,
		`insert into platform.error_source_maps(release_id,asset,source_map) values($1,$2,$3::jsonb) on conflict(release_id,asset) do nothing`,
		release, asset, string(raw))
	if err != nil {
		return 0, err
	}
	if res.RowsAffected() > 0 {
		return SourceMapInserted, nil
	}
	var identical bool
	if err := tx.QueryRow(ctx,
		`select source_map = $3::jsonb from platform.error_source_maps where release_id=$1 and asset=$2`,
		release, asset, string(raw)).Scan(&identical); err == nil && identical {
		return SourceMapIdentical, nil
	}
	return SourceMapConflict, nil
}

// LoadSourceMap returns the stored source map JSON for (release, asset).
func LoadSourceMap(ctx context.Context, q AdminQueryer, release, asset string) ([]byte, error) {
	return LoadSourceMapWithStorage(ctx, q, nil, release, asset)
}

// LoadSourceMapWithStorage returns the stored source map JSON for (release, asset),
// reading from shared object storage when storage_key is set and falling back to
// legacy database JSONB rows.
func LoadSourceMapWithStorage(
	ctx context.Context,
	q AdminQueryer,
	store SourceMapStorage,
	release, asset string,
) ([]byte, error) {
	var (
		storageKey string
		raw        []byte
	)
	err := q.QueryRow(ctx, `
select coalesce(storage_key, ''), source_map
from platform.error_source_maps
where release_id=$1 and asset=$2`, release, asset).Scan(&storageKey, &raw)
	if database.IsNoRows(err) {
		return nil, pgx.ErrNoRows
	}
	if err != nil {
		return nil, err
	}
	if storageKey != "" {
		loaded, loadErr := downloadSourceMapObject(ctx, store, storageKey)
		if loadErr == nil {
			return loaded, nil
		}
		if len(raw) > 0 {
			slog.WarnContext(ctx, "clienterror: source map bucket read failed; falling back to legacy DB jsonb",
				"release", release, "asset", asset, "error", loadErr)
			return raw, nil
		}
		if errors.Is(loadErr, storage.ErrNotFound) {
			return nil, pgx.ErrNoRows
		}
		return nil, loadErr
	}
	if len(raw) == 0 {
		return nil, pgx.ErrNoRows
	}
	return raw, nil
}

// RecentErrorCounts returns (reportCount, affectedNonTestNonAnonUsers) between start and end (or last 24h when end is zero).
func RecentErrorCounts(ctx context.Context, q AdminQueryer, start, end time.Time, testProfileIDs, nonTestNonAnonProfileIDs []string) (int, int, error) {
	var rows pgx.Rows
	var err error
	if end.IsZero() {
		rows, err = q.Query(ctx, `select profile_id::text from platform.client_error_reports where received_at > $1`, start)
	} else {
		rows, err = q.Query(ctx, `select profile_id::text from platform.client_error_reports where received_at >= $1 and received_at < $2`, start, end)
	}
	if err != nil {
		return 0, 0, err
	}
	defer rows.Close()
	testSet := make(map[string]struct{}, len(testProfileIDs))
	for _, id := range testProfileIDs {
		testSet[id] = struct{}{}
	}
	realSet := make(map[string]struct{}, len(nonTestNonAnonProfileIDs))
	for _, id := range nonTestNonAnonProfileIDs {
		realSet[id] = struct{}{}
	}
	count := 0
	affected := map[string]struct{}{}
	for rows.Next() {
		var pid *string
		if err := rows.Scan(&pid); err != nil {
			return 0, 0, err
		}
		if pid == nil {
			count++
			continue
		}
		if _, isTest := testSet[*pid]; !isTest {
			count++
		}
		if _, isReal := realSet[*pid]; isReal {
			affected[*pid] = struct{}{}
		}
	}
	return count, len(affected), rows.Err()
}
