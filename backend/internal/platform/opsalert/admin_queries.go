package opsalert

import (
	"context"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

// AlertEventRow is one row from platform.ops_alert_events for admin operations.
type AlertEventRow struct {
	Key            string
	LastFiredAt    time.Time
	LastMessage    string
	FireCount      int
	UpdatedAt      time.Time
	AcknowledgedAt *time.Time
	AcknowledgedBy *string
}

// TriageRow is one row from platform.client_error_triage.
type TriageRow struct {
	Fingerprint string
	Status      string
	Note        string
	UpdatedBy   *string
	UpdatedAt   *time.Time
}

// HasAlertEventsTable reports whether platform.ops_alert_events exists.
func HasAlertEventsTable(ctx context.Context, q AdminQueryer) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select to_regclass('platform.ops_alert_events') is not null`).Scan(&ok)
	return ok, err
}

// AlertAckColumnsExist reports whether acknowledgement columns exist on platform.ops_alert_events.
func AlertAckColumnsExist(ctx context.Context, q AdminQueryer) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select exists (
  select 1 from information_schema.columns
  where table_schema = 'platform' and table_name = 'ops_alert_events' and column_name = 'acknowledged_at')`).Scan(&ok)
	return ok, err
}

// ListAlertEvents lists alert events with optional search and unacknowledged filter.
func ListAlertEvents(ctx context.Context, q AdminQueryer, likePattern string, hasAck, unackedOnly bool, offset, limit int) ([]AlertEventRow, int, bool, error) {
	where := "true"
	args := []any{}
	if likePattern != "" {
		args = append(args, likePattern)
		where = "(key ilike $1 or last_message ilike $1)"
	}
	ackCols := "null::timestamptz, null::text"
	if hasAck {
		ackCols = "acknowledged_at, acknowledged_by::text"
		if unackedOnly {
			where += " and (acknowledged_at is null or acknowledged_at < last_fired_at)"
		}
	}
	var total int
	if err := q.QueryRow(ctx, `select count(*) from platform.ops_alert_events where `+where, args...).Scan(&total); err != nil {
		return nil, 0, true, err
	}
	args = append(args, limit, offset)
	n := len(args)
	rows, err := q.Query(ctx, `select key, last_fired_at, last_message, fire_count, updated_at, `+ackCols+`
  from platform.ops_alert_events where `+where+`
  order by last_fired_at desc, key limit $`+strconv.Itoa(n-1)+` offset $`+strconv.Itoa(n), args...)
	if err != nil {
		return nil, 0, false, err
	}
	defer rows.Close()
	out := []AlertEventRow{}
	for rows.Next() {
		var row AlertEventRow
		if err := rows.Scan(&row.Key, &row.LastFiredAt, &row.LastMessage, &row.FireCount, &row.UpdatedAt,
			&row.AcknowledgedAt, &row.AcknowledgedBy); err != nil {
			return nil, 0, false, err
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, false, err
	}
	return out, total, false, nil
}

// LockAlertEventForUpdate locks one alert row inside tx. Returns found=false when missing.
func LockAlertEventForUpdate(ctx context.Context, tx pgx.Tx, key string) (AlertEventRow, bool, error) {
	var row AlertEventRow
	err := tx.QueryRow(ctx, `
select key, last_fired_at, last_message, fire_count, updated_at, acknowledged_at, acknowledged_by::text
  from platform.ops_alert_events where key = $1 for update`, key).
		Scan(&row.Key, &row.LastFiredAt, &row.LastMessage, &row.FireCount, &row.UpdatedAt,
			&row.AcknowledgedAt, &row.AcknowledgedBy)
	if database.IsNoRows(err) {
		return AlertEventRow{}, false, nil
	}
	if err != nil {
		return AlertEventRow{}, false, err
	}
	return row, true, nil
}

// AcknowledgeAlertEventTx stamps acknowledged_at and acknowledged_by on key inside tx.
func AcknowledgeAlertEventTx(ctx context.Context, tx pgx.Tx, key string, actorID any) (AlertEventRow, error) {
	var row AlertEventRow
	err := tx.QueryRow(ctx, `
update platform.ops_alert_events
   set acknowledged_at = now(), acknowledged_by = $2
 where key = $1
returning key, last_fired_at, last_message, fire_count, updated_at, acknowledged_at, acknowledged_by::text`,
		key, actorID).Scan(&row.Key, &row.LastFiredAt, &row.LastMessage, &row.FireCount, &row.UpdatedAt,
		&row.AcknowledgedAt, &row.AcknowledgedBy)
	return row, err
}

// HasTriageTable reports whether platform.client_error_triage exists.
func HasTriageTable(ctx context.Context, q AdminQueryer) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select to_regclass('platform.client_error_triage') is not null`).Scan(&ok)
	return ok, err
}

// GetTriage returns the triage row for fingerprint. found=false when absent.
func GetTriage(ctx context.Context, q AdminQueryer, fingerprint string) (TriageRow, bool, error) {
	row := TriageRow{Fingerprint: fingerprint, Status: "open"}
	err := q.QueryRow(ctx, `
select status, note, updated_by::text, updated_at
from platform.client_error_triage where fingerprint = $1`, fingerprint).
		Scan(&row.Status, &row.Note, &row.UpdatedBy, &row.UpdatedAt)
	if database.IsNoRows(err) {
		return TriageRow{Fingerprint: fingerprint, Status: "open"}, false, nil
	}
	if err != nil {
		return TriageRow{}, false, err
	}
	return row, true, nil
}

// ListTriageByFingerprints returns fingerprint -> TriageRow for the requested fingerprints.
func ListTriageByFingerprints(ctx context.Context, q AdminQueryer, fingerprints []string) (map[string]TriageRow, error) {
	out := make(map[string]TriageRow, len(fingerprints))
	if len(fingerprints) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select fingerprint, status, note, updated_by::text, updated_at
from platform.client_error_triage
where fingerprint = any($1::text[])`, fingerprints)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var row TriageRow
		if err := rows.Scan(&row.Fingerprint, &row.Status, &row.Note, &row.UpdatedBy, &row.UpdatedAt); err != nil {
			return nil, err
		}
		out[row.Fingerprint] = row
	}
	return out, rows.Err()
}

