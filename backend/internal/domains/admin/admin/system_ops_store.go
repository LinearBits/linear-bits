package admin

import (
	"context"
	"sort"

	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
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

type systemMailStepError struct {
	msg string
	err error
}

func (e *systemMailStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *systemMailStepError) Unwrap() error { return e.err }

func (h *Handler) querySystemMail(
	ctx context.Context,
	status, kind, search string,
	start, end int,
) ([]systemMailRow, int, error) {
	like := ""
	if search != "" {
		like = likeContains(search)
	}
	rows, total, isCount, err := notificationemail.ListOutbox(ctx, h.db.Pool(), status, kind, like, start, end-start)
	if err != nil {
		if isCount {
			return nil, 0, &systemMailStepError{msg: "mail count failed", err: err}
		}
		return nil, 0, &systemMailStepError{msg: "mail list failed", err: err}
	}
	out := make([]systemMailRow, len(rows))
	for i, r := range rows {
		sf := r.ScheduledFor
		out[i] = systemMailRow{
			ID: r.ID, Event: r.Event, Workspace: r.Workspace, Cadence: r.Cadence,
			To: r.To, Subject: clipSystemText(r.Subject, systemSubjectRunes),
			Status: r.Status, Attempts: r.Attempts, LastError: clipSystemText(r.LastError, systemErrorRunes),
			CreatedAt: r.CreatedAt, ScheduledFor: &sf, NextAttemptAt: r.NextAttemptAt,
			DeliveredAt: r.DeliveredAt, DeadLetteredAt: r.DeadLetteredAt, SuppressedAt: r.SuppressedAt,
		}
	}
	return out, total, nil
}

// systemMailSummary is the 7-day picture across the three mail ledgers.
func (h *Handler) systemMailSummary(ctx context.Context, hasOutbox bool) (map[string]any, error) {
	statuses := map[string]int64{}
	kinds := []string{}
	if hasOutbox {
		var err error
		statuses, kinds, err = notificationemail.OutboxSummary7d(ctx, h.db.Pool())
		if err != nil {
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
