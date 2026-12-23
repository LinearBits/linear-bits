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

	triageTable, err := h.firstExistingTable(ctx, "public.client_error_triage")
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error list failed")
		return
	}
	// Without the triage table every group is open: the open inbox is the
	// whole window and the other statuses are empty.
	triageJoin := "left join (select null::text as fingerprint, 'open'::text as status, ''::text as note where false) t on t.fingerprint = g.fingerprint"
	if triageTable != "" {
		triageJoin = "left join public.client_error_triage t on t.fingerprint = g.fingerprint"
	}
	statusWhere := "where true"
	if status != "all" {
		statusWhere = "where coalesce(t.status, 'open') = '" + status + "'"
	}
	source := r.URL.Query().Get("source")
	switch source {
	case "", "all":
	case "backend":
		statusWhere += " and g.app = 'backend'"
	case "browser":
		statusWhere += " and g.app <> 'backend'"
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "source must be browser, backend, or all")
		return
	}
	search := strings.TrimSpace(r.URL.Query().Get("q"))
	if len(search) > 200 {
		httputil.WriteErr(w, http.StatusBadRequest, "search too long")
		return
	}
	statusWhere += ` and ($1 = '' or concat_ws(' ',g.name,g.message,g.where_at,g.release_id) ilike $2 escape '\')`
	grouped := clientErrorGroupedCTE(window)
	listSQL := clientErrorListSQL(grouped, triageJoin, statusWhere)

	rows, err := h.db.Pool().Query(ctx, listSQL, search, likeContains(search), end-start, start)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error list failed")
		return
	}
	defer rows.Close()

	var total int
	groups := make([]clientErrorGroup, 0, end-start)
	for rows.Next() {
		var g clientErrorGroup
		var rowTotal int
		if err := rows.Scan(
			&g.Fingerprint, &g.Count, &g.AffectedUsers, &g.FirstSeen, &g.LastSeen,
			&g.Name, &g.Message, &g.Where, &g.App, &g.Release, &g.Status, &g.Note, &rowTotal,
		); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error list failed")
			return
		}
		total = rowTotal
		groups = append(groups, g)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error list failed")
		return
	}
	// Only fall back to a count query when a non-zero offset lands past the
	// last page so the caller still receives an accurate total.
	if len(groups) == 0 && start > 0 {
		if err := h.db.Pool().QueryRow(ctx, grouped+`
select count(*)::int from g `+triageJoin+` `+statusWhere, search, likeContains(search)).Scan(&total); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error count failed")
			return
		}
	}
	w.Header().Set("X-Total-Count", strconv.Itoa(total))
	httputil.WriteJSON(w, http.StatusOK, clientErrorGroupsResponse{Rows: groups, Total: total})
}

func clientErrorGroupedCTE(window string) string {
	return `
with windowed as (
  select fingerprint, profile_id, received_at, id, name, message, where_at, app, release_id
  from public.client_error_reports
  where received_at > now() - interval '` + window + `'
),
counts as (
  select
    fingerprint,
    count(*)::int as n,
    count(distinct profile_id)::int as affected,
    min(received_at) as first_seen,
    max(received_at) as last_seen
  from windowed
  group by fingerprint
),
latest as (
  select distinct on (fingerprint)
    fingerprint, name, message, where_at, app, release_id
  from windowed
  order by fingerprint, received_at desc, id desc
),
g as (
  select c.fingerprint, c.n, c.affected, c.first_seen, c.last_seen,
         l.name, l.message, l.where_at, l.app, l.release_id
  from counts c
  join latest l on l.fingerprint = c.fingerprint
)`
}

func clientErrorListSQL(grouped, triageJoin, statusWhere string) string {
	return grouped + `
select g.fingerprint, g.n, g.affected, g.first_seen, g.last_seen, g.name, g.message, g.where_at, g.app, g.release_id,
       coalesce(t.status, 'open'), coalesce(t.note, ''), count(*) over ()::int
from g ` + triageJoin + ` ` + statusWhere + `
order by g.last_seen desc, g.fingerprint
limit $3 offset $4`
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

	rows, err := h.db.Pool().Query(r.Context(), `
select id::text, profile_id::text, name, message, stack, where_at, url,
       release_id, app, tags, extra, user_agent, occurred_at, received_at
from public.client_error_reports
where fingerprint = $1 and received_at > now() - interval '`+window+`'
order by received_at desc, id desc
limit $2 offset $3`, fingerprint, end-start, start)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error detail failed")
		return
	}
	defer rows.Close()

	reports := make([]clientErrorReport, 0, end-start)
	for rows.Next() {
		var rep clientErrorReport
		var tags, extra []byte
		if err := rows.Scan(
			&rep.ID, &rep.ProfileID, &rep.Name, &rep.Message, &rep.Stack, &rep.Where,
			&rep.URL, &rep.Release, &rep.App, &tags, &extra, &rep.UserAgent,
			&rep.OccurredAt, &rep.ReceivedAt,
		); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error detail failed")
			return
		}
		rep.Tags = json.RawMessage(tags)
		rep.Extra = json.RawMessage(extra)
		reports = append(reports, rep)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error detail failed")
		return
	}
	rows.Close()
	symbolicator := h.newErrorStackSymbolicator(r)
	for i := range reports {
		reports[i].SymbolicatedStack = symbolicator.symbolicate(reports[i].Release, reports[i].Stack)
	}
	triage, err := h.clientErrorTriage(r.Context(), fingerprint)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "client error detail failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, clientErrorReportsResponse{Rows: reports, Triage: triage})
}
