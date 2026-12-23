package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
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

	// Locked so the reopen decision below and the update see the same row.
	var priorStatus, priorNotes string
	err = tx.QueryRow(ctx,
		`select status, coalesce(notes, '') from public.interview_sessions where id = $1::uuid for update`, id,
	).Scan(&priorStatus, &priorNotes)
	if database.IsNoRows(err) {
		return nil, false, errInterviewSessionNotFound
	}
	if err != nil {
		return nil, false, &interviewOpsStepError{msg: "query failed", err: err}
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
	args = append(args, id)
	q := fmt.Sprintf("update %s set %s where id = $%d::uuid",
		def.Table, strings.Join(sets, ", "), len(args))

	before, err := getOneRawWith(ctx, tx, def, id)
	if err != nil {
		return nil, false, &interviewOpsStepError{msg: "query failed", err: err}
	}
	tag, err := tx.Exec(ctx, q, args...)
	if err != nil {
		return nil, false, &interviewOpsStepError{msg: "update failed", err: err}
	}
	if tag.RowsAffected() == 0 {
		return nil, false, errInterviewSessionNotFound
	}
	// Admission lives on the participant row, so approved guests from the
	// ended run go back to the waiting room too (ResetInterviewGuestAdmissions).
	if reopening {
		if _, err := tx.Exec(ctx, `
update public.interview_participants
set admission_status = 'pending', last_seen_at = now()
where session_id = $1::uuid and role <> 'host' and admission_status = 'approved'`, id); err != nil {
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
