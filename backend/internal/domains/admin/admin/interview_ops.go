package admin

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// Interview Ops writes its session edits here instead of through the generic
// resource PATCH. That route is the Database module's: reaching it means holding
// raw-row write on every table, which is far more than "may end a session or
// file a review" and left an operator granted only Interview Ops unable to do
// either. This route accepts exactly the five fields the workbench edits.

// HandlerOption configures optional constructor dependencies on an admin Handler.
type HandlerOption func(*Handler)

func applyHandlerOptions(h *Handler, opts []HandlerOption) {
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
}

// WithLimitsReader shares the replica's cached runtimeconfig reader so saves
// through site_config invalidate domain limit checks immediately.
func WithLimitsReader(r *runtimeconfig.Reader) HandlerOption {
	return func(h *Handler) {
		if r != nil {
			h.limitsReader = r
		}
	}
}

// WithInterviewRevoker notifies the live collaboration relay/hub after admin session changes.
func WithInterviewRevoker(fn func(ctx context.Context, sessionID, roomCode string, ejectGuests bool)) HandlerOption {
	return func(h *Handler) {
		if fn != nil {
			h.interviewRevoker = fn
		}
	}
}

// Mirrors maxInterviewNotes in internal/interview, the product's own cap.
const maxInterviewOpsNotes = 100_000

func (h *Handler) registerInterviewOpsRoutes(mux httproute.Router) {
	mux.HandleFunc("PATCH /api/admin/interview/sessions/{id}", h.handleInterviewSessionPatch)
}

func permInterviewRead(p *identitykit.Profile) bool {
	return p.CanManageInterviewOps() || p.CanBrowseDatabase()
}

func permInterviewWrite(p *identitykit.Profile) bool {
	return p.CanManageModule(identitykit.ModuleInterview)
}

type interviewSessionPatch struct {
	Notes            *string `json:"notes"`
	Recommendation   *string `json:"recommendation"`
	GuestLinkEnabled *bool   `json:"guest_link_enabled"`
	CanvasLocked     *bool   `json:"canvas_locked"`
	Status           *string `json:"status"`
	// ExpectedNotes is the notes text the editor started from. The interviewer
	// writes notes in the live session too, so a notes edit made against an
	// older text is refused instead of overwriting theirs.
	ExpectedNotes *string `json:"expected_notes"`

	// reopenToken is the fresh invite minted when this patch reopens an ended
	// session; never decoded from the body.
	reopenToken string
}

// parseInterviewSessionPatch decodes and validates the body. Unknown keys are
// refused rather than ignored: silently dropping "title" would report a save
// that changed nothing, and accepting it would make this a second generic PATCH.
func parseInterviewSessionPatch(def resourceDef, raw []byte) (interviewSessionPatch, error) {
	var patch interviewSessionPatch
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&patch); err != nil {
		var typeErr *json.UnmarshalTypeError
		if errors.As(err, &typeErr) {
			return patch, fmt.Errorf("%s has the wrong type", typeErr.Field)
		}
		if !strings.Contains(err.Error(), "unknown field") {
			return patch, errors.New("invalid json")
		}
		return patch, errors.New("only notes, recommendation, guest_link_enabled, canvas_locked and status can be changed here")
	}
	if patch.Notes == nil && patch.Recommendation == nil && patch.GuestLinkEnabled == nil &&
		patch.CanvasLocked == nil && patch.Status == nil {
		return patch, errors.New("no fields to update")
	}
	if patch.Notes != nil && len(*patch.Notes) > maxInterviewOpsNotes {
		return patch, fmt.Errorf("notes must be at most %d bytes", maxInterviewOpsNotes)
	}
	if patch.ExpectedNotes != nil && patch.Notes == nil {
		return patch, errors.New("expected_notes goes with a notes edit")
	}
	// The registry's enums are the single vocabulary for these columns (see
	// TestInterviewRecommendationEnum), so this route cannot drift from the
	// explorer's view of the same row.
	for name, value := range map[string]*string{
		"recommendation": patch.Recommendation, "status": patch.Status,
	} {
		if value == nil {
			continue
		}
		field, ok := def.field(name)
		if !ok {
			return patch, fmt.Errorf("%s is not editable", name)
		}
		encoded, _ := json.Marshal(*value)
		if err := validateEnum(field, encoded); err != nil {
			return patch, err
		}
	}
	return patch, nil
}

