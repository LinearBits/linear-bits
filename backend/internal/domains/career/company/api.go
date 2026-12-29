package company

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/mail"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// notifyTimeout bounds a background contact notification.
const notifyTimeout = 30 * time.Second

// Handler serves the public company overview and contact endpoints.
type Handler struct {
	notifier Notifier
	store    LeadStore
	// notifications tracks alerts sent after the response.
	notifications sync.WaitGroup
}

// WaitNotifications blocks until every contact alert started so far has been
// handed to the provider. Shutdown calls it under its drain budget.
func (h *Handler) WaitNotifications() {
	if h != nil {
		h.notifications.Wait()
	}
}

// NewHandler constructs a company Handler. notifier must be non-nil.
func NewHandler(notifier Notifier, store LeadStore) *Handler {
	if notifier == nil {
		notifier = logNotifier{}
	}
	return &Handler{notifier: notifier, store: store}
}

// Register mounts the public company routes. Both are safe for anonymous
// callers; the marketing origin must be present in ALLOWED_ORIGINS.
func (h *Handler) Register(mux httproute.Router) {
	open := httproute.With(mux, httproute.Access(httproute.Public))
	open.HandleFunc("GET /api/company/overview", h.handleOverview)
	open.HandleFunc("POST /api/company/contact", h.handleContact)
}

// overview is the canonical, code-owned company snapshot. Keeping it in the
// backend means every client (marketing site, app, future embeds) reads the
// same source of truth. Name is the legal/brand entity; the platform pairs
// LinearBits Learn and Linear Jobs into Tech Prep while keeping Linear ERP
// cleanly separated at /erp.
var overview = Overview{
	Name:    "LinearBits",
	Tagline: "Technical interview prep and job search.",
	Mission: "Use one account for LinearBits Learn and Linear Jobs. Linear ERP gives your business a separate workspace.",
	Source:  "static",
	Services: []Service{
		{ID: "learn", Name: "LinearBits Learn", Tagline: "Practice coding and system design.", Status: StatusFree},
		{ID: "job", Name: "Linear Jobs", Tagline: "Find jobs and track applications.", Status: StatusFree},
		{ID: "erp", Name: "Linear ERP", Tagline: "Manage sales, inventory, and finances.", Status: StatusLive},
	},
}

func (h *Handler) handleOverview(w http.ResponseWriter, _ *http.Request) {
	httputil.WriteJSON(w, http.StatusOK, overview)
}

const (
	maxNameLen    = 120
	maxEmailLen   = 200
	maxTopicLen   = 60
	maxMessageLen = 4000
	minMessageLen = 4
)

func (h *Handler) handleContact(w http.ResponseWriter, r *http.Request) {
	var in ContactInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32<<10)).Decode(&in); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid JSON body", "this message is too long to send; shorten it and try again")
		return
	}

	in.Name = sanitizeName(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Message = strings.TrimSpace(pgtext.Text(in.Message))
	in.Topic = sanitizeTopic(strings.TrimSpace(in.Topic))

	if in.Name == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "please provide your name")
		return
	}
	if utf8.RuneCountInString(in.Name) > maxNameLen {
		httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("name must be %d characters or fewer", maxNameLen))
		return
	}
	if len(in.Email) > maxEmailLen {
		httputil.WriteErr(w, http.StatusBadRequest, "email is too long")
		return
	}
	addr, err := mail.ParseAddress(in.Email)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "please provide a valid email")
		return
	}
	// ParseAddress also accepts `Name <a@b>` forms; store and reply to the bare
	// address so the lead row never carries a display name as its email.
	in.Email = addr.Address
	switch n := utf8.RuneCountInString(in.Message); {
	case n < minMessageLen:
		httputil.WriteErr(w, http.StatusBadRequest, "please include a short message")
		return
	case n > maxMessageLen:
		httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("message must be %d characters or fewer", maxMessageLen))
		return
	}
	if len(in.Topic) > maxTopicLen {
		cut := maxTopicLen
		for cut > 0 && !utf8.RuneStart(in.Topic[cut]) {
			cut--
		}
		in.Topic = in.Topic[:cut]
	}

	id := newID()
	msg := ContactMessage{
		ID:      id,
		Name:    in.Name,
		Email:   in.Email,
		Message: in.Message,
		Topic:   in.Topic,
	}

	var persistErr error
	if h.store != nil {
		persistErr = h.store.SaveLead(r.Context(), msg)
		if persistErr != nil {
			slog.WarnContext(r.Context(), "company: lead persist failed", "error", persistErr, "id", id)
		}
	}

	// Once the lead is persisted the mail is only an alert, so it goes out
	// after the response instead of holding the visitor on the provider. With
	// no stored copy the mail is the record, and its outcome decides the reply.
	if h.store != nil && persistErr == nil {
		ctx := context.WithoutCancel(r.Context())
		safe.GoWG(ctx, &h.notifications, "company.contact_notify", func(ctx context.Context) {
			ctx, cancel := context.WithTimeout(ctx, notifyTimeout)
			defer cancel()
			if err := h.notifier.Notify(ctx, msg); err != nil {
				slog.WarnContext(ctx, "company: notify failed", "error", err, "id", id)
			}
		})
		httputil.WriteJSON(w, http.StatusOK, ContactResult{OK: true, ID: id})
		return
	}

	notifyErr := h.notifier.Notify(r.Context(), msg)
	if notifyErr != nil {
		slog.WarnContext(r.Context(), "company: notify failed", "error", notifyErr, "id", id)
	}
	// With no stored copy and only the log channel, a "sent" reply would be a
	// lie: the log line does not carry the message, so it is gone.
	if notifyErr == nil && !notifierDelivers(h.notifier) {
		notifyErr = errors.New("no delivery channel configured")
		slog.ErrorContext(r.Context(), "company: contact message not kept anywhere", "id", id, "persisted", false)
	}

	if notifyErr != nil {
		httputil.WriteErr(w, http.StatusBadGateway, "could not deliver your message — please try again or email us directly")
		return
	}

	httputil.WriteJSON(w, http.StatusOK, ContactResult{OK: true, ID: id})
}

// newID returns a short random hex identifier for a submission. On the vanishing
// chance the RNG fails, it degrades to a fixed marker rather than erroring the
// request — the submission has still been delivered to the notifier.
func newID() string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return "contact"
	}
	return hex.EncodeToString(b)
}
