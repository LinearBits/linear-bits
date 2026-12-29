package feedback

import (
	"context"
	"encoding/csv"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// Triage workflow (migration 302).
//
//	GET    /api/admin/feedback/tags                   tag vocabulary with open counts
//	GET    /api/admin/feedback/export.csv             the filtered inbox as CSV
//	POST   /api/admin/feedback/bulk                   one patch across many reports
//	POST   /api/admin/feedback/{id}/merge             close as a duplicate of another
//	GET    /api/admin/feedback/{id}/duplicates        reports merged into this one
//	GET    /api/admin/feedback/{id}/activity          the ticket's history
//	GET    /api/admin/feedback/saved-replies          canned answers
//	POST   /api/admin/feedback/saved-replies          create one
//	PATCH  /api/admin/feedback/saved-replies/{id}     edit one
//	DELETE /api/admin/feedback/saved-replies/{id}     delete one
//	POST   /api/admin/feedback/saved-replies/{id}/use count a use
//	POST   /api/feedback/{id}/rating                  the reporter rates a closed ticket
//
// Every store method behind these is optional (workflowStore): a handler-test
// double that does not implement it answers 501 instead of failing to compile.

type workflowStore interface {
	TagCounts(ctx context.Context, limit int) ([]TagCount, error)
	Export(ctx context.Context, filter ListFilter) ([]Item, error)
	Duplicates(ctx context.Context, parentID string) ([]Item, error)
	Merge(ctx context.Context, childID, into string, actor *identitykit.Profile, meta audit.RequestMeta) (*Item, error)
	Rate(ctx context.Context, id, profileID string, score int, comment string) (*Item, error)
	Activity(ctx context.Context, item Item) ([]Activity, error)
	SavedReplies(ctx context.Context) ([]SavedReply, error)
	SaveReply(ctx context.Context, id, title, body, actorID string) (*SavedReply, error)
	DeleteSavedReply(ctx context.Context, id string) (bool, error)
	MarkSavedReplyUsed(ctx context.Context, id string) error
}

// StatusMail tells a reporter their ticket moved.
type StatusMail struct {
	Reference  string
	Subject    string
	Status     string
	Resolution string
	ThreadURL  string
}

// StatusMailer is the optional half of the reply mailer that sends status
// updates. Checked by type assertion so existing ReplyMailer doubles compile.
type StatusMailer interface {
	SendFeedbackStatus(ctx context.Context, to string, msg StatusMail) error
}

// notifiableStatuses are the moves a reporter hears about. "triaged" is our
// bookkeeping, not news.
var notifiableStatuses = map[string]bool{
	"planned": true, "in_progress": true, "resolved": true, "declined": true, "duplicate": true,
}

const maxBulkIDs = 100

func (h *Handler) registerWorkflowRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	admin.HandleFunc("GET /api/admin/feedback/tags", h.handleAdminTags)
	admin.HandleFunc("GET /api/admin/feedback/export.csv", h.handleAdminExport)
	admin.HandleFunc("POST /api/admin/feedback/bulk", h.handleAdminBulk)
	admin.HandleFunc("POST /api/admin/feedback/{id}/merge", h.handleAdminMerge)
	admin.HandleFunc("GET /api/admin/feedback/{id}/duplicates", h.handleAdminDuplicates)
	admin.HandleFunc("GET /api/admin/feedback/{id}/activity", h.handleAdminActivity)
	admin.HandleFunc("GET /api/admin/feedback/saved-replies", h.handleSavedRepliesList)
	admin.HandleFunc("POST /api/admin/feedback/saved-replies", h.handleSavedReplySave)
	admin.HandleFunc("PATCH /api/admin/feedback/saved-replies/{id}", h.handleSavedReplySave)
	admin.HandleFunc("DELETE /api/admin/feedback/saved-replies/{id}", h.handleSavedReplyDelete)
	admin.HandleFunc("POST /api/admin/feedback/saved-replies/{id}/use", h.handleSavedReplyUse)
	httproute.With(mux, httproute.Access(httproute.User)).HandleFunc("POST /api/feedback/{id}/rating", h.handleReporterRating)
}

func (h *Handler) workflow(w http.ResponseWriter) (workflowStore, bool) {
	s, ok := h.repo.(workflowStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "feedback workflow unavailable")
		return nil, false
	}
	return s, true
}

