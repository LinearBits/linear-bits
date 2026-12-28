package admin

// Crash-group triage: the write side of the client-error inbox. A fingerprint
// is open until an operator marks it resolved (fixed) or muted (known noise);
// both leave the default list and stay reachable through ?status=. The state
// lives in client_error_triage (migration 308), one row per fingerprint, so a
// database without that table still lists every group as open.

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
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
	ctx := r.Context()
	hasTriage, err := opsalert.HasTriageTable(ctx, h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "triage lookup failed")
		return
	}
	if !hasTriage {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "client error triage needs migration 308")
		return
	}
	actorID, err := database.ParseUUID(actor.ID)
	if err != nil {
		httputil.WriteErr(w, http.StatusForbidden, "actor profile id invalid")
		return
	}
	after, err := h.upsertClientErrorTriage(ctx, actor, r, fingerprint, in, actorID)
	if errors.Is(err, errTriageCrashGroupNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		var stepErr *triageStepError
		if errors.As(err, &stepErr) {
			if strings.HasPrefix(stepErr.msg, "audit write failed") {
				httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg, "fingerprint", fingerprint)
				return
			}
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "triage update failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, clientErrorTriageResponse{Triage: after})
}
