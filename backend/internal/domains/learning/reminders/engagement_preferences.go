package reminders

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type engagementEmailPreferences struct {
	ProductUpdates    bool   `json:"productUpdates"`
	ProgressSummary   bool   `json:"progressSummary"`
	Timezone          string `json:"timezone"`
	ProgressAvailable bool   `json:"progressAvailable"`
}

type engagementEmailInput struct {
	ProductUpdates  *bool  `json:"productUpdates"`
	ProgressSummary *bool  `json:"progressSummary"`
	Timezone        string `json:"timezone"`
}

func (h *EngagementEmailHandler) Register(mux httproute.Router) {
	user := httproute.With(mux, httproute.Access(httproute.User))
	// The unsubscribe link authenticates by its token, not a session.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	user.HandleFunc("GET /api/learning-email/preferences", h.handleGet)
	user.HandleFunc("PUT /api/learning-email/preferences", h.handlePut)
	delegated.HandleFunc("GET "+notificationemail.EngagementUnsubscribePath, func(w http.ResponseWriter, r *http.Request) {
		serveUnsubscribePage(w, r, engagementUnsubscribeCopy)
	})
	delegated.HandleFunc("POST "+notificationemail.EngagementUnsubscribePath, func(w http.ResponseWriter, r *http.Request) {
		serveUnsubscribe(w, r, engagementUnsubscribeCopy, h.optOutByToken)
	})
}

var engagementUnsubscribeCopy = unsubscribeCopy{
	Eyebrow:           "Optional learning emails",
	Action:            notificationemail.EngagementUnsubscribePath,
	Button:            "Stop optional learning emails",
	Assurance:         "This stops product updates and weekly progress summaries. Account, billing, and security mail is unaffected.",
	IncompleteHeading: "This email link is incomplete",
	IncompleteMessage: "Open the full link from your email.",
	ConfirmHeading:    "Stop optional learning emails?",
	ConfirmMessage:    "Product updates and progress summaries will stop. Your saved progress is unchanged.",
	FailHeading:       "We couldn't update your email settings",
	FailMessage:       "Nothing changed. Please try the link again.",
	DoneHeading:       "Optional learning emails are off",
	DoneMessage:       "You can turn them on again in your LinearBits profile.",
	Event:             "notification.learning_email.unsubscribe",
}

func (h *EngagementEmailHandler) learner(w http.ResponseWriter, r *http.Request) *identitykit.Profile {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil
	}
	return p
}

func (h *EngagementEmailHandler) handleGet(w http.ResponseWriter, r *http.Request) {
	p := h.learner(w, r)
	if p == nil {
		return
	}
	if !h.hasStore() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	out, err := h.get(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

func sameOriginEmailPreference(r *http.Request) bool {
	if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
		return false
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		if r.Header.Get("Sec-Fetch-Site") == "same-origin" {
			return true
		}
		ref := r.Header.Get("Referer")
		if ref == "" {
			return false
		}
		origin = ref
	}
	u, err := url.Parse(origin)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
		return false
	}
	// Behind the Learn hub's /api proxy r.Host is the upstream; the visitor's host
	// arrives in X-Forwarded-Host (see admin.sameOriginEngagement).
	forwarded, _, _ := strings.Cut(r.Header.Get("X-Forwarded-Host"), ",")
	if u.Host == r.Host || u.Host == strings.TrimSpace(forwarded) {
		return true
	}
	if !config.IsDevelopment() || u.User != nil {
		return false
	}
	apiHost := r.Host
	if host, _, err := net.SplitHostPort(apiHost); err == nil {
		apiHost = host
	}
	switch strings.ToLower(apiHost) {
	case "localhost", "127.0.0.1", "::1":
		return strings.EqualFold(u.Hostname(), apiHost)
	default:
		return false
	}
}

func randomEngagementToken() (string, error) {
	var bytes [32]byte
	if _, err := rand.Read(bytes[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(bytes[:]), nil
}

func (h *EngagementEmailHandler) handlePut(w http.ResponseWriter, r *http.Request) {
	p := h.learner(w, r)
	if p == nil {
		return
	}
	if !sameOriginEmailPreference(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if !h.hasStore() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	var in engagementEmailInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid email preferences")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF || in.ProductUpdates == nil || in.ProgressSummary == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid email preferences")
		return
	}
	// An empty zone keeps the one already saved; only a row created without
	// one falls back to UTC, because the column cannot be blank.
	in.Timezone = strings.TrimSpace(in.Timezone)
	if len(in.Timezone) > 64 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid timezone")
		return
	}
	if in.Timezone != "" {
		if _, err := time.LoadLocation(in.Timezone); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid timezone")
			return
		}
	}
	if *in.ProgressSummary && !h.progressAvailable {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "progress summaries unavailable")
		return
	}
	token, err := randomEngagementToken()
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	out, err := h.save(r.Context(), p.ID, *in.ProductUpdates, *in.ProgressSummary, in.Timezone, token)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

func engagementUnsubscribeURL(token string) string {
	base := strings.TrimRight(config.LoadOrigins().APIPublicURL, "/")
	if base == "" {
		return ""
	}
	return base + notificationemail.EngagementUnsubscribePath + "?token=" + url.QueryEscape(token)
}