// sets renders the SET list. ended_at follows status exactly as the product's
// own End/Reopen queries stamp it; coalesce keeps the original end time when an
// already-ended session is ended again.
func (p interviewSessionPatch) sets(args *[]any) ([]string, []string) {
	sets, changed := []string{}, []string{}
	add := func(col string, value any) {
		*args = append(*args, value)
		sets = append(sets, fmt.Sprintf("%s = $%d", quoteIdent(col), len(*args)))
		changed = append(changed, col)
	}
	if p.Notes != nil {
		add("notes", strings.ReplaceAll(*p.Notes, "\x00", ""))
	}
	if p.Recommendation != nil {
		add("recommendation", *p.Recommendation)
	}
	if p.GuestLinkEnabled != nil {
		add("guest_link_enabled", *p.GuestLinkEnabled)
	}
	if p.CanvasLocked != nil {
		add("canvas_locked", *p.CanvasLocked)
	}
	if p.Status != nil {
		add("status", *p.Status)
		if *p.Status == "ended" {
			sets = append(sets, "ended_at = coalesce(ended_at, now())")
		} else {
			sets = append(sets, "ended_at = null")
		}
	}
	// Reopening mints a fresh invite, as ReopenInterviewSession does: the old
	// link must not walk back into the live board.
	if p.reopenToken != "" {
		add("guest_token", p.reopenToken)
	}
	sets = append(sets, "updated_at = now()")
	sort.Strings(changed)
	return sets, changed
}

func (h *Handler) handleInterviewSessionPatch(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, permInterviewWrite)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid session id")
		return
	}
	def := adminResourceByName["interview_sessions"]
	// Notes are the only large field; the cap leaves room for them JSON-escaped.
	var raw json.RawMessage
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4*maxInterviewOpsNotes)).Decode(&raw); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	patch, err := parseInterviewSessionPatch(def, raw)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}

	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck

	// Locked so the reopen decision below and the update see the same row.
	var priorStatus, priorNotes string
	err = tx.QueryRow(r.Context(),
		`select status, coalesce(notes, '') from public.interview_sessions where id = $1::uuid for update`, id,
	).Scan(&priorStatus, &priorNotes)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if patch.ExpectedNotes != nil && *patch.ExpectedNotes != priorNotes {
		httputil.WriteErr(w, http.StatusConflict, "the notes changed since you opened this session; reload before saving")
		return
	}
	reopening := patch.Status != nil && *patch.Status == "active" && priorStatus == "ended"
	if reopening {
		if patch.reopenToken, err = database.NewSessionToken(); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
			return
		}
	}
	args := []any{}
	sets, changed := patch.sets(&args)
	args = append(args, id)
	q := fmt.Sprintf("update %s set %s where id = $%d::uuid",
		def.Table, strings.Join(sets, ", "), len(args))

	before, err := getOneRawWith(r.Context(), tx, def, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	tag, err := tx.Exec(r.Context(), q, args...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	if tag.RowsAffected() == 0 {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	// Admission lives on the participant row, so approved guests from the
	// ended run go back to the waiting room too (ResetInterviewGuestAdmissions).
	if reopening {
		if _, err := tx.Exec(r.Context(), `
update public.interview_participants
set admission_status = 'pending', last_seen_at = now()
where session_id = $1::uuid and role <> 'host' and admission_status = 'approved'`, id); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
			return
		}
	}
	after, err := getOneRawWith(r.Context(), tx, def, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: auditUpdate, Resource: def.Name, RecordID: id,
		Summary: "Interview ops changed " + strings.Join(changed, ", ") + " on session " + id,
		Before:  before, After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	ending := patch.Status != nil && *patch.Status == "ended"
	linkDisabled := patch.GuestLinkEnabled != nil && !*patch.GuestLinkEnabled
	if h.interviewRevoker != nil && (ending || linkDisabled || reopening || patch.CanvasLocked != nil) {
		var row struct {
			RoomCode string `json:"room_code"`
		}
		_ = json.Unmarshal(after, &row)
		ejectGuests := ending || linkDisabled || reopening
		sessionID, roomCode := id, row.RoomCode
		safe.GoFunc("admin.interview_revoke", func() {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			h.interviewRevoker(ctx, sessionID, roomCode, ejectGuests)
		})
	}
	httputil.WriteJSON(w, http.StatusOK, after)
}
