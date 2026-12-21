package admin

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// Read-only registry of the transactional mail this service sends.
//
// The console used to have no answer to "what do we email customers, and what
// does it say?" — the templates are compiled into the binary, so the only way
// to see one was to read Go. That is fine for an engineer mid-change and
// useless for anyone auditing a dunning notice before a billing migration.
//
// Everything here is derived from `shared/mail`'s own catalog, never from a
// copy: the registry an operator reads is the registry the mailer uses. Writes
// are deliberately absent. Editing a compiled template through an API would
// mean either a second source of truth or arbitrary HTML from an admin session
// landing in a customer's inbox, and neither is worth it for copy that already
// changes through review.

// MailStatus is the narrow view of *mail.Service this module needs: whether
// delivery is live, and how it is configured. Kept as an interface so admin
// does not take a hard dependency on the concrete service.
type MailStatus interface {
	Available() bool
	Config() mail.Config
}

// SetMailStatus wires outbound-mail configuration into the template registry.
// A nil service leaves the registry reporting delivery as unconfigured, which
// is the honest answer for a deploy without SMTP or Resend credentials.
func (h *Handler) SetMailStatus(m MailStatus) {
	if h == nil {
		return
	}
	h.mail = m
}

func (h *Handler) registerTemplateRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/templates", h.handleListTemplates)
	mux.HandleFunc("GET /api/admin/templates/preview", h.handlePreviewTemplate)
	mux.HandleFunc("POST /api/admin/templates/{id}/test-send", h.handleTestSendTemplate)
}

// deliveryStatus describes whether these templates can currently reach anyone.
// A registry that lists twenty messages while delivery is unconfigured is
// telling an operator something false by omission.
type deliveryStatus struct {
	Configured bool   `json:"configured"`
	Provider   string `json:"provider"`
	From       string `json:"from"`
	ContactTo  string `json:"contactTo"`
	AppBaseURL string `json:"appBaseUrl"`
}

func (h *Handler) mailDeliveryStatus() deliveryStatus {
	if h.mail == nil || !h.mail.Available() {
		return deliveryStatus{Provider: "none"}
	}
	cfg := h.mail.Config()
	provider := "smtp"
	if strings.TrimSpace(cfg.ResendAPIKey) != "" {
		provider = "resend"
	}
	return deliveryStatus{
		Configured: true,
		Provider:   provider,
		From:       cfg.From,
		ContactTo:  cfg.ContactTo,
		AppBaseURL: strings.TrimRight(cfg.AppBaseURL, "/"),
	}
}

func (h *Handler) handleListTemplates(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewTemplates); !ok {
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"templates": mail.Templates(),
		"messages":  mail.Messages(),
		"delivery":  h.mailDeliveryStatus(),
	})
}

// handlePreviewTemplate renders one catalog entry with its sample data.
//
// Sample data only — never a real customer's, and never the caller's. A preview
// that accepted supplied values would turn a read-only registry into a way to
// render arbitrary markup through the branded shell and screenshot it as ours.
func (h *Handler) handlePreviewTemplate(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewTemplates); !ok {
		return
	}
	id := strings.TrimSpace(r.URL.Query().Get("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id is required")
		return
	}
	var (
		body string
		err  error
	)
	switch strings.TrimSpace(r.URL.Query().Get("kind")) {
	case "message":
		body, err = mail.RenderMessageSample(id)
	case "template", "":
		body, err = mail.RenderTemplateSample(id)
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "kind must be template or message")
		return
	}
	if err != nil {
		// The 404 is deliberate — an unknown id and a broken template look the
		// same to the caller, so a probe learns nothing. But a sample whose type
		// stopped matching its template is a real bug, and without this line it
		// would be indistinguishable from a typo in the query string.
		slog.Warn("admin: template preview failed", "id", id, "error", err)
		httputil.WriteErr(w, http.StatusNotFound, "no such template")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"id": id, "html": body})
}

// templateTestSender is the one send the registry may make: a pre-rendered
// body to a single address. *mail.Service satisfies it; a MailStatus that does
// not is treated as "delivery unavailable" rather than a crash.
type templateTestSender interface {
	SendRaw(ctx context.Context, to, subject, htmlBody string) error
}

// templateTestSendInterval is the per-operator spacing between test sends. A
// test send costs one slot of the daily mail cap, so a held-down button must
// not be able to spend the day's budget on the operator's own inbox.
const templateTestSendInterval = 15 * time.Second

