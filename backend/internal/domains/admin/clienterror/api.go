package clienterror

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// Authenticator resolves the (optional) signed-in reporter.
type Authenticator = identitykit.Authenticator

// Store is the persistence surface the handler needs. *Repository implements
// it; the seam keeps handler tests free of a live Postgres.
type Store interface {
	Create(ctx context.Context, report Report, profileID *string, userAgent, ip string) error
}

// Handler serves the public crash-beacon endpoint.
type Handler struct {
	repo Store
	auth Authenticator
}

func NewHandler(repo Store, auth Authenticator) *Handler {
	return &Handler{repo: repo, auth: auth}
}

func (h *Handler) Register(mux httproute.Router) {
	// A crash beacon is accepted from anyone; the session only attributes it (reporter).
	httproute.With(mux, httproute.Access(httproute.Delegated)).HandleFunc("POST /api/client-errors", h.handleReport)
}

// reporter resolves the signed-in profile without requiring one. An expired or
// malformed session must not stop an anonymous visitor's crash from landing.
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

func (h *Handler) handleReport(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBytes)
	var in ReportInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "report too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}

	if strings.EqualFold(strings.TrimSpace(in.App), "backend") {
		in.App = "learn"
	}
	report, err := normalize(in, time.Now().UTC())
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}

	var profileID *string
	if p := h.reporter(r); p != nil {
		id := p.ID
		profileID = &id
	}

	// Everything past this point answers 202. A crash beacon has no retry and no
	// user waiting on it, so a storage outage must not turn crash reporting into
	// a second source of 5xx traffic — it is logged and swallowed instead.
	if h.repo == nil {
		telemetry.Failure(r.Context(), "client_error.dropped", nil, "reason", "no store")
		httputil.WriteJSON(w, http.StatusAccepted, map[string]bool{"ok": false})
		return
	}
	// The browser can disconnect before its one crash-report insert finishes.
	storeCtx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 3*time.Second)
	defer cancel()
	// clientip falls back to RemoteAddr verbatim, so clamp it too: every column
	// in this table is length-checked and a failed check costs us the report.
	if err := h.repo.Create(
		storeCtx, report, profileID,
		clean(r.UserAgent(), maxUserAgentLen), clean(clientip.From(r), maxClientIPLen),
	); err != nil {
		telemetry.Failure(storeCtx, "client_error.dropped", err,
			"fingerprint", report.Fingerprint, "where", report.Where)
		httputil.WriteJSON(w, http.StatusAccepted, map[string]bool{"ok": false})
		return
	}

	telemetry.Event(storeCtx, "client_error.captured",
		"fingerprint", report.Fingerprint, "where", report.Where,
		"name", report.Name, "release", report.Release,
		"app", report.App, "signedIn", profileID != nil)

	httputil.WriteJSON(w, http.StatusAccepted, map[string]bool{"ok": true})
}
