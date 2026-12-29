package feedback

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/cache"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// Authenticator resolves the (optional) signed-in reporter.
type Authenticator = identitykit.Authenticator

// Store is the persistence surface the handlers need. *Repository implements it;
// the seam keeps handler tests free of a live Postgres.
type Store interface {
	Create(ctx context.Context, in normalizedSubmission, profileID *string, userAgent, ip string) (Item, error)
	ListForProfile(ctx context.Context, profileID string, limit int) ([]Item, error)
	List(ctx context.Context, filter ListFilter) ([]Item, int, error)
	Get(ctx context.Context, id string) (*Item, error)
	Update(ctx context.Context, id string, patch Patch, actorID string) (*Item, error)
	Delete(ctx context.Context, id string) (bool, error)
	Stats(ctx context.Context) (Stats, error)
	// Screenshot returns the stored capture's mime and bytes, or ("", nil, nil)
	// when the report has none. Kept on Store rather than an optional interface
	// so a handler test can serve real bytes without a Postgres.
	Screenshot(ctx context.Context, id string) (string, []byte, error)
}

// Handler serves both the public capture endpoints and the admin triage API.
type Handler struct {
	repo       Store
	auth       Authenticator
	notifier   Notifier
	replies    ReplyStore
	replyMail  ReplyMailer
	tiers      SupportTierResolver
	flags      featureflags.Gate
	events     *domainevents.Bus
	appBaseURL string
	// captures rations attached screenshots separately from the text budget the
	// transport limiter applies — see capture_budget.go.
	captures *captureBudget
	// ml serves the inbox's neardup duplicate suggestions (ml.go); nil unless WithMLPredictor configures one.
	ml            *mlSuggester
	aiMu          sync.RWMutex
	aiProfiles    any
	aiFallback    *resumeopenai.Client
	aiTriageCache *cache.TTLCache[string, TriageSuggestion]
	// replyGuard rations reporter replies and their inbox mail (replies.go).
	replyGuard replyGuard
	// notifications tracks in-flight background notifies (tests wait on it).
	notifications sync.WaitGroup
	notifySlots   chan struct{}
}

// notifyTimeout bounds one background notification; it no longer shares the
// request's deadline.
const (
	notifyTimeout       = 30 * time.Second
	maxConcurrentNotify = 16
)

// WaitNotifications blocks until every background notification started so far
// has returned. Shutdown calls it (under its own drain budget) so an operator
// or status mail in flight is not cut off when the process exits.
func (h *Handler) WaitNotifications() {
	if h == nil {
		return
	}
	h.notifications.Wait()
}

// notifyInBackground sends the operator notification after the response. The
// ticket is already durable, so the reporter never waits on (or is failed by)
// the mail provider, and a slow provider cannot push the request past its
// deadline into a 503 that invites a duplicate submission.
func (h *Handler) notifyInBackground(ctx context.Context, item Item, failure string) {
	if h.notifySlots != nil {
		select {
		case h.notifySlots <- struct{}{}:
		default:
			slog.WarnContext(ctx, "feedback: notification queue saturated, skipping background notify", "reference", item.Reference)
			return
		}
	}
	ctx = context.WithoutCancel(ctx)
	safe.GoWG(ctx, &h.notifications, "feedback.notify", func(notifyCtx context.Context) {
		if h.notifySlots != nil {
			defer func() { <-h.notifySlots }()
		}
		notifyCtx, cancel := context.WithTimeout(notifyCtx, notifyTimeout)
		defer cancel()
		if err := h.notifier.Notify(notifyCtx, item); err != nil {
			slog.WarnContext(notifyCtx, failure, "error", err, "reference", item.Reference)
		}
	})
}

