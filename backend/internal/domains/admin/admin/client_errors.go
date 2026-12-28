package admin

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Client-error triage: the read side of the crash-beacon table. The beacon
// (POST /api/client-errors) is public and write-only; these two routes are the
// only read path, so crashes are visible without a psql session. client_ip is
// deliberately never returned — triage needs the crash, not the visitor.

func (h *Handler) registerClientErrorRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/error-reporting/access", func(w http.ResponseWriter, r *http.Request) {
		if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageSiteConfig); ok {
			w.WriteHeader(http.StatusNoContent)
		}
	})
	mux.HandleFunc("POST /api/admin/error-source-maps/{release}/{asset}", h.handleUploadErrorSourceMap)
	mux.HandleFunc("GET /api/admin/client-errors", h.handleListClientErrors)
	mux.HandleFunc("GET /api/admin/client-errors/{fingerprint}", h.handleClientErrorDetail)
	mux.HandleFunc("POST /api/admin/client-errors/{fingerprint}/triage", h.handleTriageClientError)
}

// clientErrorWindows maps the ?window= values to intervals. The window is
// interpolated into SQL, so it must come from this map, never from the client.
var clientErrorWindows = map[string]string{
	"1h":  "1 hour",
	"6h":  "6 hours",
	"24h": "24 hours",
	"7d":  "7 days",
}

func clientErrorWindow(r *http.Request) string {
	if iv, ok := clientErrorWindows[strings.TrimSpace(r.URL.Query().Get("window"))]; ok {
		return iv
	}
	return clientErrorWindows["7d"]
}

type clientErrorGroup struct {
	Fingerprint   string    `json:"fingerprint"`
	Count         int       `json:"count"`
	AffectedUsers int       `json:"affectedUsers"`
	FirstSeen     time.Time `json:"firstSeen"`
	LastSeen      time.Time `json:"lastSeen"`
	Name          string    `json:"name"`
	Message       string    `json:"message"`
	Where         string    `json:"where"`
	App           string    `json:"app"`
	Release       string    `json:"release"`
	// Status and Note come from client_error_triage; a group with no row (or
	// a database without the table yet) reads as open with an empty note.
	Status string `json:"status"`
	Note   string `json:"note"`
}

// clientErrorTriageFilter reads ?status=, defaulting to the open inbox.
// "all" keeps every group. The value is interpolated only after this map
// vouches for it.
var clientErrorTriageStatuses = map[string]bool{"open": true, "resolved": true, "muted": true}

func clientErrorTriageFilter(r *http.Request) (string, bool) {
	s := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("status")))
	switch {
	case s == "":
		return "open", true
	case s == "all":
		return "all", true
	case clientErrorTriageStatuses[s]:
		return s, true
	}
	return "", false
}

func (h *Handler) handleListClientErrors(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageSiteConfig); !ok {
		return
	}
	status, ok := clientErrorTriageFilter(r)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "status must be open, resolved, muted, or all")
		return
	}
	start, end := parsePagination(r)
	window := clientErrorWindow(r)
	ctx := r.Context()

	source := r.URL.Query().Get("source")
	switch source {
	case "", "all", "backend", "browser":
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "source must be browser, backend, or all")
		return
	}
	search := strings.TrimSpace(r.URL.Query().Get("q"))
	if len(search) > 200 {
		httputil.WriteErr(w, http.StatusBadRequest, "search too long")
		return
	}
	groups, total, err := h.listClientErrorGroups(ctx, window, status, source, search, start, end)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "client error list failed")
		return
	}
	w.Header().Set("X-Total-Count", strconv.Itoa(total))
	httputil.WriteJSON(w, http.StatusOK, clientErrorGroupsResponse{Rows: groups, Total: total})
}

type clientErrorReport struct {
	ID                string          `json:"id"`
	ProfileID         *string         `json:"profileId"`
	Name              string          `json:"name"`
	Message           string          `json:"message"`
	Stack             string          `json:"stack"`
	SymbolicatedStack string          `json:"symbolicatedStack,omitempty"`
	Where             string          `json:"where"`
	URL               string          `json:"url"`
	Release           string          `json:"release"`
	App               string          `json:"app"`
	Tags              json.RawMessage `json:"tags"`
	Extra             json.RawMessage `json:"extra"`
	UserAgent         string          `json:"userAgent"`
	OccurredAt        *time.Time      `json:"occurredAt"`
	ReceivedAt        time.Time       `json:"receivedAt"`
}

func (h *Handler) handleClientErrorDetail(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageSiteConfig); !ok {
		return
	}
	fingerprint := strings.TrimSpace(r.PathValue("fingerprint"))
	if fingerprint == "" || len(fingerprint) > 64 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid fingerprint")
		return
	}
	start, end := parsePagination(r)
	window := clientErrorWindow(r)

	reports, err := h.listClientErrorReports(r.Context(), fingerprint, window, start, end)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "client error detail failed")
		return
	}
	symbolicator := h.newErrorStackSymbolicator(r)
	for i := range reports {
		reports[i].SymbolicatedStack = symbolicator.symbolicate(reports[i].Release, reports[i].Stack)
	}
	triage, err := h.clientErrorTriage(r.Context(), fingerprint)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "client error detail failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, clientErrorReportsResponse{Rows: reports, Triage: triage})
}
