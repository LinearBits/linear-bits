package feedback

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) registerAdminRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	admin.HandleFunc("GET /api/admin/feedback", h.handleAdminList)
	admin.HandleFunc("GET /api/admin/feedback/stats", h.handleAdminStats)
	// Registered before the {id} pattern for readability only: ServeMux scores
	// a literal segment above a wildcard regardless of registration order.
	admin.HandleFunc("GET /api/admin/feedback/assignees", h.handleAdminAssignees)
	admin.HandleFunc("GET /api/admin/feedback/{id}", h.handleAdminGet)
	admin.HandleFunc("PATCH /api/admin/feedback/{id}", h.handleAdminPatch)
	admin.HandleFunc("DELETE /api/admin/feedback/{id}", h.handleAdminDelete)
}

// adminProfile gates the triage surface. Feedback carries reporter contact
// details, so it follows the same admin-or-support boundary as user records.
// It admits anyone who can see the inbox, which for a granted admin is the
// `view` level; the actions that change a ticket or write to its reporter go
// through triageProfile.
func (h *Handler) adminProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	if !p.CanManageFeedback() {
		httputil.WriteErr(w, http.StatusForbidden, "admin required")
		return nil, false
	}
	return p, true
}

// canTriage is the write half of the feedback gate: `manage` on the module,
// the level the access grid describes as "Triage, respond to, and delete
// feedback". `view` is "Read submitted feedback", so a read-only grantee can
// open the inbox but not change a ticket or email a reporter. Legacy support
// holds both levels and keeps working the inbox.
func canTriage(p *identitykit.Profile) bool { return p.CanManageModule(identitykit.ModuleFeedback) }

// triageProfile gates the actions that change a ticket or write to its
// reporter: the PATCH, the operator reply (which emails them) and the capture
// form's triage fields.
func (h *Handler) triageProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.adminProfile(w, r)
	if !ok {
		return nil, false
	}
	if !canTriage(p) {
		httputil.WriteErr(w, http.StatusForbidden, "feedback manage access required")
		return nil, false
	}
	return p, true
}

// decodeLimitedJSON reads a bounded request body. Reply endpoints are
// authenticated but still capped, so a signed-in client cannot stream an
// unbounded body at them.
func decodeLimitedJSON(r *http.Request, dst any) error {
	if r.Body == nil {
		return nil
	}
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<17))
	if err := dec.Decode(dst); err != nil && !errors.Is(err, io.EOF) {
		return err
	}
	return nil
}

// parsePagination mirrors the admin console's _start/_end convention.
func parsePagination(r *http.Request) (start, end int) {
	return httputil.ParseStartEnd(r, 50, 200)
}

// boolFilterValue reads a tri-state query flag: "" for no filter, "true" or
// "false" for the two halves. Anything else degrades to no filter, matching
// filterValue's rule that a malformed narrowing must not empty the page.
func boolFilterValue(r *http.Request, key string) string {
	switch strings.ToLower(strings.TrimSpace(r.URL.Query().Get(key))) {
	case "true", "1", "yes":
		return "true"
	case "false", "0", "no":
		return "false"
	default:
		return ""
	}
}

// filterValue accepts a query value only when it is in the allowed set, so an
// unknown filter degrades to "no filter" rather than an empty result page.
func filterValue(r *http.Request, key string, allowed []string) string {
	v := strings.ToLower(strings.TrimSpace(r.URL.Query().Get(key)))
	if v == "" || !oneOf(v, allowed) {
		return ""
	}
	return v
}

// auditRecorder is the optional audit seam. *Repository implements it; a Store
// double that does not simply records nothing, which is exactly the best-effort
// contract an audit write is held to.
type auditRecorder interface {
	RecordAdminAudit(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, action, recordID, summary string)
}

type destructiveAuditStore interface {
	DeleteWithAdminAudit(context.Context, string, *identitykit.Profile, audit.RequestMeta) (bool, error)
}

type updateAuditStore interface {
	UpdateWithAdminAudit(context.Context, string, Patch, *identitykit.Profile, audit.RequestMeta) (*Item, error)
}

func (h *Handler) recordAudit(actor *identitykit.Profile, r *http.Request, action, recordID, summary string) {
	rec, ok := h.repo.(auditRecorder)
	if !ok {
		return
	}
	rec.RecordAdminAudit(r.Context(), actor, audit.RequestMetaFromRequest(r), action, recordID, summary)
}

// assigneeFilterValue reads ?assignee=. "me" is the caller's own id, so the
// console's "Assigned to me" view never has to know the id it signed in with.
func assigneeFilterValue(r *http.Request, actor *identitykit.Profile) string {
	v := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("assignee")))
	if v == "me" {
		return actor.ID
	}
	return clip(v, 64)
}