func NewHandler(repo Store, auth Authenticator, notifier Notifier, opts ...HandlerOption) *Handler {
	if notifier == nil {
		notifier = logNotifier{}
	}
	h := &Handler{
		repo:          repo,
		auth:          auth,
		notifier:      notifier,
		captures:      newCaptureBudgetFromEnv(),
		aiTriageCache: cache.NewTTLCache[string, TriageSuggestion](mlCacheEntries),
		notifySlots:   make(chan struct{}, maxConcurrentNotify),
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

func (h *Handler) Register(mux httproute.Router) {
	// A feedback report may carry a viewport capture (migration 197). The stored
	// cap is 3 MB of image, which is 4 MB once base64'd into the JSON body: over
	// the 2 MB default, where the request would die before the handler could do
	// the polite thing and drop just the attachment, losing the whole report to
	// save a picture. The extra 512 KB covers the message, the diagnostics
	// envelope and the rest of the JSON. The upload budget lets a slow uplink
	// finish sending it.
	// Submitting a report is open to an anonymous visitor; the session is optional (reporter).
	httproute.With(mux, httproute.Access(httproute.Delegated), httproute.Timeout(httproute.UploadTimeout), httproute.MaxBody((4<<20)+(512<<10))).
		HandleFunc("POST /api/feedback", h.handleSubmit)
	httproute.With(mux, httproute.Access(httproute.User)).HandleFunc("GET /api/feedback/mine", h.handleListMine)
	h.registerReplyRoutes(mux)
	h.registerScreenshotRoutes(mux)
	h.registerAdminRoutes(mux)
	h.registerWorkflowRoutes(mux)
	h.registerMLRoutes(mux)
}

// reporter resolves the signed-in profile without requiring one. An expired or
// malformed session must not block an anonymous visitor from reporting a bug.
func (h *Handler) reporter(r *http.Request) *identitykit.Profile {
	if h.auth == nil {
		return nil
	}
	p, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 || p == nil || p.IsAnonymous {
		return nil
	}
	return p
}

func (h *Handler) handleSubmit(w http.ResponseWriter, r *http.Request) {
	if !featureflags.Enabled(r.Context(), h.flags, featureflags.Feedback) {
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feedback temporarily unavailable")
		return
	}
	var in SubmitInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		// Both dialogs show this text verbatim; the server's body cap is the one
		// limit a reporter can fix themselves, by dropping the picture.
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "this report is too large to send; remove the screenshot and try again")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	normalized, err := normalize(in)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}

	var profileID *string
	reporter := h.reporter(r)
	if reporter != nil {
		id := reporter.ID
		profileID = &id
		// A signed-in reporter with no typed address is still reachable.
		if normalized.ContactEmail == "" {
			normalized.ContactEmail = clip(reporter.Email, maxEmailLen)
		}
	}

	// The operator form's extra fields are honoured for, and only for, a
	// profile that could set the same values by hand in the triage console a
	// second later. Everyone else's copy of them was already dropped by
	// normalize, so this is the single place they can enter the system.
	operator := reporter != nil && canTriage(reporter)
	if operator {
		extra, err := normalizeOperator(in, reporter.ID)
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		normalized.Status = extra.Status
		normalized.AssigneeID = extra.AssigneeID
		normalized.AdminNote = extra.AdminNote
		normalized.Internal = extra.Internal
		normalized.Priority = extra.Priority
	}

	if h.repo == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feedback is temporarily unavailable")
		return
	}
	ip := clientIP(r)
	// Over budget drops the picture, never the report. See capture_budget.go for
	// why the attachment cannot ride the same allowance as the words.
	if normalized.screenshot != nil && !h.captures.allow(clientip.LimitKey(r)) {
		normalized.screenshot = nil
		normalized.screenshotDropped = "rate"
	}
	// An operator who named a priority keeps it; everyone else — including an
	// operator who left the field alone — is placed by their entitlement.
	if normalized.Priority == "" {
		normalized.Priority = h.submissionPriority(r.Context(), profileID)
	}
	item, err := h.repo.Create(r.Context(), normalized, profileID, r.UserAgent(), ip)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save your feedback — please try again")
		return
	}

	telemetry.Event(r.Context(), "feedback.submitted",
		"reference", item.Reference, "kind", item.Kind, "app", item.App,
		"route", item.Route, "signedIn", profileID != nil,
		"screenshot", item.HasScreenshot, "internal", item.IsInternal)

	// A dropped attachment is a silent partial success for the reporter — the
	// report saved, the picture did not. Say so in the logs, with the reason, so
	// "my screenshots never arrive" is a diagnosable complaint rather than a
	// mystery. Never surfaced to the reporter: they came here to report a bug,
	// not to debug our uploader.
	if normalized.screenshotDropped != "" {
		slog.WarnContext(r.Context(), "feedback: screenshot dropped",
			"reason", normalized.screenshotDropped, "reference", item.Reference)
	}

	// Delivery is best effort: the report is already durable, so a mail outage
	// must not turn into a failed submission for the reporter.
	//
	// An internal task is the one submission that skips it. The notification
	// exists to tell the team a customer is waiting; a task an operator filed
	// into the queue they are already looking at is not that, and mailing the
	// contact address every time somebody writes down a chore is the fastest
	// way to train everyone to ignore the alert that does matter.
	if !item.IsInternal {
		h.notifyInBackground(r.Context(), item, "feedback: notify failed")
	}

	httputil.WriteJSON(w, http.StatusCreated, feedbackCreatedResponse{
		OK:         true,
		ID:         item.ID,
		Reference:  item.Reference,
		Status:     item.Status,
		CreatedAt:  item.CreatedAt,
		IsInternal: item.IsInternal,
	})
}

func (h *Handler) handleListMine(w http.ResponseWriter, r *http.Request) {
	p := h.reporter(r)
	if p == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	if h.repo == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feedback is temporarily unavailable")
		return
	}
	items, err := h.repo.ListForProfile(r.Context(), p.ID, 50)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Threads first, then redact: attachReplies applies publicView per reply,
	// and Item.publicView carries the already-redacted slice through.
	items = h.attachReplies(r.Context(), items, true)
	rows := make([]Item, 0, len(items))
	for _, it := range items {
		rows = append(rows, it.publicView())
	}
	httputil.WriteJSON(w, http.StatusOK, feedbackRowsResponse{Rows: rows})
}
