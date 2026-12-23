package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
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
	hasTable, err := opsalert.HasTriageTable(ctx, h.db.Pool())
	if err != nil || !hasTable {
		return out, err
	}
	row, found, err := opsalert.GetTriage(ctx, h.db.Pool(), fingerprint)
	if err != nil || !found {
		return openTriage(fingerprint), err
	}
	return clientErrorTriageRow{
		Fingerprint: row.Fingerprint, Status: row.Status, Note: row.Note,
		UpdatedBy: row.UpdatedBy, UpdatedAt: row.UpdatedAt,
	}, nil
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

	reported, err := h.h1.ClientErrors.HasReportByFingerprint(ctx, tx, fingerprint)
	if err != nil {
		return clientErrorTriageRow{}, &triageStepError{msg: "triage lookup failed", err: err}
	}
	if !reported {
		return clientErrorTriageRow{}, errTriageCrashGroupNotFound
	}
	beforeRow, _, err := opsalert.LockTriageForUpdate(ctx, tx, fingerprint)
	if err != nil {
		return clientErrorTriageRow{}, &triageStepError{msg: "triage lookup failed", err: err}
	}
	afterRow, err := opsalert.UpsertTriageTx(ctx, tx, fingerprint, in.Status, in.Note, actorID)
	if err != nil {
		return clientErrorTriageRow{}, &triageStepError{msg: "triage update failed", err: err}
	}
	after := clientErrorTriageRow{
		Fingerprint: afterRow.Fingerprint, Status: afterRow.Status, Note: afterRow.Note,
		UpdatedBy: afterRow.UpdatedBy, UpdatedAt: afterRow.UpdatedAt,
	}
	beforeJSON, _ := json.Marshal(map[string]any{"status": beforeRow.Status, "note": beforeRow.Note})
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
