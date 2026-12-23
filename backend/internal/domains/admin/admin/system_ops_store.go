package admin

import (
	"context"
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// firstExistingTable returns the first of a fixed list of qualified table names
// that exists, or "" when none does. The candidates are compile-time constants,
// never request input, which is what makes interpolating the result safe.
func (h *Handler) firstExistingTable(ctx context.Context, candidates ...string) (string, error) {
	if len(candidates) == 0 {
		return "", nil
	}
	if len(candidates) == 1 {
		var ok bool
		if err := h.db.Pool().QueryRow(ctx, `select to_regclass($1) is not null`, candidates[0]).Scan(&ok); err != nil {
			return "", err
		}
		if ok {
			return candidates[0], nil
		}
		return "", nil
	}
	var found string
	if err := h.db.Pool().QueryRow(ctx, `
select coalesce((
  select c.candidate
  from unnest($1::text[]) with ordinality as c(candidate, ord)
  where to_regclass(c.candidate) is not null
  order by c.ord
  limit 1
), '')`, candidates).Scan(&found); err != nil {
		return "", err
	}
	return found, nil
}

// systemMailStatusSQL derives one state from the outbox's mutually exclusive
// terminal timestamps (the table's delivery_state check guarantees at most one).
const systemMailStatusSQL = `case
  when delivered_at is not null then 'sent'
  when dead_lettered_at is not null then 'failed'
  when suppressed_at is not null then 'suppressed'
  when attempts > 0 then 'retrying'
  else 'pending' end`

type systemMailStepError struct {
	msg string
	err error
}

func (e *systemMailStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *systemMailStepError) Unwrap() error { return e.err }

func (h *Handler) querySystemMail(
	ctx context.Context,
	table, status, kind, search string,
	start, end int,
) ([]systemMailRow, int, error) {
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
	if search != "" {
		p := add(likeContains(search))
		where = append(where, "(to_address ilike "+p+" or subject ilike "+p+" or event ilike "+p+")")
	}
	base := `with o as (select id, event, workspace, cadence, to_address, subject, attempts, last_error,
  created_at, scheduled_for, next_attempt_at, delivered_at, dead_lettered_at, suppressed_at,
  ` + systemMailStatusSQL + ` as status from ` + table + `)
select %s from o where ` + strings.Join(where, " and ")

	var total int
	if err := h.db.Pool().QueryRow(ctx, fmt.Sprintf(base, "count(*)"), args...).Scan(&total); err != nil {
		return nil, 0, &systemMailStepError{msg: "mail count failed", err: err}
	}
	listSQL := fmt.Sprintf(base, `id, event, workspace, cadence, to_address, subject, status, attempts,
  last_error, created_at, scheduled_for, next_attempt_at, delivered_at, dead_lettered_at, suppressed_at`) +
		// id is an identity assigned at insert, so it orders like created_at and
		// lets an unfiltered page walk the primary key instead of sorting the table.
		" order by id desc limit " + add(end-start) + " offset " + add(start)
	rows, err := h.db.Pool().Query(ctx, listSQL, args...)
	if err != nil {
		return nil, 0, &systemMailStepError{msg: "mail list failed", err: err}
	}
	defer rows.Close()
	out := []systemMailRow{}
	for rows.Next() {
		var row systemMailRow
		if err := rows.Scan(&row.ID, &row.Event, &row.Workspace, &row.Cadence, &row.To, &row.Subject,
			&row.Status, &row.Attempts, &row.LastError, &row.CreatedAt, &row.ScheduledFor,
			&row.NextAttemptAt, &row.DeliveredAt, &row.DeadLetteredAt, &row.SuppressedAt); err != nil {
			return nil, 0, &systemMailStepError{msg: "mail list failed", err: err}
		}
		row.Subject = clipSystemText(row.Subject, systemSubjectRunes)
		row.LastError = clipSystemText(row.LastError, systemErrorRunes)
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, &systemMailStepError{msg: "mail list failed", err: err}
	}
	return out, total, nil
}

// systemMailSummary is the 7-day picture across the three mail ledgers: outbox
// states, sends per UTC day (every provider send, not just the outbox) and the
// lifecycle latches by kind; the kind filter lists events queued in the last
// 30 days. Each block is empty when its table is absent.
func (h *Handler) systemMailSummary(ctx context.Context, outbox string) (map[string]any, error) {
	statuses := map[string]int64{}
	kinds := []string{}
	if outbox != "" {
		rows, err := h.db.Pool().Query(ctx, `select `+systemMailStatusSQL+` as status, count(*)
  from `+outbox+` where created_at >= now() - interval '7 days' group by 1`)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var s string
			var n int64
			if err := rows.Scan(&s, &n); err != nil {
				rows.Close()
				return nil, err
			}
			statuses[s] = n
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return nil, err
		}
		krows, err := h.db.Pool().Query(ctx, `select event from `+outbox+`
  where created_at >= now() - interval '30 days'
  group by event order by max(created_at) desc limit 50`)
		if err != nil {
			return nil, err
		}
		for krows.Next() {
			var k string
			if err := krows.Scan(&k); err != nil {
				krows.Close()
				return nil, err
			}
			kinds = append(kinds, k)
		}
		krows.Close()
		if err := krows.Err(); err != nil {
			return nil, err
		}
		sort.Strings(kinds)
	}

	sends := []systemDayCount{}
	sendsTable, err := h.firstExistingTable(ctx, "public.mail_send_days")
	if err != nil {
		return nil, err
	}
	if sendsTable != "" {
		rows, err := h.db.Pool().Query(ctx, `select to_char(day, 'YYYY-MM-DD'), count::bigint
  from public.mail_send_days where day >= (now() at time zone 'utc')::date - 6 order by day desc`)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var d systemDayCount
			if err := rows.Scan(&d.Day, &d.Count); err != nil {
				rows.Close()
				return nil, err
			}
			sends = append(sends, d)
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return nil, err
		}
	}

	lifecycle := map[string]int64{}
	lifeTable, err := h.firstExistingTable(ctx, "public.learning_lifecycle_mail")
	if err != nil {
		return nil, err
	}
	if lifeTable != "" {
		rows, err := h.db.Pool().Query(ctx, `select kind, count(*) from public.learning_lifecycle_mail
  where sent_at >= now() - interval '7 days' group by kind`)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var k string
			var n int64
			if err := rows.Scan(&k, &n); err != nil {
				rows.Close()
				return nil, err
			}
			lifecycle[k] = n
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return nil, err
		}
	}
	return map[string]any{
		"statuses":   statuses,
		"sendsByDay": sends,
		"lifecycle":  lifecycle,
		"kinds":      kinds,
	}, nil
}