func (h *Handler) handleAdminTags(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	rows, err := store.TagCounts(r.Context(), 200)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "tags failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, feedbackTagCountsResponse{Rows: rows})
}

// exportColumns is the CSV header. Operator fields are included: the export is
// an operator tool behind the same gate as the inbox. Client IP and user agent
// are left out — nobody needs them in a spreadsheet that gets emailed around.
var exportColumns = []string{
	"reference", "created_at", "status", "priority", "kind", "severity", "app",
	"subject", "message", "reporter_email", "contact_email", "plan", "target_type",
	"target_id", "target_label", "tags", "assignee_id", "replies", "duplicate_of",
	"csat", "csat_comment", "resolution", "resolved_at", "path", "internal",
}

func (h *Handler) handleAdminExport(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	filter := listFilterFromRequest(r, actor)
	items, err := store.Export(r.Context(), filter)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "export failed")
		return
	}
	h.recordAudit(actor, r, "export", "", "Exported "+strconv.Itoa(len(items))+" feedback rows")

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition",
		`attachment; filename="feedback-`+time.Now().UTC().Format("2006-01-02")+`.csv"`)
	w.Header().Set("Cache-Control", "no-store")
	cw := csv.NewWriter(w)
	_ = cw.Write(exportColumns)
	for _, it := range items {
		_ = cw.Write(exportRow(it))
	}
	cw.Flush()
	if err := cw.Error(); err != nil {
		slog.WarnContext(r.Context(), "feedback: csv export write failed", "error", err)
	}
}

func exportRow(it Item) []string {
	resolved := ""
	if it.ResolvedAt != nil {
		resolved = it.ResolvedAt.UTC().Format(time.RFC3339)
	}
	assignee := ""
	if it.AssigneeID != nil {
		assignee = *it.AssigneeID
	}
	csat := ""
	if it.CSAT != nil {
		csat = strconv.Itoa(*it.CSAT)
	}
	return csvSafe([]string{
		it.Reference, it.CreatedAt.UTC().Format(time.RFC3339), it.Status, it.Priority, it.Kind,
		it.Severity, it.App, it.Subject, it.Message, it.ProfileEmail, it.ContactEmail,
		it.ReporterPlan, it.TargetType, it.TargetID, it.TargetLabel, strings.Join(it.Tags, " "),
		assignee, strconv.Itoa(it.ReplyCount), it.DuplicateOfReference, csat, it.CSATComment,
		it.Resolution, resolved, it.Path, strconv.FormatBool(it.IsInternal),
	})
}

// csvSafe neutralises spreadsheet formula injection. Every text cell here is
// reporter-controlled, and a message that starts with "=" would otherwise run
// as a formula on the operator's machine the moment the file is opened.
func csvSafe(cells []string) []string {
	for i, c := range cells {
		if c != "" && strings.ContainsRune("=+-@\t\r", rune(c[0])) {
			cells[i] = "'" + c
		}
	}
	return cells
}

type bulkInput struct {
	IDs   []string `json:"ids"`
	Patch Patch    `json:"patch"`
}

// BulkResult reports a bulk patch row by row, so one stale id does not hide
// the ninety-nine that were updated.
type BulkResult struct {
	Updated []Item   `json:"updated"`
	Missing []string `json:"missing"`
	Failed  []string `json:"failed"`
}

func (h *Handler) handleAdminBulk(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.triageProfile(w, r)
	if !ok {
		return
	}
	var in bulkInput
	if err := decodeLimitedJSON(r, &in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	ids := dedupeIDs(in.IDs)
	if len(ids) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "ids required")
		return
	}
	if len(ids) > maxBulkIDs {
		httputil.WriteErr(w, http.StatusBadRequest, "at most "+strconv.Itoa(maxBulkIDs)+" reports per bulk update")
		return
	}
	patch := in.Patch
	// One revision token cannot describe many rows.
	patch.ExpectedUpdatedAt = nil
	if msg := h.validatePatch(r.Context(), &patch); msg != "" {
		httputil.WriteErr(w, http.StatusBadRequest, msg)
		return
	}
	audited, hasAudit := h.repo.(updateAuditStore)
	var reqMeta audit.RequestMeta
	if hasAudit {
		reqMeta = audit.RequestMetaFromRequest(r)
	}
	out := BulkResult{Updated: []Item{}, Missing: []string{}, Failed: []string{}}
	var notify []Item
	for _, id := range ids {
		var (
			item *Item
			err  error
		)
		if hasAudit {
			item, err = audited.UpdateWithAdminAudit(r.Context(), id, patch, actor, reqMeta)
		} else {
			item, err = h.repo.Update(r.Context(), id, patch, actor.ID)
		}
		switch {
		case err != nil:
			slog.WarnContext(r.Context(), "feedback: bulk update failed", "id", id, "error", err)
			out.Failed = append(out.Failed, id)
		case item == nil:
			out.Missing = append(out.Missing, id)
		default:
			out.Updated = append(out.Updated, *item)
			if notifyOnPatch(patch, *item) {
				notify = append(notify, *item)
			}
		}
	}
	h.notifyStatusInBackground(r.Context(), notify...)
	httputil.WriteJSON(w, http.StatusOK, out)
}

