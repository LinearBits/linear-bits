package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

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

func (h *Handler) webhookDismissColumnsExist(ctx context.Context) (bool, error) {
	return h.h1.Billing.StripeWebhookDismissColumnsExist(ctx)
}

func (h *Handler) querySystemStripeWebhooks(
	ctx context.Context,
	hasDismiss bool,
	status, search string,
	start, end int,
) ([]systemWebhookRow, int, map[string]int64, error) {
	like := ""
	if search != "" {
		like = likeContains(search)
	}
	rows, total, summary, err := h.h1.Billing.ListStripeWebhookEvents(ctx, hasDismiss, status, like, start, end-start)
	if err != nil {
		return nil, 0, nil, &systemWebhookStepError{msg: "webhook list failed", err: err}
	}
	idSet := map[string]struct{}{}
	for _, r := range rows {
		if r.DismissedBy != nil && *r.DismissedBy != "" {
			idSet[*r.DismissedBy] = struct{}{}
		}
	}
	var profiles map[string]H1ProfileSummary
	if len(idSet) > 0 {
		ids := make([]string, 0, len(idSet))
		for id := range idSet {
			ids = append(ids, id)
		}
		profiles, err = h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), ids)
		if err != nil {
			return nil, 0, nil, &systemWebhookStepError{msg: "webhook list failed", err: err}
		}
	}
	out := make([]systemWebhookRow, len(rows))
	for i, r := range rows {
		dismissedBy := r.DismissedBy
		if dismissedBy != nil && *dismissedBy != "" {
			if s, ok := profiles[*dismissedBy]; ok {
				label := s.ID
				if strings.TrimSpace(s.Email) != "" {
					label = s.Email
				}
				dismissedBy = &label
			}
		}
		out[i] = systemWebhookRow{
			Provider: "stripe", EventID: r.EventID, EventType: r.EventType,
			Status: r.Status, Error: clipSystemText(r.Error, systemErrorRunes),
			ProcessedAt: r.ProcessedAt, DismissedAt: r.DismissedAt, DismissedBy: dismissedBy,
		}
	}
	return out, total, summary, nil
}

func (h *Handler) querySystemWebhooks(
	ctx context.Context,
	provider, table, statusExpr, errorExpr, dismissExpr, status, search string,
	start, end int,
) ([]systemWebhookRow, int, map[string]int64, error) {
	// Used only for non-stripe providers (e.g. Jobs webhook receipts).
	where := []string{"true"}
	args := []any{}
	add := func(v any) string {
		args = append(args, v)
		return "$" + itoa(len(args))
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
	if err := h.db.Pool().QueryRow(ctx, "select count(*) from ("+strings.Replace(base, "%s", "1", 1)+") sub", args...).Scan(&total); err != nil {
		return nil, 0, nil, &systemWebhookStepError{msg: "webhook count failed", err: err}
	}
	listSQL := strings.Replace(base, "%s", "event_id, event_type, status, error, processed_at, dismissed_at, dismissed_by", 1) +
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
	return out, total, summary, srows.Err()
}

func itoa(v int) string {
	const digits = "0123456789"
	if v == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	for v > 0 {
		i--
		buf[i] = digits[v%10]
		v /= 10
	}
	return string(buf[i:])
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

	status, processedAt, dismissedAt, found, err := h.h1.Billing.LockStripeWebhookForUpdate(ctx, tx, eventID)
	if err != nil {
		return systemWebhookRow{}, &systemWebhookStepError{msg: "webhook dismiss failed", err: err}
	}
	if !found {
		return systemWebhookRow{}, errSystemWebhookNotFound
	}
	if !webhookDismissable(status, processedAt, time.Now()) {
		return systemWebhookRow{}, errSystemWebhookNotDismissed
	}
	u, err := h.h1.Billing.DismissStripeWebhookTx(ctx, tx, eventID, actorID)
	if err != nil {
		return systemWebhookRow{}, &systemWebhookStepError{msg: "webhook dismiss failed", err: err}
	}
	dismissedBy := u.DismissedBy
	if dismissedBy != nil && *dismissedBy != "" {
		if summaries, sErr := h.h1.Profiles.ProfileSummariesByIDs(ctx, tx, []string{*dismissedBy}); sErr == nil {
			if s, ok := summaries[*dismissedBy]; ok {
				label := s.ID
				if strings.TrimSpace(s.Email) != "" {
					label = s.Email
				}
				dismissedBy = &label
			}
		}
	}
	row := systemWebhookRow{
		Provider: "stripe", EventID: u.EventID, EventType: u.EventType,
		Status: u.Status, Error: clipSystemText(u.Error, systemErrorRunes),
		ProcessedAt: u.ProcessedAt, DismissedAt: u.DismissedAt, DismissedBy: dismissedBy,
	}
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