// LockTriageForUpdate locks the existing triage row inside tx. found=false when absent.
func LockTriageForUpdate(ctx context.Context, tx pgx.Tx, fingerprint string) (TriageRow, bool, error) {
	row := TriageRow{Fingerprint: fingerprint, Status: "open"}
	err := tx.QueryRow(ctx, `
select status, note, updated_by::text, updated_at
from platform.client_error_triage where fingerprint = $1 for update`, fingerprint).
		Scan(&row.Status, &row.Note, &row.UpdatedBy, &row.UpdatedAt)
	if database.IsNoRows(err) {
		return TriageRow{Fingerprint: fingerprint, Status: "open"}, false, nil
	}
	if err != nil {
		return TriageRow{}, false, err
	}
	return row, true, nil
}

// UpsertTriageTx inserts or updates the triage row for fingerprint inside tx.
func UpsertTriageTx(ctx context.Context, tx pgx.Tx, fingerprint, status, note string, actorID any) (TriageRow, error) {
	row := TriageRow{Fingerprint: fingerprint}
	err := tx.QueryRow(ctx, `
insert into platform.client_error_triage (fingerprint, status, note, updated_by, updated_at)
values ($1, $2, $3, $4, now())
on conflict (fingerprint) do update
  set status = excluded.status, note = excluded.note,
      updated_by = excluded.updated_by, updated_at = now()
returning status, note, updated_by::text, updated_at`,
		fingerprint, status, note, actorID).
		Scan(&row.Status, &row.Note, &row.UpdatedBy, &row.UpdatedAt)
	return row, err
}