func dedupeIDs(in []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, id := range in {
		id = strings.ToLower(strings.TrimSpace(id))
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out
}

func (h *Handler) handleAdminMerge(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.triageProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	var in struct {
		Into           string `json:"into"`
		NotifyReporter bool   `json:"notifyReporter"`
	}
	if err := decodeLimitedJSON(r, &in); err != nil || strings.TrimSpace(in.Into) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "into (a report id or reference) is required")
		return
	}
	item, err := store.Merge(r.Context(), r.PathValue("id"), clip(in.Into, 64), actor, audit.RequestMetaFromRequest(r))
	if errors.Is(err, errMergeTarget) {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "merge failed")
		return
	}
	if item == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if in.NotifyReporter {
		h.notifyStatusInBackground(r.Context(), *item)
	}
	httputil.WriteJSON(w, http.StatusOK, item)
}

func (h *Handler) handleAdminDuplicates(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	rows, err := store.Duplicates(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, feedbackRowsResponse{Rows: rows})
}

func (h *Handler) handleAdminActivity(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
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
	rows, err := store.Activity(r.Context(), withThread[0])
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "activity failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, feedbackActivityResponse{Rows: rows})
}

func (h *Handler) handleSavedRepliesList(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	rows, err := store.SavedReplies(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, feedbackSavedRepliesResponse{Rows: rows})
}

const (
	maxSavedReplyTitle = 80
	maxSavedReplyBody  = 4000
)

func (h *Handler) handleSavedReplySave(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.triageProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	var in struct {
		Title string `json:"title"`
		Body  string `json:"body"`
	}
	if err := decodeLimitedJSON(r, &in); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "this saved reply is too long; shorten it")
		return
	}
	title := singleLine(stripControl(strings.TrimSpace(in.Title)))
	body := strings.TrimSpace(stripControl(in.Body))
	if title == "" || body == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "title and body are required")
		return
	}
	if utf8.RuneCountInString(title) > maxSavedReplyTitle || utf8.RuneCountInString(body) > maxSavedReplyBody {
		httputil.WriteErr(w, http.StatusBadRequest, "title is limited to 80 characters and body to 4000")
		return
	}
	saved, err := store.SaveReply(r.Context(), r.PathValue("id"), title, body, actor.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if saved == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	status, action, summary := http.StatusOK, "update", "Updated a saved feedback reply"
	if r.Method == http.MethodPost {
		status, action, summary = http.StatusCreated, "create", "Created a saved feedback reply"
	}
	h.recordAudit(actor, r, action, saved.ID, summary)
	httputil.WriteJSON(w, status, saved)
}