func (h *Handler) handleAdminList(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	start, end := parsePagination(r)
	filter := listFilterFromRequest(r, actor)
	filter.Offset, filter.Limit = start, end-start
	items, total, err := h.repo.List(r.Context(), filter)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "list failed")
		return
	}
	w.Header().Set("X-Total-Count", strconv.Itoa(total))
	httputil.WriteJSON(w, http.StatusOK, feedbackListResponse{Rows: items, Total: total})
}

func (h *Handler) handleAdminStats(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	stats, err := h.repo.Stats(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "stats failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, stats)
}

// handleAdminAssignees serves the operator roster the triage panel's assignee
// picker is built from. Readable by any feedback operator — it names the people
// who can already see every report in the inbox, which is not a disclosure to
// anyone standing inside it.
func (h *Handler) handleAdminAssignees(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	store, ok := h.repo.(assigneeStore)
	if !ok {
		httputil.WriteJSON(w, http.StatusOK, feedbackAssigneesResponse{Rows: []Assignee{}})
		return
	}
	rows, err := store.Assignees(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "roster failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, feedbackAssigneesResponse{Rows: rows})
}

func (h *Handler) handleAdminGet(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	item, err := h.repo.Get(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if item == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	withThread := h.attachReplies(r.Context(), []Item{*item}, false)
	httputil.WriteJSON(w, http.StatusOK, withThread[0])
}

func (h *Handler) handleAdminPatch(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.triageProfile(w, r)
	if !ok {
		return
	}
	var patch Patch
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&patch); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if msg := h.validatePatch(r.Context(), &patch); msg != "" {
		httputil.WriteErr(w, http.StatusBadRequest, msg)
		return
	}

	var item *Item
	var err error
	_, audited := h.repo.(updateAuditStore)
	if store, ok := h.repo.(updateAuditStore); ok {
		item, err = store.UpdateWithAdminAudit(r.Context(), r.PathValue("id"), patch, actor, audit.RequestMetaFromRequest(r))
	} else {
		item, err = h.repo.Update(r.Context(), r.PathValue("id"), patch, actor.ID)
	}
	if errors.Is(err, errFeedbackStale) {
		httputil.WriteErr(w, http.StatusConflict, "this report changed since you opened it; reload and try again")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if item == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	// Closing a ticket is the one patch that ends the reporter's thread, so it
	// is the one that earns an audit row. Recorded after the write commits and
	// before the response, and never able to fail it.
	if !audited && patch.Status != nil && closedStatuses[*patch.Status] {
		h.recordAudit(actor, r, "update", item.ID,
			"Closed feedback "+item.Reference+" as "+*patch.Status)
	}
	if notifyOnPatch(patch, *item) {
		h.notifyStatusInBackground(r.Context(), *item)
	}
	httputil.WriteJSON(w, http.StatusOK, item)
}

// notifyOnPatch: a status mail is for a transition. Re-saving a resolved
// ticket (say, to edit its resolution) must not mail the reporter again.
func notifyOnPatch(patch Patch, item Item) bool {
	return patch.NotifyReporter && patch.Status != nil && item.PreviousStatus != item.Status
}

// validatePatch normalises a triage patch in place and returns a 400 message,
// or "" when the patch is valid. Shared by the single and bulk PATCH paths.
func (h *Handler) validatePatch(ctx context.Context, patch *Patch) string {
	if patch.Status != nil {
		v := strings.ToLower(strings.TrimSpace(*patch.Status))
		if !oneOf(v, statuses) {
			return "status must be one of " + strings.Join(statuses, ", ")
		}
		// A duplicate needs its parent, which only merge records.
		if v == "duplicate" {
			return "use merge to mark a report as a duplicate"
		}
		patch.Status = &v
	}
	if patch.Priority != nil {
		v := strings.ToLower(strings.TrimSpace(*patch.Priority))
		if !oneOf(v, priorities) {
			return "priority must be one of " + strings.Join(priorities, ", ")
		}
		patch.Priority = &v
	}
	if patch.Kind != nil {
		v := strings.ToLower(strings.TrimSpace(*patch.Kind))
		if !oneOf(v, kinds) {
			return "kind must be one of " + strings.Join(kinds, ", ")
		}
		patch.Kind = &v
	}
	if patch.Severity != nil {
		v := strings.ToLower(strings.TrimSpace(*patch.Severity))
		if !oneOf(v, severities) {
			return "severity must be low, medium, high, critical, or empty"
		}
		patch.Severity = &v
	}

	if patch.AssigneeID != nil {
		v := strings.TrimSpace(*patch.AssigneeID)
		if v != "" {
			assignable, err := h.isAssignableOperator(ctx, v)
			if err != nil {
				slog.WarnContext(ctx, "feedback: operator roster unavailable", "error", err)
				return "the operator list could not be loaded, so the assignee was not checked; try again"
			}
			if !assignable {
				return "assignee must be a feedback operator"
			}
		}
		patch.AssigneeID = &v
	}
	if patch.Tags != nil {
		tags := normalizeTags(*patch.Tags)
		patch.Tags = &tags
	}
	return ""

}

// listFilterFromRequest reads the inbox filter matrix off the query string.
// The list, the export and the bulk path all filter identically.
func listFilterFromRequest(r *http.Request, actor *identitykit.Profile) ListFilter {
	q := r.URL.Query()
	f := ListFilter{
		Status:     filterValue(r, "status", statuses),
		Kind:       filterValue(r, "kind", kinds),
		App:        filterValue(r, "app", apps),
		Priority:   filterValue(r, "priority", priorities),
		Search:     clip(q.Get("q"), 120),
		Unresolved: q.Get("unresolved") == "true",
		Closed:     q.Get("closed") == "true",
		Awaiting:   q.Get("awaiting") == "true",
		Overdue:    q.Get("overdue") == "true",
		Sort:       strings.TrimSpace(q.Get("sort")),
		Internal:   boolFilterValue(r, "internal"),
		Assignee:   assigneeFilterValue(r, actor),
	}
	if tags := normalizeTags([]string{q.Get("tag")}); len(tags) == 1 {
		f.Tag = tags[0]
	}
	// target=problem:two-sum; the id may itself contain colons.
	if typ, id, _ := strings.Cut(q.Get("target"), ":"); targetTypePattern.MatchString(typ) {
		f.TargetType = typ
		f.TargetID = clip(strings.TrimSpace(id), maxTargetIDLen)
	}
	// since/until are calendar days in the operator's zone (tz, an IANA
	// name); without one they are UTC days, as before.
	loc := time.UTC
	if tz := strings.TrimSpace(q.Get("tz")); tz != "" && len(tz) <= 64 {
		if l, err := time.LoadLocation(tz); err == nil {
			loc = l
		}
	}
	if t, err := time.ParseInLocation("2006-01-02", q.Get("since"), loc); err == nil {
		f.Since = &t
	}
	if t, err := time.ParseInLocation("2006-01-02", q.Get("until"), loc); err == nil {
		end := t.AddDate(0, 0, 1)
		f.Until = &end
	}
	return f
}

// isAssignableOperator keeps assignment to the roster the picker offers: an
// arbitrary profile id would otherwise 500 on a malformed uuid, or hand the
// ticket to someone who cannot open the inbox.
func (h *Handler) isAssignableOperator(ctx context.Context, id string) (bool, error) {
	if _, err := database.ParseUUID(id); err != nil {
		return false, nil //nolint:nilerr // a malformed id is simply not an operator
	}
	store, ok := h.repo.(assigneeStore)
	if !ok {
		return true, nil
	}
	rows, err := store.Assignees(ctx)
	if err != nil {
		return false, err
	}
	for _, row := range rows {
		if strings.EqualFold(row.ID, id) {
			return true, nil
		}
	}
	return false, nil
}

func (h *Handler) handleAdminDelete(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	// Deletion destroys the reporter's record outright (spam / erasure requests).
	// Owners and admins with the feedback manage grant may do it; support may not.
	if !actor.CanDeleteFeedback() {
		httputil.WriteErr(w, http.StatusForbidden, "feedback delete access required")
		return
	}
	id := r.PathValue("id")
	if store, ok := h.repo.(destructiveAuditStore); ok {
		deleted, err := store.DeleteWithAdminAudit(r.Context(), id, actor, audit.RequestMetaFromRequest(r))
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
			return
		}
		if !deleted {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	// Read the row first purely so the audit summary can name it: after a hard
	// delete the reference and subject are gone, and a bare uuid is not a trace.
	// Its error is deliberately ignored — this lookup must not block a delete.
	doomed, _ := h.repo.Get(r.Context(), id)

	deleted, err := h.repo.Delete(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	summary := "Deleted feedback " + id
	if doomed != nil {
		summary = clip("Deleted feedback "+doomed.Reference+" ("+doomed.Subject+")", 200)
	}
	h.recordAudit(actor, r, "delete", id, summary)
	w.WriteHeader(http.StatusNoContent)
}
