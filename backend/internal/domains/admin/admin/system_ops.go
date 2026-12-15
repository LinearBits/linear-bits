package admin

import (
	"context"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// The System module's read surface: outbound mail, webhook receipts, the state
// background workers leave behind, operator alerts and AI spend. Every one of
// these tables was written by the platform and read by nothing an operator
// could open, so "did the digest go out?" and "why did that Stripe event fail?"
// were psql questions.
//
// Owner-only and read-only. No route returns a body, a payload, a lease or
// claim token, a dedupe key or an unsubscribe URL: rows carry identifiers,
// state, timestamps and a clipped error, which is what diagnosing needs.

const (
	systemErrorRunes   = 300
	systemSubjectRunes = 200
	systemMessageRunes = 500
	systemAISpendMax   = 90
	systemAISpendRows  = 2000
)

func (h *Handler) registerSystemOpsRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/system/mail", h.handleSystemMail)
	mux.HandleFunc("GET /api/admin/system/webhooks", h.handleSystemWebhooks)
	mux.HandleFunc("POST /api/admin/system/webhooks/{id}/dismiss", h.handleDismissSystemWebhook)
	mux.HandleFunc("GET /api/admin/system/jobs", h.handleSystemJobs)
	mux.HandleFunc("GET /api/admin/system/alerts", h.handleSystemAlerts)
	mux.HandleFunc("POST /api/admin/system/alerts/{key}/acknowledge", h.handleAcknowledgeSystemAlert)
	mux.HandleFunc("GET /api/admin/system/ai-spend", h.handleSystemAISpend)
}

// systemReady is the shared gate: platform owner, then a database.
func (h *Handler) systemReady(w http.ResponseWriter, r *http.Request) bool {
	if _, ok := h.ownerProfile(w, r); !ok {
		return false
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return false
	}
	return true
}

// clipSystemText bounds free text from a provider (errors, alert messages) to
// n characters so one stack trace cannot balloon a page.
func clipSystemText(s string, n int) string {
	s = strings.TrimSpace(strings.ToValidUTF8(s, ""))
	if n <= 0 {
		return ""
	}
	if len([]rune(s)) <= n {
		return s
	}
	return string([]rune(s)[:n-1]) + "…"
}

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

func writeSystemUnavailable(w http.ResponseWriter, extra map[string]any) {
	out := map[string]any{"rows": []any{}, "total": 0, "available": false}
	for k, v := range extra {
		out[k] = v
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

// ---- mail ------------------------------------------------------------------

var systemMailStatuses = map[string]bool{
	"pending": true, "retrying": true, "sent": true, "failed": true, "suppressed": true,
}

// parseSystemMailStatus accepts the derived delivery states the outbox rows
// can be in; an empty value means every state.
func parseSystemMailStatus(raw string) (string, bool) {
	s := strings.ToLower(strings.TrimSpace(raw))
	if s == "" {
		return "", true
	}
	return s, systemMailStatuses[s]
}

// systemMailStatusSQL derives one state from the outbox's mutually exclusive
// terminal timestamps (the table's delivery_state check guarantees at most one).
const systemMailStatusSQL = `case
  when delivered_at is not null then 'sent'
  when dead_lettered_at is not null then 'failed'
  when suppressed_at is not null then 'suppressed'
  when attempts > 0 then 'retrying'
  else 'pending' end`

type systemMailRow struct {
	ID             int64      `json:"id"`
	Event          string     `json:"event"`
	Workspace      string     `json:"workspace"`
	Cadence        string     `json:"cadence"`
	To             string     `json:"to"`
	Subject        string     `json:"subject"`
	Status         string     `json:"status"`
	Attempts       int        `json:"attempts"`
	LastError      string     `json:"last_error"`
	CreatedAt      time.Time  `json:"created_at"`
	ScheduledFor   *time.Time `json:"scheduled_for"`
	NextAttemptAt  *time.Time `json:"next_attempt_at"`
	DeliveredAt    *time.Time `json:"delivered_at"`
	DeadLetteredAt *time.Time `json:"dead_lettered_at"`
	SuppressedAt   *time.Time `json:"suppressed_at"`
}

type systemDayCount struct {
	Day   string `json:"day"`
	Count int64  `json:"count"`
}

func (h *Handler) handleSystemMail(w http.ResponseWriter, r *http.Request) {
	if !h.systemReady(w, r) {
		return
	}
	ctx := r.Context()
	q := r.URL.Query()
	status, ok := parseSystemMailStatus(q.Get("status"))
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid status")
		return
	}
	kind := strings.TrimSpace(q.Get("kind"))
	search := strings.TrimSpace(q.Get("q"))
	start, end := parsePagination(r)

	table, err := h.firstExistingTable(ctx, "kernel.notification_email_outbox")
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "mail lookup failed")
		return
	}
	summary, err := h.systemMailSummary(ctx, table)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "mail summary failed")
		return
	}
	if table == "" {
		writeSystemUnavailable(w, map[string]any{"summary": summary})
		return
	}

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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "mail count failed")
		return
	}
	listSQL := fmt.Sprintf(base, `id, event, workspace, cadence, to_address, subject, status, attempts,
  last_error, created_at, scheduled_for, next_attempt_at, delivered_at, dead_lettered_at, suppressed_at`) +
		// id is an identity assigned at insert, so it orders like created_at and
		// lets an unfiltered page walk the primary key instead of sorting the table.
		" order by id desc limit " + add(end-start) + " offset " + add(start)
	rows, err := h.db.Pool().Query(ctx, listSQL, args...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "mail list failed")
		return
	}
	defer rows.Close()
	out := []systemMailRow{}
	for rows.Next() {
		var row systemMailRow
		if err := rows.Scan(&row.ID, &row.Event, &row.Workspace, &row.Cadence, &row.To, &row.Subject,
			&row.Status, &row.Attempts, &row.LastError, &row.CreatedAt, &row.ScheduledFor,
			&row.NextAttemptAt, &row.DeliveredAt, &row.DeadLetteredAt, &row.SuppressedAt); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "mail list failed")
			return
		}
		row.Subject = clipSystemText(row.Subject, systemSubjectRunes)
		row.LastError = clipSystemText(row.LastError, systemErrorRunes)
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "mail list failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"rows": out, "total": total, "available": true, "summary": summary,
	})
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