func (h *Handler) handleSavedReplyDelete(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.triageProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	deleted, err := store.DeleteSavedReply(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.recordAudit(actor, r, "delete", r.PathValue("id"), "Deleted a saved feedback reply")
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleSavedReplyUse(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.triageProfile(w, r); !ok {
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	if err := store.MarkSavedReplyUsed(r.Context(), r.PathValue("id")); err != nil {
		slog.WarnContext(r.Context(), "feedback: saved reply use count failed", "error", err)
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleReporterRating(w http.ResponseWriter, r *http.Request) {
	p := h.reporter(r)
	if p == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	store, ok := h.workflow(w)
	if !ok {
		return
	}
	var in struct {
		Score   int    `json:"score"`
		Comment string `json:"comment"`
	}
	if err := decodeLimitedJSON(r, &in); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid json", "this comment is too long to send; shorten it")
		return
	}
	if in.Score < 1 || in.Score > 5 {
		httputil.WriteErr(w, http.StatusBadRequest, "score must be between 1 and 5")
		return
	}
	comment := stripControl(clip(strings.TrimSpace(in.Comment), maxCSATComment))
	item, err := store.Rate(r.Context(), r.PathValue("id"), p.ID, in.Score, comment)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "rating failed")
		return
	}
	if item == nil {
		// Not theirs, not closed, or not there: one answer for all three.
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	withThread := h.attachReplies(r.Context(), []Item{*item}, true)
	httputil.WriteJSON(w, http.StatusOK, withThread[0].publicView())
}

// notifyStatusInBackground emails each item's reporter — and, when a parent
// closes, everyone whose report was merged into it — that the ticket moved. A
// bulk update hands every row over at once and they go out one after another
// on one goroutine: a goroutine per row sent a 100-row resolve to the provider
// all at once and tripped its rate limit.
func (h *Handler) notifyStatusInBackground(ctx context.Context, items ...Item) {
	mailer, ok := h.replyMail.(StatusMailer)
	if !ok || h.replyMail == nil || !h.replyMail.Available() {
		return
	}
	pending := make([]Item, 0, len(items))
	for _, item := range items {
		if !notifiableStatuses[item.Status] {
			continue
		}
		// An internal task's filer is staff, but customer reports merged into
		// it still hear when it closes; sendStatusMail skips the task itself.
		if item.IsInternal && !closesDuplicates(item) {
			continue
		}
		pending = append(pending, item)
	}
	if len(pending) == 0 {
		return
	}
	if h.notifySlots != nil {
		select {
		case h.notifySlots <- struct{}{}:
		default:
			slog.WarnContext(ctx, "feedback: notification queue saturated, skipping status mail batch", "count", len(pending))
			return
		}
	}
	ctx = context.WithoutCancel(ctx)
	safe.GoWG(ctx, &h.notifications, "feedback.status_mail", func(ctx context.Context) {
		if h.notifySlots != nil {
			defer func() { <-h.notifySlots }()
		}
		for _, item := range pending {
			h.sendStatusMail(ctx, mailer, item)
		}
	})
}

// closesDuplicates reports a parent whose closing also answers the reports
// merged into it.
func closesDuplicates(item Item) bool {
	return closedStatuses[item.Status] && item.Status != "duplicate" && item.DuplicateCount > 0
}

func (h *Handler) sendStatusMail(ctx context.Context, mailer StatusMailer, item Item) {
	defer func() {
		if rec := recover(); rec != nil {
			slog.ErrorContext(ctx, "feedback: status notify panic", "error", rec, "reference", item.Reference)
		}
	}()
	recipients := []Item{item}
	if closesDuplicates(item) {
		if store, ok := h.repo.(workflowStore); ok {
			lookupCtx, cancel := context.WithTimeout(ctx, notifyTimeout)
			dups, err := store.Duplicates(lookupCtx, item.ID)
			cancel()
			if err != nil {
				slog.WarnContext(ctx, "feedback: load duplicates for status mail", "reference", item.Reference, "error", err)
			}
			recipients = append(recipients, dups...)
		}
	}
	sent := map[string]bool{}
	for _, it := range recipients {
		// Internal (staff-filed) duplicates never get reporter mail, the
		// same rule the parent itself is held to above.
		if it.IsInternal {
			continue
		}
		to := replyRecipient(it)
		if to == "" || sent[strings.ToLower(to)] {
			continue
		}
		sent[strings.ToLower(to)] = true
		// Each send gets its own budget: one shared deadline across a popular
		// bug's duplicates timed out the tail of the list.
		sendCtx, cancel := context.WithTimeout(ctx, notifyTimeout)
		err := mailer.SendFeedbackStatus(sendCtx, to, StatusMail{
			Reference:  it.Reference,
			Subject:    it.Subject,
			Status:     item.Status,
			Resolution: firstNonEmptyString(item.Resolution, it.Resolution),
			ThreadURL:  h.threadURL(),
		})
		cancel()
		if err != nil {
			slog.WarnContext(ctx, "feedback: status mail failed", "reference", it.Reference, "error", err)
		}
	}
}
