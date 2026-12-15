package company

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/mail"
	"strings"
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
	mux.HandleFunc("GET /api/company/overview", h.handleOverview)
	mux.HandleFunc("POST /api/company/contact", h.handleContact)
}

// overview is the canonical, code-owned company snapshot. Keeping it in the
// backend means every client (marketing site, app, future embeds) reads the
// same source of truth. Name is the legal/brand entity; the platform pairs
// LinearBits Learn and Linear Jobs into Tech Prep while keeping Linear ERP
// cleanly separated at /erp.
var overview = Overview{
	Name:    "LinearBits",
	Tagline: "Learn, land the offer, or run ops.",
	Mission: "Simplify technical interview prep and career momentum — while keeping business ERP cleanly separated on the same account.",
	Source:  "static",
	Services: []Service{
		{ID: "learn", Name: "LinearBits Learn", Tagline: "Get interview-ready, move by move.", Status: StatusFree},
		{ID: "job", Name: "Linear Jobs", Tagline: "Turn technical prep directly into offers.", Status: StatusFree},
		{ID: "erp", Name: "Linear ERP", Tagline: "Separate business suite at /erp.", Status: StatusLive},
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
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	in.Name = sanitizeName(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Message = strings.TrimSpace(pgtext.Text(in.Message))
	in.Topic = sanitizeTopic(strings.TrimSpace(in.Topic))

	if in.Name == "" || len(in.Name) > maxNameLen {
		httputil.WriteErr(w, http.StatusBadRequest, "please provide your name")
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
	if n := len(in.Message); n < minMessageLen || n > maxMessageLen {
		httputil.WriteErr(w, http.StatusBadRequest, "please include a short message")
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
			slog.Warn("company: lead persist failed", "error", persistErr, "id", id)
		}
	}

	// Once the lead is persisted the mail is only an alert, so it goes out
	// after the response instead of holding the visitor on the provider. With
	// no stored copy the mail is the record, and its outcome decides the reply.
	if h.store != nil && persistErr == nil {
		ctx := context.WithoutCancel(r.Context())
		safe.Go(ctx, "company.contact_notify", func(ctx context.Context) {
			ctx, cancel := context.WithTimeout(ctx, notifyTimeout)
			defer cancel()
			if err := h.notifier.Notify(ctx, msg); err != nil {
				slog.Warn("company: notify failed", "error", err, "id", id)
			}
		})
		httputil.WriteJSON(w, http.StatusOK, ContactResult{OK: true, ID: id})
		return
	}

	notifyErr := h.notifier.Notify(r.Context(), msg)
	if notifyErr != nil {
		slog.Warn("company: notify failed", "error", notifyErr, "id", id)
	}
	// With no stored copy and only the log channel, a "sent" reply would be a
	// lie: the log line does not carry the message, so it is gone.
	if notifyErr == nil && !notifierDelivers(h.notifier) {
		notifyErr = errors.New("no delivery channel configured")
		slog.Error("company: contact message not kept anywhere", "id", id, "persisted", false)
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
