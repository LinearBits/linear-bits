package feedback

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// Support conversations.
//
// Migration 103 built a very good suggestion box and stopped there. A reporter
// filed something, got a reference number, and then heard nothing — the only
// field that ever travelled back was `resolution`, and only if an operator
// happened to fill it in, and only if the reporter thought to go looking. There
// was no way to ask a clarifying question ("what browser?"), no way for the
// reporter to answer one, and no email either direction. In practice that means
// every real support exchange left the product for a personal inbox, where it
// is invisible to triage, unauditable, and lost when that person is away.
//
// This file makes each feedback row a thread (migration 158):
//
//	POST /api/admin/feedback/{id}/reply  operator answers  → emails the reporter
//	POST /api/feedback/{id}/reply        reporter answers  → reopens the ticket
//	GET  /api/feedback/mine              returns the thread, not just a status
//
// Guarantees worth stating: a reporter can only ever see or write to their own
// tickets; operator-only fields (client IP, admin note, assignee, priority)
// never appear in a reporter-facing payload; and mail failure is recorded on
// the reply row rather than lost, so "we answered but it bounced" is a visible
// state instead of a mystery.

const maxReplyLen = 8000

const replyBodyProblem = "reply body is required and must be at most 8000 characters"

// Each reporter reply stores a row and emails the support inbox, so on the
// general API budget a signed-in loop sent the inbox 120 mails a minute. A
// reporter gets reporterRepliesPerWindow replies per reporterReplyWindow, and
// the inbox hears about a ticket at most once per replyNotifyWindow: replies
// after the first are in the console thread the operator opens anyway.
// Counted per process, like the transport limiters.
const (
	reporterRepliesPerWindow = 10
	reporterReplyWindow      = 10 * time.Minute
	replyNotifyWindow        = 10 * time.Minute
)

// replyGuard rations reporter replies and the operator mail they trigger. The
// zero value is ready to use.
type replyGuard struct {
	mu        sync.Mutex
	sent      map[string][]time.Time // reporter profile ID → replies in the window, oldest first
	notified  map[string]time.Time   // ticket ID → last operator notification
	lastSweep time.Time
	now       func() time.Time
}

func (g *replyGuard) clock() time.Time {
	if g.now != nil {
		return g.now()
	}
	return time.Now()
}

// sweepLocked drops reporters and tickets that have aged out, so the maps
// hold only the last window's activity.
func (g *replyGuard) sweepLocked(now time.Time) {
	if now.Sub(g.lastSweep) < reporterReplyWindow {
		return
	}
	g.lastSweep = now
	for id, times := range g.sent {
		if len(times) == 0 || now.Sub(times[len(times)-1]) >= reporterReplyWindow {
			delete(g.sent, id)
		}
	}
	for id, at := range g.notified {
		if now.Sub(at) >= replyNotifyWindow {
			delete(g.notified, id)
		}
	}
}

const maxReplyGuardEntries = 16384

// take spends one of the reporter's replies. When none is left it reports
// how long until the oldest one in the window expires.
func (g *replyGuard) take(reporterID string) (bool, time.Duration) {
	g.mu.Lock()
	defer g.mu.Unlock()
	now := g.clock()
	g.sweepLocked(now)
	if g.sent == nil {
		g.sent = map[string][]time.Time{}
	}
	times, exists := g.sent[reporterID]
	if !exists && len(g.sent) >= maxReplyGuardEntries {
		return false, reporterReplyWindow
	}
	for len(times) > 0 && now.Sub(times[0]) >= reporterReplyWindow {
		times = times[1:]
	}
	if len(times) >= reporterRepliesPerWindow {
		g.sent[reporterID] = times
		return false, reporterReplyWindow - now.Sub(times[0])
	}
	g.sent[reporterID] = append(times, now)
	return true, 0
}

// refund returns a reply that stored nothing new (a replay or a failure).
func (g *replyGuard) refund(reporterID string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if times := g.sent[reporterID]; len(times) > 0 {
		g.sent[reporterID] = times[:len(times)-1]
	}
}

// notify reports whether a reporter reply on ticketID should mail the
// operator inbox, and records it when so.
func (g *replyGuard) notify(ticketID string) bool {
	g.mu.Lock()
	defer g.mu.Unlock()
	now := g.clock()
	g.sweepLocked(now)
	if at, ok := g.notified[ticketID]; ok && now.Sub(at) < replyNotifyWindow {
		return false
	}
	if g.notified == nil {
		g.notified = map[string]time.Time{}
	}
	if len(g.notified) >= maxReplyGuardEntries {
		return false
	}
	g.notified[ticketID] = now
	return true
}

