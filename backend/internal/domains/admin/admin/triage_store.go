package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var errTriageCrashGroupNotFound = errors.New("crash group not found")

type triageStepError struct {
	msg string
	err error
}

func (e *triageStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *triageStepError) Unwrap() error { return e.err }

// clientErrorTriage reads one fingerprint's triage row, answering the open
// default when the row or the whole table is absent.
func (h *Handler) clientErrorTriage(ctx context.Context, fingerprint string) (clientErrorTriageRow, error) {
	out := openTriage(fingerprint)
	table, err := h.firstExistingTable(ctx, "public.client_error_triage")
	if err != nil || table == "" {
		return out, err
	}
	err = h.db.Pool().QueryRow(ctx, `
select status, note, updated_by::text, updated_at
from public.client_error_triage where fingerprint = $1`, fingerprint).
		Scan(&out.Status, &out.Note, &out.UpdatedBy, &out.UpdatedAt)
	if database.IsNoRows(err) {
		return openTriage(fingerprint), nil
	}
	return out, err
}

func (h *Handler) upsertClientErrorTriage(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	fingerprint string,
	in clientErrorTriageInput,
	actorID any,
) (clientErrorTriageRow, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return clientErrorTriageRow{}, &triageStepError{msg: "triage update failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var reported bool
	if err := tx.QueryRow(ctx, `select exists(select 1 from public.client_error_reports where fingerprint = $1)`,
		fingerprint).Scan(&reported); err != nil {
		return clientErrorTriageRow{}, &triageStepError{msg: "triage lookup failed", err: err}
	}
	if !reported {
		return clientErrorTriageRow{}, errTriageCrashGroupNotFound
	}
	before := openTriage(fingerprint)
	err = tx.QueryRow(ctx, `
select status, note, updated_by::text, updated_at
from public.client_error_triage where fingerprint = $1 for update`, fingerprint).
		Scan(&before.Status, &before.Note, &before.UpdatedBy, &before.UpdatedAt)
	if err != nil && !database.IsNoRows(err) {
		return clientErrorTriageRow{}, &triageStepError{msg: "triage lookup failed", err: err}
	}
	after := clientErrorTriageRow{Fingerprint: fingerprint}
	if err := tx.QueryRow(ctx, `
insert into public.client_error_triage (fingerprint, status, note, updated_by, updated_at)
values ($1, $2, $3, $4, now())
on conflict (fingerprint) do update
  set status = excluded.status, note = excluded.note,
      updated_by = excluded.updated_by, updated_at = now()
returning status, note, updated_by::text, updated_at`,
		fingerprint, in.Status, in.Note, actorID).
		Scan(&after.Status, &after.Note, &after.UpdatedBy, &after.UpdatedAt); err != nil {
		return clientErrorTriageRow{}, &triageStepError{msg: "triage update failed", err: err}
	}
	beforeJSON, _ := json.Marshal(map[string]any{"status": before.Status, "note": before.Note})
	afterJSON, _ := json.Marshal(map[string]any{"status": after.Status, "note": after.Note})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditUpdate, Resource: "client_error_triage", RecordID: fingerprint,
		Summary: "Marked crash group " + fingerprint + " " + after.Status,
		Before:  beforeJSON, After: afterJSON,
	}); err != nil {
		return clientErrorTriageRow{}, &triageStepError{msg: "audit write failed; the crash group was not changed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return clientErrorTriageRow{}, &triageStepError{msg: "triage update failed", err: err}
	}
	return after, nil
}
