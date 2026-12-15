package admin

// Crash-group triage: the write side of the client-error inbox. A fingerprint
// is open until an operator marks it resolved (fixed) or muted (known noise);
// both leave the default list and stay reachable through ?status=. The state
// lives in client_error_triage (migration 308), one row per fingerprint, so a
// database without that table still lists every group as open.

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const clientErrorTriageNoteRunes = 500

type clientErrorTriageRow struct {
	Fingerprint string     `json:"fingerprint"`
	Status      string     `json:"status"`
	Note        string     `json:"note"`
	UpdatedBy   *string    `json:"updatedBy"`
	UpdatedAt   *time.Time `json:"updatedAt"`
}

// openTriage is the state of a fingerprint nobody has touched.
func openTriage(fingerprint string) clientErrorTriageRow {
	return clientErrorTriageRow{Fingerprint: fingerprint, Status: "open"}
}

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

type clientErrorTriageInput struct {
	Status string `json:"status"`
	Note   string `json:"note"`
}

// parseClientErrorTriageInput validates the body: status is one of the three
// states and the note is trimmed to at most clientErrorTriageNoteRunes.
func parseClientErrorTriageInput(raw json.RawMessage) (clientErrorTriageInput, error) {
	var in clientErrorTriageInput
	dec := json.NewDecoder(strings.NewReader(string(raw)))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil {
		return in, errInvalidTriage
	}
	in.Status = strings.ToLower(strings.TrimSpace(in.Status))
	if !clientErrorTriageStatuses[in.Status] {
		return in, errInvalidTriage
	}
	in.Note = strings.TrimSpace(strings.ToValidUTF8(in.Note, ""))
	if len([]rune(in.Note)) > clientErrorTriageNoteRunes {
		return in, errInvalidTriage
	}
	return in, nil
}

type triageError string

func (e triageError) Error() string { return string(e) }

const errInvalidTriage = triageError("status must be open, resolved, or muted and note at most 500 characters")

// handleTriageClientError upserts the fingerprint's triage row. Gated like the
// list it changes (Site Config manage), audited, and refused with 503 on a
// database that has not run migration 308. A fingerprint the beacon has never
// reported is a 404: triage state exists only for crash groups that exist.
// The current row is locked, the upsert and the audit row commit together, so
// an unwritable audit leaves the triage state untouched.
func (h *Handler) handleTriageClientError(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageSiteConfig)
	if !ok {
		return
	}
	fingerprint := strings.TrimSpace(r.PathValue("fingerprint"))
	if fingerprint == "" || len(fingerprint) > 64 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid fingerprint")
		return
	}
	var raw json.RawMessage
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&raw); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	in, err := parseClientErrorTriageInput(raw)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	table, err := h.firstExistingTable(ctx, "public.client_error_triage")
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "triage lookup failed")
		return
	}
	if table == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "client error triage needs migration 308")
		return
	}
	actorID, err := database.ParseUUID(actor.ID)
	if err != nil {
		httputil.WriteErr(w, http.StatusForbidden, "actor profile id invalid")
		return
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "triage update failed")
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var reported bool
	if err := tx.QueryRow(ctx, `select exists(select 1 from public.client_error_reports where fingerprint = $1)`,
		fingerprint).Scan(&reported); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "triage lookup failed")
		return
	}
	if !reported {
		httputil.WriteErr(w, http.StatusNotFound, "crash group not found")
		return
	}
	before := openTriage(fingerprint)
	err = tx.QueryRow(ctx, `
select status, note, updated_by::text, updated_at
from public.client_error_triage where fingerprint = $1 for update`, fingerprint).
		Scan(&before.Status, &before.Note, &before.UpdatedBy, &before.UpdatedAt)
	if err != nil && !database.IsNoRows(err) {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "triage lookup failed")
		return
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "triage update failed")
		return
	}
	beforeJSON, _ := json.Marshal(map[string]any{"status": before.Status, "note": before.Note})
	afterJSON, _ := json.Marshal(map[string]any{"status": after.Status, "note": after.Note})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditUpdate, Resource: "client_error_triage", RecordID: fingerprint,
		Summary: "Marked crash group " + fingerprint + " " + after.Status,
		Before:  beforeJSON, After: afterJSON,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError,
			"audit write failed; the crash group was not changed", "fingerprint", fingerprint)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "triage update failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"triage": after})
}