// Reply is one message in a support thread.
type Reply struct {
	ID         string     `json:"id"`
	FeedbackID string     `json:"feedbackId"`
	AuthorRole string     `json:"authorRole"` // operator | reporter
	AuthorName string     `json:"authorName,omitempty"`
	Body       string     `json:"body"`
	EmailSent  bool       `json:"emailSent"`
	EmailError string     `json:"emailError,omitempty"`
	CreatedAt  time.Time  `json:"createdAt"`
	authorID   *string    // never serialized
	sentAt     *time.Time // never serialized
	// idempotencyKey is the client's key for this message (migration 347).
	// replayed is set by the store when the key was already used: the reply
	// came back from the table, and nothing may be sent for it again.
	idempotencyKey string
	replayed       bool
}

// errReplyKeyReused is a reply key the store already holds for a different
// message. Answering with the earlier reply would tell the author a message
// they never sent had landed.
var errReplyKeyReused = errors.New("feedback: reply idempotency key reused for a different message")

// maxReplyKeyLen bounds the client's Idempotency-Key, as the column does.
const maxReplyKeyLen = 128

// replyIdempotencyKey reads the optional Idempotency-Key header. A double
// submit or a retry after a lost response carries the same key, and the second
// request returns the first reply instead of storing and mailing it again.
func replyIdempotencyKey(r *http.Request) (string, bool) {
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if key == "" {
		return "", true
	}
	if len(key) > maxReplyKeyLen {
		return "", false
	}
	for _, c := range key {
		if !(c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '-' || c == '_' || c == '.' || c == ':') {
			return "", false
		}
	}
	return key, true
}

// publicView strips operator bookkeeping. The reporter sees who said what and
// when; they do not see whether our mail provider succeeded.
func (rp Reply) publicView() Reply {
	return Reply{
		ID:         rp.ID,
		FeedbackID: rp.FeedbackID,
		AuthorRole: rp.AuthorRole,
		AuthorName: rp.AuthorName,
		Body:       rp.Body,
		CreatedAt:  rp.CreatedAt,
	}
}

// ReplyStore is the persistence surface for threads. Separate from Store so the
// existing handler tests that fake Store keep compiling; a nil ReplyStore means
// threads are unavailable and the endpoints answer 503 rather than panicking.
type ReplyStore interface {
	AddReply(ctx context.Context, feedbackID string, rp Reply) (Reply, error)
	ListReplies(ctx context.Context, feedbackIDs []string) (map[string][]Reply, error)
	MarkReplyDelivery(ctx context.Context, replyID string, sentAt *time.Time, deliveryErr string) error
	// ReopenForReporterReply flips a closed ticket back to in_progress when the
	// reporter answers, so "resolved" cannot swallow a follow-up.
	ReopenForReporterReply(ctx context.Context, feedbackID string) error
}

// ReplyMailer delivers an operator reply to the reporter's inbox.
type ReplyMailer interface {
	Available() bool
	SendSupportReply(ctx context.Context, to string, msg SupportReplyMail) error
}

// SupportReplyMail is the content of one outbound support reply.
type SupportReplyMail struct {
	Reference   string
	Subject     string
	OriginalMsg string
	ReplyBody   string
	ThreadURL   string
}

func (h *Handler) registerReplyRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	httproute.With(mux, httproute.Access(httproute.User)).HandleFunc("POST /api/feedback/{id}/reply", h.handleReporterReply)
	admin.HandleFunc("POST /api/admin/feedback/{id}/reply", h.handleOperatorReply)
}

type replyInput struct {
	Body string `json:"body"`
}

func normalizeReplyBody(raw string) (string, bool) {
	// A NUL is refused by the text column, which answered a 500 and lost the
	// reply; other control characters are dropped as on every capture path.
	body := strings.TrimSpace(stripControl(raw))
	if body == "" {
		return "", false
	}
	// Characters, not bytes, to match the 8000-character textarea. Refused, not
	// cut: the reply is emailed, and a cut one went out missing its end.
	if utf8.RuneCountInString(body) > maxReplyLen {
		return "", false
	}
	return body, true
}

var (
	// replyCode is text between backticks, where {{ }} and [[ ]] are ordinary.
	replyCode = regexp.MustCompile("(?s)```.*?```|`[^`\n]*`")
	// replyBlank is a value a saved reply still asks for, as in a product update.
	replyBlank = regexp.MustCompile(`\{\{[^{}\n]*\}\}|\[\[[^\[\]\n]+\]\]`)
)

func unfilledReplyBlank(body string) string {
	return replyBlank.FindString(replyCode.ReplaceAllString(body, " "))
}