// testSendLimiter remembers each operator's last test send. In-memory on
// purpose: a replica restart forgetting it costs at most one extra mail.
type testSendLimiter struct {
	mu   sync.Mutex
	last map[string]time.Time
}

// allow reports whether actorID may send now, and how long to wait if not.
// An allowed call claims the slot whether or not the send then succeeds.
func (l *testSendLimiter) allow(actorID string, now time.Time) (bool, time.Duration) {
	return l.allowWithInterval(actorID, now, templateTestSendInterval)
}

func (l *testSendLimiter) allowWithInterval(actorID string, now time.Time, interval time.Duration) (bool, time.Duration) {
	if interval <= 0 {
		interval = templateTestSendInterval
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.last == nil {
		l.last = map[string]time.Time{}
	}
	if prev, ok := l.last[actorID]; ok {
		if wait := interval - now.Sub(prev); wait > 0 {
			return false, wait
		}
	}
	l.last[actorID] = now
	// Bounded: entries older than the interval no longer gate anyone.
	if len(l.last) > 512 {
		for id, at := range l.last {
			if now.Sub(at) >= interval {
				delete(l.last, id)
			}
		}
	}
	return true, 0
}

var templateTestSends testSendLimiter

// templateSampleSubject finds the catalog entry and the subject a test of it
// carries: the message's own subject line, or the template's name when the
// template is sent by several messages.
func templateSampleSubject(kind, id string) (string, bool) {
	switch kind {
	case "message":
		for _, spec := range mail.Messages() {
			if spec.ID == id {
				return spec.Subject, true
			}
		}
	case "template":
		for _, spec := range mail.Templates() {
			if spec.ID == id {
				return spec.Name, true
			}
		}
	}
	return "", false
}

// handleTestSendTemplate mails one catalog entry, rendered with its sample
// data exactly as the preview shows it, to the signed-in operator.
//
// There is no recipient parameter, by design: the only inbox this route can
// reach is the caller's own, so it cannot be used to send branded mail to a
// customer — or to anyone else — from an admin session.
func (h *Handler) handleTestSendTemplate(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageTemplates)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	var in struct {
		Kind string `json:"kind"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<10)).Decode(&in); err != nil && !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	kind := strings.TrimSpace(in.Kind)
	if kind == "" {
		kind = "template"
	}
	if kind != "template" && kind != "message" {
		httputil.WriteErr(w, http.StatusBadRequest, "kind must be template or message")
		return
	}
	subject, found := templateSampleSubject(kind, id)
	if id == "" || !found {
		httputil.WriteErr(w, http.StatusNotFound, "no such template")
		return
	}
	sender, canSend := h.mail.(templateTestSender)
	if h.mail == nil || !h.mail.Available() || !canSend {
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"outbound mail is not configured on this deploy (set RESEND_API_KEY or SMTP_HOST, and SMTP_FROM)")
		return
	}
	to := strings.TrimSpace(actor.Email)
	if to == "" || !strings.Contains(to, "@") {
		httputil.WriteErr(w, http.StatusBadRequest, "your account has no email address to send a test to")
		return
	}
	interval := time.Duration(h.RuntimeLimits(r.Context()).TemplateTestSendIntervalSeconds) * time.Second
	if allowed, wait := templateTestSends.allowWithInterval(actor.ID, time.Now(), interval); !allowed {
		secs := int((wait + time.Second - 1) / time.Second)
		w.Header().Set("Retry-After", strconv.Itoa(secs))
		httputil.WriteErr(w, http.StatusTooManyRequests,
			"wait "+strconv.Itoa(secs)+"s before sending another test")
		return
	}
	var (
		body string
		err  error
	)
	if kind == "message" {
		body, err = mail.RenderMessageSample(id)
	} else {
		body, err = mail.RenderTemplateSample(id)
	}
	if err != nil {
		slog.Warn("admin: template test render failed", "id", id, "error", err)
		httputil.WriteErr(w, http.StatusNotFound, "no such template")
		return
	}
	subject = "[Test] " + subject
	if err := sender.SendRaw(r.Context(), to, subject, body); err != nil {
		slog.Warn("admin: template test send failed", "id", id, "kind", kind, "error", err)
		httputil.WriteErr(w, http.StatusBadGateway, "the mail provider did not accept the test send")
		return
	}
	h.recordAudit(r.Context(), actor, r, auditEntry{
		Action: "test_send", Resource: "templates", RecordID: kind + ":" + id,
		Summary: "Sent a test of " + kind + " " + id + " to own address",
	})
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"id": id, "kind": kind, "to": to, "subject": subject,
	})
}
