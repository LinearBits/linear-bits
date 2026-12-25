package notificationemail

import (
	"context"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"
)

// OutboxBacklog summarizes leased notification outbox queue health.
type OutboxBacklog struct {
	Available       bool
	Pending         int64
	Retrying        int64
	DeadLettered7d  int64
	Delivered24h    int64
	OldestPendingAt *time.Time
	LastError       string
}

// OutboxRow is one row from platform.notification_email_outbox.
type OutboxRow struct {
	ID             int64
	Event          string
	Workspace      string
	Cadence        string
	To             string
	Subject        string
	Status         string
	Attempts       int
	LastError      string
	CreatedAt      time.Time
	ScheduledFor   time.Time
	NextAttemptAt  *time.Time
	DeliveredAt    *time.Time
	DeadLetteredAt *time.Time
	SuppressedAt   *time.Time
}

const outboxStatusSQL = `case
  when delivered_at is not null then 'sent'
  when dead_lettered_at is not null then 'failed'
  when suppressed_at is not null then 'suppressed'
  when attempts > 0 then 'retrying'
  else 'pending' end`

// HasOutboxTable reports whether platform.notification_email_outbox exists.
func HasOutboxTable(ctx context.Context, db DBTX) (bool, error) {
	var ok bool
	err := db.QueryRow(ctx, `select to_regclass('platform.notification_email_outbox') is not null`).Scan(&ok)
	return ok, err
}

// QueryOutboxBacklog returns backlog counts and oldest pending row for the mail outbox.
func QueryOutboxBacklog(ctx context.Context, db DBTX) (OutboxBacklog, error) {
	out := OutboxBacklog{}
	ok, err := HasOutboxTable(ctx, db)
	if err != nil || !ok {
		return out, err
	}
	const open = "delivered_at is null and dead_lettered_at is null and suppressed_at is null"
	var lastError *string
	err = db.QueryRow(ctx, `select
  count(*) filter (where `+open+` and attempts = 0),
  count(*) filter (where `+open+` and attempts > 0),
  count(*) filter (where dead_lettered_at >= now() - interval '7 days'),
  count(*) filter (where delivered_at >= now() - interval '24 hours'),
  min(created_at) filter (where `+open+`),
  (select last_error from platform.notification_email_outbox where coalesce(last_error, '') <> '' order by updated_at desc limit 1)
  from platform.notification_email_outbox`).Scan(&out.Pending, &out.Retrying, &out.DeadLettered7d, &out.Delivered24h, &out.OldestPendingAt, &lastError)
	if err != nil {
		return out, err
	}
	out.Available = true
	if lastError != nil {
		out.LastError = *lastError
	}
	return out, nil
}

// ListOutbox queries platform.notification_email_outbox with optional filters.
func ListOutbox(ctx context.Context, db DBTX, status, kind, likePattern string, offset, limit int) ([]OutboxRow, int, bool, error) {
	where := []string{"true"}
	args := []any{}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if status != "" {
		where = append(where, "status = "+add(status))
	}
	if kind != "" {
		where = append(where, "event = "+add(kind))
	}
	if likePattern != "" {
		p := add(likePattern)
		where = append(where, "(to_address ilike "+p+" or subject ilike "+p+" or event ilike "+p+")")
	}
	base := `with o as (select id, event, workspace, cadence, to_address, subject, attempts, last_error,
  created_at, scheduled_for, next_attempt_at, delivered_at, dead_lettered_at, suppressed_at,
  ` + outboxStatusSQL + ` as status from platform.notification_email_outbox)
select %s from o where ` + strings.Join(where, " and ")

	var total int
	if err := db.QueryRow(ctx, fmt.Sprintf(base, "count(*)"), args...).Scan(&total); err != nil {
		return nil, 0, true, err
	}
	listSQL := fmt.Sprintf(base, `id, event, workspace, cadence, to_address, subject, status, attempts,
  last_error, created_at, scheduled_for, next_attempt_at, delivered_at, dead_lettered_at, suppressed_at`) +
		" order by id desc limit " + add(limit) + " offset " + add(offset)
	rows, err := db.Query(ctx, listSQL, args...)
	if err != nil {
		return nil, 0, false, err
	}
	defer rows.Close()
	out := []OutboxRow{}
	for rows.Next() {
		var row OutboxRow
		if err := rows.Scan(&row.ID, &row.Event, &row.Workspace, &row.Cadence, &row.To, &row.Subject,
			&row.Status, &row.Attempts, &row.LastError, &row.CreatedAt, &row.ScheduledFor,
			&row.NextAttemptAt, &row.DeliveredAt, &row.DeadLetteredAt, &row.SuppressedAt); err != nil {
			return nil, 0, false, err
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, false, err
	}
	return out, total, false, nil
}

// OutboxSummary7d returns 7-day status counts and 30-day distinct event kinds.
func OutboxSummary7d(ctx context.Context, db DBTX) (map[string]int64, []string, error) {
	statuses := map[string]int64{}
	kinds := []string{}
	rows, err := db.Query(ctx, `select `+outboxStatusSQL+` as status, count(*)
  from platform.notification_email_outbox where created_at >= now() - interval '7 days' group by 1`)
	if err != nil {
		return nil, nil, err
	}
	for rows.Next() {
		var s string
		var n int64
		if err := rows.Scan(&s, &n); err != nil {
			rows.Close()
			return nil, nil, err
		}
		statuses[s] = n
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	krows, err := db.Query(ctx, `select event from platform.notification_email_outbox
  where created_at >= now() - interval '30 days'
  group by event order by max(created_at) desc limit 50`)
	if err != nil {
		return nil, nil, err
	}
	for krows.Next() {
		var k string
		if err := krows.Scan(&k); err != nil {
			krows.Close()
			return nil, nil, err
		}
		kinds = append(kinds, k)
	}
	krows.Close()
	if err := krows.Err(); err != nil {
		return nil, nil, err
	}
	sort.Strings(kinds)
	return statuses, kinds, nil
}