// handleOperatorReply posts a staff answer and emails the reporter.
func (h *Handler) handleOperatorReply(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.triageProfile(w, r)
	if !ok {
		return
	}
	if h.replies == nil || h.repo == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "support threads unavailable")
		return
	}
	var in replyInput
	if err := decodeLimitedJSON(r, &in); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid JSON body", "this reply is too long to send; shorten it and try again")
		return
	}
	body, ok := normalizeReplyBody(in.Body)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, replyBodyProblem)
		return
	}
	// A sent email cannot be called back, so a blank is refused here as well as in the console.
	if blank := unfilledReplyBlank(body); blank != "" {
		httputil.WriteErr(w, http.StatusBadRequest, "fill in "+blank+" before you send this")
		return
	}
	key, ok := replyIdempotencyKey(r)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid Idempotency-Key")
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

	stored, err := h.replies.AddReply(r.Context(), item.ID, Reply{
		AuthorRole:     "operator",
		AuthorName:     operatorDisplayName(actor),
		Body:           body,
		authorID:       &actor.ID,
		idempotencyKey: key,
	})
	if errors.Is(err, errReplyKeyReused) {
		httputil.WriteErr(w, http.StatusConflict, "this Idempotency-Key was already used for a different reply")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save reply")
		return
	}
	if stored.replayed {
		// The first request stored this reply and owns its email.
		httputil.WriteJSON(w, http.StatusOK, stored)
		return
	}

	stored = h.deliverOperatorReply(r.Context(), *item, stored)
	if h.events != nil && item.ProfileID != nil && *item.ProfileID != "" && !item.IsInternal {
		_ = domainevents.PublishDurable(r.Context(), h.events, domainevents.TicketReplied, *item.ProfileID, domainevents.TicketRepliedPayload{
			TicketID:   item.ID,
			CommentID:  stored.ID,
			AuthorRole: "operator",
		})
	}
	telemetry.Event(r.Context(), "feedback.operator_replied",
		"reference", item.Reference, "app", item.App)
	httputil.WriteJSON(w, http.StatusCreated, stored)
}

// deliverOperatorReply emails the reporter and records the outcome on the reply
// row. Never fails the request: the reply is already durable and visible in-app.
func (h *Handler) deliverOperatorReply(ctx context.Context, item Item, rp Reply) Reply {
	// A staff-filed task has no customer behind it: the filer reads the thread
	// in the console, and a "support reply" email would address a colleague as
	// a customer. Status mail follows the same rule (notifyStatusInBackground).
	if item.IsInternal {
		return rp
	}
	to := replyRecipient(item)
	if to == "" || h.replyMail == nil || !h.replyMail.Available() {
		return rp
	}
	// Detached from the request: an operator closing the tab mid-send either
	// aborted the mail or let it go out and then failed to record it, leaving
	// a delivered reply marked unsent.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), notifyTimeout)
	defer cancel()
	err := h.replyMail.SendSupportReply(ctx, to, SupportReplyMail{
		Reference:   item.Reference,
		Subject:     item.Subject,
		OriginalMsg: item.Message,
		ReplyBody:   rp.Body,
		ThreadURL:   h.threadURL(),
	})
	now := time.Now().UTC()
	if err != nil {
		rp.EmailError = clip(err.Error(), 500)
		slog.WarnContext(ctx, "feedback: support reply mail failed",
			"reference", item.Reference, "error", err)
		if markErr := h.replies.MarkReplyDelivery(ctx, rp.ID, nil, rp.EmailError); markErr != nil {
			slog.WarnContext(ctx, "feedback: reply delivery mark failed", "error", markErr)
		}
		return rp
	}
	rp.EmailSent = true
	rp.EmailError = ""
	if markErr := h.replies.MarkReplyDelivery(ctx, rp.ID, &now, ""); markErr != nil {
		slog.WarnContext(ctx, "feedback: reply delivery mark failed", "error", markErr)
	}
	return rp
}

// replyRecipient decides where an operator reply is allowed to go.
//
// An anonymous reporter is only reachable at the address they explicitly typed
// AND consented to be contacted at. A signed-in reporter is reachable at their
// account address — filing a ticket while signed in is itself the request for
// an answer — but the consented contact address wins when they gave one.
func replyRecipient(item Item) string {
	if item.AllowContact && strings.TrimSpace(item.ContactEmail) != "" {
		return strings.TrimSpace(item.ContactEmail)
	}
	if item.ProfileID != nil && strings.TrimSpace(item.ProfileEmail) != "" {
		return strings.TrimSpace(item.ProfileEmail)
	}
	return ""
}

func (h *Handler) threadURL() string {
	if h.appBaseURL == "" {
		return ""
	}
	// The Learn profile page renders the support thread under its #support
	// section; there is no /account route.
	return h.appBaseURL + "/profile#support"
}

