package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errInterviewSessionNotFound = errors.New("interview session not found")
	errInterviewNotesConflict   = errors.New("the notes changed since you opened this session; reload before saving")
)

type interviewOpsStepError struct {
	msg string
	err error
}

func (e *interviewOpsStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *interviewOpsStepError) Unwrap() error { return e.err }

func (h *Handler) applyInterviewSessionPatch(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	def resourceDef,
	id string,
	patch interviewSessionPatch,
) (json.RawMessage, bool, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, &interviewOpsStepError{msg: "update failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	priorStatus, priorNotes, found, err := h.h1.Interviews.LockSessionForUpdate(ctx, tx, id)
	if err != nil {
		return nil, false, &interviewOpsStepError{msg: "query failed", err: err}
	}
	if !found {
		return nil, false, errInterviewSessionNotFound
	}
	if patch.ExpectedNotes != nil && *patch.ExpectedNotes != priorNotes {
		return nil, false, errInterviewNotesConflict
	}
	reopening := patch.Status != nil && *patch.Status == "active" && priorStatus == "ended"
	if reopening {
		if patch.reopenToken, err = database.NewSessionToken(); err != nil {
			return nil, false, &interviewOpsStepError{msg: "update failed", err: err}
		}
	}
	args := []any{}
	sets, changed := patch.sets(&args)

	before, err := getOneRawWith(ctx, tx, def, id)
	if err != nil {
		return nil, false, &interviewOpsStepError{msg: "query failed", err: err}
	}
	updated, err := h.h1.Interviews.UpdateSessionTx(ctx, tx, id, sets, args)
	if err != nil {
		return nil, false, &interviewOpsStepError{msg: "update failed", err: err}
	}
	if !updated {
		return nil, false, errInterviewSessionNotFound
	}
	if reopening {
		if err := h.h1.Interviews.ResetGuestAdmissionsTx(ctx, tx, id); err != nil {
			return nil, false, &interviewOpsStepError{msg: "update failed", err: err}
		}
	}
	after, err := getOneRawWith(ctx, tx, def, id)
	if err != nil {
		return nil, false, &interviewOpsStepError{msg: "query failed", err: err}
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditUpdate, Resource: def.Name, RecordID: id,
		Summary: "Interview ops changed " + strings.Join(changed, ", ") + " on session " + id,
		Before:  before, After: after,
	}); err != nil {
		return nil, false, &interviewOpsStepError{msg: "audit failed", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, &interviewOpsStepError{msg: "update failed", err: err}
	}
	return after, reopening, nil
}
