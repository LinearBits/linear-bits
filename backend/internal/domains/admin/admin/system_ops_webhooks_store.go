package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errSystemWebhookNotFound     = errors.New("webhook event not found")
	errSystemWebhookNotDismissed = errors.New("only a failed webhook event, or one stuck processing past its claim lease, can be dismissed")
)

type systemWebhookStepError struct {
	msg string
	err error
}

func (e *systemWebhookStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *systemWebhookStepError) Unwrap() error { return e.err }

// webhookDismissColumnsExist reports whether migration 347 has added the
// dismissal columns, so the list keeps working one release behind.
func (h *Handler) webhookDismissColumnsExist(ctx context.Context) (bool, error) {
	var ok bool
	err := h.db.Pool().QueryRow(ctx, `select exists (
  select 1 from information_schema.columns
  where table_schema = 'billing' and table_name = 'stripe_webhook_events' and column_name = 'dismissed_at')`).Scan(&ok)
	return ok, err
}

func (h *Handler) querySystemWebhooks(
	ctx context.Context,
	provider, table, statusExpr, errorExpr, dismissExpr, status, search string,
	start, end int,
) ([]systemWebhookRow, int, map[string]int64, error) {
	where := []string{"true"}
	args := []any{}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if status != "" {
		where = append(where, "status = "+add(status))
	}
	if search != "" {
		p := add(likeContains(search))
		where = append(where, "(event_id ilike "+p+` escape '\'`+" or event_type ilike "+p+` escape '\'`+")")
	}
	base := `with e as (select event_id, event_type, ` + statusExpr + ` as status, ` + errorExpr + ` as error,
  processed_at, ` + dismissExpr + ` from ` + table + ` w)
select %s from e where ` + strings.Join(where, " and ")

	var total int
	if err := h.db.Pool().QueryRow(ctx, fmt.Sprintf(base, "count(*)"), args...).Scan(&total); err != nil {
		return nil, 0, nil, &systemWebhookStepError{msg: "webhook count failed", err: err}
	}
	listSQL := fmt.Sprintf(base, "event_id, event_type, status, error, processed_at, dismissed_at, dismissed_by") +
		" order by processed_at desc nulls last, event_id desc limit " + add(end-start) + " offset " + add(start)
	rows, err := h.db.Pool().Query(ctx, listSQL, args...)
	if err != nil {
		return nil, 0, nil, &systemWebhookStepError{msg: "webhook list failed", err: err}
	}
	defer rows.Close()
	out := []systemWebhookRow{}
	for rows.Next() {
		row := systemWebhookRow{Provider: provider}
		if err := rows.Scan(&row.EventID, &row.EventType, &row.Status, &row.Error, &row.ProcessedAt,
			&row.DismissedAt, &row.DismissedBy); err != nil {
			return nil, 0, nil, &systemWebhookStepError{msg: "webhook list failed", err: err}
		}
		row.Error = clipSystemText(row.Error, systemErrorRunes)
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, nil, &systemWebhookStepError{msg: "webhook list failed", err: err}
	}
	rows.Close()

	summary := map[string]int64{}
	srows, err := h.db.Pool().Query(ctx, `select `+statusExpr+`, count(*) from `+table+`
  where processed_at >= now() - interval '7 days' group by 1`)
	if err != nil {
		return nil, 0, nil, &systemWebhookStepError{msg: "webhook summary failed", err: err}
	}
	defer srows.Close()
	for srows.Next() {
		var s string
		var n int64
		if err := srows.Scan(&s, &n); err != nil {
			return nil, 0, nil, &systemWebhookStepError{msg: "webhook summary failed", err: err}
		}
		summary[s] = n
	}
	if err := srows.Err(); err != nil {
		return nil, 0, nil, &systemWebhookStepError{msg: "webhook summary failed", err: err}
	}
	return out, total, summary, nil
}

func (h *Handler) dismissSystemWebhook(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	eventID string,
	actorID any,
) (systemWebhookRow, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return systemWebhookRow{}, &systemWebhookStepError{msg: "webhook dismiss failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var status string
	var processedAt, dismissedAt *time.Time
	err = tx.QueryRow(ctx, `
select coalesce(status, 'processed'), processed_at, dismissed_at
  from billing.stripe_webhook_events where event_id = $1 for update`, eventID).Scan(&status, &processedAt, &dismissedAt)
	if database.IsNoRows(err) {
		return systemWebhookRow{}, errSystemWebhookNotFound
	}
	if err != nil {
		return systemWebhookRow{}, &systemWebhookStepError{msg: "webhook dismiss failed", err: err}
	}
	if !webhookDismissable(status, processedAt, time.Now()) {
		return systemWebhookRow{}, errSystemWebhookNotDismissed
	}
	row := systemWebhookRow{Provider: "stripe"}
	if err := tx.QueryRow(ctx, `
update billing.stripe_webhook_events w
   set dismissed_at = coalesce(w.dismissed_at, now()),
       dismissed_by = case when w.dismissed_at is null then $2 else w.dismissed_by end
 where w.event_id = $1
returning w.event_id, w.event_type, coalesce(w.status, 'processed'), coalesce(w.error, ''), w.processed_at,
  w.dismissed_at, (select coalesce(nullif(p.email, ''), p.id::text) from public.profiles p where p.id = w.dismissed_by)`,
		eventID, actorID).Scan(&row.EventID, &row.EventType, &row.Status, &row.Error, &row.ProcessedAt,
		&row.DismissedAt, &row.DismissedBy); err != nil {
		return systemWebhookRow{}, &systemWebhookStepError{msg: "webhook dismiss failed", err: err}
	}
	row.Error = clipSystemText(row.Error, systemErrorRunes)
	if dismissedAt == nil {
		afterJSON, _ := json.Marshal(map[string]any{"dismissedAt": row.DismissedAt, "status": row.Status})
		if err := insertAudit(ctx, tx, actor, r, auditEntry{
			Action: auditUpdate, Resource: "stripe_webhook_events", RecordID: eventID,
			Summary: "Dismissed " + status + " Stripe webhook " + eventID, After: afterJSON,
		}); err != nil {
			return systemWebhookRow{}, &systemWebhookStepError{msg: "audit write failed; the webhook was not dismissed", err: err}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return systemWebhookRow{}, &systemWebhookStepError{msg: "webhook dismiss failed", err: err}
	}
	return row, nil
}