// handleReporterReply lets the person who filed a ticket answer on it.
func (h *Handler) handleReporterReply(w http.ResponseWriter, r *http.Request) {
	p := h.reporter(r)
	if p == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	if h.replies == nil || h.repo == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "support threads unavailable")
		return
	}
	var in replyInput
	if err := decodeLimitedJSON(r, &in); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid JSON body", "this reply is too long to send; shorten it and try again")
		return
	}
	body, ok := normalizeReplyBody(in.Body)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, replyBodyProblem)
		return
	}
	key, ok := replyIdempotencyKey(r)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid Idempotency-Key")
		return
	}

	item, err := h.repo.Get(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Ownership is answered with 404, not 403: confirming a ticket exists for
	// someone else is itself a leak.
	if item == nil || item.ProfileID == nil || *item.ProfileID != p.ID {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if ok, wait := h.replyGuard.take(p.ID); !ok {
		w.Header().Set("Retry-After", strconv.Itoa(int(wait/time.Second)+1))
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many replies — please wait a few minutes and try again")
		return
	}

	stored, err := h.replies.AddReply(r.Context(), item.ID, Reply{
		AuthorRole:     "reporter",
		AuthorName:     reporterDisplayName(p),
		Body:           body,
		authorID:       &p.ID,
		idempotencyKey: key,
	})
	if err != nil || stored.replayed {
		h.replyGuard.refund(p.ID)
	}
	if errors.Is(err, errReplyKeyReused) {
		httputil.WriteErr(w, http.StatusConflict, "this Idempotency-Key was already used for a different reply")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save reply")
		return
	}
	if stored.replayed {
		// Already stored, reopened and announced by the first request.
		httputil.WriteJSON(w, http.StatusOK, stored.publicView())
		return
	}
	// A closed ticket that gets a follow-up is not closed.
	if closedStatuses[item.Status] {
		if err := h.replies.ReopenForReporterReply(r.Context(), item.ID); err != nil {
			slog.WarnContext(r.Context(), "feedback: reopen after reporter reply failed",
				"reference", item.Reference, "error", err)
		}
	}
	// The operator inbox is the notification surface for reporter replies; the
	// existing notifier already points at the support address. One mail per
	// ticket per replyNotifyWindow: the rest are in the thread it links to.
	// An internal task is skipped, as on submit: its filer is staff and reads
	// the thread in the console.
	if !item.IsInternal && h.notifier != nil && h.replyGuard.notify(item.ID) {
		h.notifyInBackground(r.Context(), item.withReplyPreview(body), "feedback: reporter-reply notify failed")
	}

	telemetry.Event(r.Context(), "feedback.reporter_replied", "reference", item.Reference)
	httputil.WriteJSON(w, http.StatusCreated, stored.publicView())
}

// withReplyPreview renders a reporter follow-up as a notifiable item so the
// operator inbox email reads as a reply rather than a duplicate report.
func (i Item) withReplyPreview(body string) Item {
	out := i
	out.Subject = "Re: " + strings.TrimSpace(firstNonEmptyString(i.Subject, i.Reference))
	out.Message = body
	return out
}

func firstNonEmptyString(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}

func operatorDisplayName(p *identitykit.Profile) string {
	if p == nil {
		return "Support"
	}
	// Staff full names are not the reporter's business; a first name (or the
	// generic fallback) is enough to make the reply feel human.
	if name := strings.TrimSpace(p.DisplayName); name != "" {
		if first, _, ok := strings.Cut(name, " "); ok && strings.TrimSpace(first) != "" {
			return clip(first, 120)
		}
		return clip(name, 120)
	}
	return "Support"
}

func reporterDisplayName(p *identitykit.Profile) string {
	if p == nil {
		return "You"
	}
	if name := strings.TrimSpace(p.DisplayName); name != "" {
		return clip(name, 120)
	}
	return "You"
}

// attachReplies decorates items with their threads in one round trip, so a
// 50-row inbox costs one extra query rather than 50.
func (h *Handler) attachReplies(ctx context.Context, items []Item, public bool) []Item {
	if h.replies == nil || len(items) == 0 {
		return items
	}
	ids := make([]string, 0, len(items))
	for _, it := range items {
		ids = append(ids, it.ID)
	}
	byID, err := h.replies.ListReplies(ctx, ids)
	if err != nil {
		slog.WarnContext(ctx, "feedback: thread load failed", "error", err)
		return items
	}
	for i := range items {
		thread := byID[items[i].ID]
		if public {
			redacted := make([]Reply, 0, len(thread))
			for _, rp := range thread {
				redacted = append(redacted, rp.publicView())
			}
			thread = redacted
		}
		items[i].Replies = thread
	}
	return items
}
