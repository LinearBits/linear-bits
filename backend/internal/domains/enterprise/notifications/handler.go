package notifications

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const maxNotificationBodyBytes = 16 << 10

// Handler serves /api/notifications* endpoints for signed-in members.
type Handler struct {
	store     Store
	auth      identitykit.Authenticator
	sourcesMu sync.RWMutex
	sources   map[string]extcontract.NotificationSourceSpec
}

func defaultSourceSpecs() map[string]extcontract.NotificationSourceSpec {
	return map[string]extcontract.NotificationSourceSpec{
		"learn": {
			Module: "learn",
			Label:  "Learn",
			Events: []extcontract.NotificationEventSpec{
				{
					Event:          "course.completed",
					Label:          "Course completions & credentials",
					Description:    "Learn milestones and earned credentials",
					DefaultEnabled: true,
				},
			},
		},
		"erp": {
			Module: "erp",
			Label:  "ERP",
			Events: []extcontract.NotificationEventSpec{
				{
					Event:          "erp.activity",
					Label:          "ERP workspace activity",
					Description:    "Approvals, hiring updates, and workspace alerts",
					DefaultEnabled: true,
				},
			},
		},
		"jobs":     {Module: "jobs", Label: "Jobs"},
		"bookings": {Module: "bookings", Label: "Bookings", Events: []extcontract.NotificationEventSpec{{Event: "booking.changed", Label: "Scheduled meetings & interviews", Description: "Confirmations, reschedules, and cancellations", DefaultEnabled: true}}},
		"support":  {Module: "support", Label: "Support", Events: []extcontract.NotificationEventSpec{{Event: "ticket.replied", Label: "Support & feedback replies", Description: "Operator responses to tickets you reported", DefaultEnabled: true}}},
		"billing":  {Module: "billing", Label: "Billing"},
		"collab":   {Module: "collab", Label: "Collab"},
		"system":   {Module: "system", Label: "System"},
	}
}

func NewHandler(store Store, auth identitykit.Authenticator) *Handler {
	return &Handler{
		store:   store,
		auth:    auth,
		sources: defaultSourceSpecs(),
	}
}

// RegisterSource dynamically registers a module's notification filter and preference events.
func (h *Handler) RegisterSource(spec extcontract.NotificationSourceSpec) {
	if h == nil {
		return
	}
	id := strings.ToLower(strings.TrimSpace(spec.Module))
	if !IsValidSourceModule(id) {
		return
	}
	label := strings.TrimSpace(spec.Label)
	if label == "" {
		label = id
	}
	h.sourcesMu.Lock()
	defer h.sourcesMu.Unlock()
	if h.sources == nil {
		h.sources = defaultSourceSpecs()
	}
	h.sources[id] = extcontract.NotificationSourceSpec{
		Module: id,
		Label:  label,
		Events: append([]extcontract.NotificationEventSpec(nil), spec.Events...),
	}
}

// safeActionURL permits only same-origin relative paths (rejecting scheme-
// relative //...) or https URLs without embedded credentials/control bytes.
func safeActionURL(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	for _, r := range s {
		if r < 0x20 || r == 0x7f {
			return ""
		}
	}
	if strings.HasPrefix(s, "/") && !strings.HasPrefix(s, "//") && !strings.HasPrefix(s, `/\`) {
		return s
	}
	u, err := url.Parse(s)
	if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil {
		return ""
	}
	return u.String()
}

// Notify implements extcontract.Notifier so extension and platform modules can emit notifications.
func (h *Handler) Notify(ctx context.Context, input extcontract.NotificationInput) error {
	if h == nil || h.store == nil {
		return nil
	}
	_, _, err := h.store.Create(ctx, CreateInput{
		ProfileID:    input.ProfileID,
		SourceModule: input.SourceModule,
		EventType:    input.EventType,
		DedupeKey:    input.DedupeKey,
		Title:        input.Title,
		Message:      input.Message,
		Type:         input.Type,
		Priority:     input.Priority,
		ActionURL:    safeActionURL(input.ActionURL),
		EntityType:   input.EntityType,
		EntityID:     input.EntityID,
		EntityName:   input.EntityName,
		Metadata:     input.Metadata,
	})
	return err
}

func (h *Handler) Register(mux httproute.Router) {
	if h == nil || mux == nil {
		return
	}
	user := httproute.With(mux, httproute.Access(httproute.User))
	user.HandleFunc("GET /api/notifications", h.handleList)
	user.HandleFunc("GET /api/notifications/sources", h.handleListSources)
	user.HandleFunc("POST /api/notifications/{id}/read", h.handleMarkRead)
	user.HandleFunc("POST /api/notifications/read-all", h.handleMarkAllRead)
	user.HandleFunc("GET /api/notifications/preferences", h.handleListPreferences)
	user.HandleFunc("PUT /api/notifications/preferences", h.handleUpsertPreferences)
}

func (h *Handler) handleListSources(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.signedIn(w, r); !ok {
		return
	}
	h.sourcesMu.RLock()
	specs := make([]extcontract.NotificationSourceSpec, 0, len(h.sources))
	for _, spec := range h.sources {
		specs = append(specs, spec)
	}
	h.sourcesMu.RUnlock()

	sort.Slice(specs, func(i, j int) bool {
		return specs[i].Label < specs[j].Label
	})
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, notificationSourcesResponse{Sources: specs})
}

func (h *Handler) signedIn(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil || h.store == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	return p, true
}

func (h *Handler) handleList(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	q := r.URL.Query()
	source := strings.ToLower(strings.TrimSpace(q.Get("source_module")))
	if source == "all" {
		source = ""
	}
	if source != "" && !IsValidSourceModule(source) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid source_module")
		return
	}
	scope := strings.ToLower(strings.TrimSpace(q.Get("scope")))
	if scope == "all" {
		scope = ""
	}
	if scope != "" && scope != "erp" && scope != "jobs" && scope != "learn" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid scope")
		return
	}
	if raw := strings.TrimSpace(q.Get("count_only")); strings.EqualFold(raw, "true") || raw == "1" {
		unread, err := h.store.CountUnread(r.Context(), p.ID, source, scope)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not load notifications")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		httputil.WriteJSON(w, http.StatusOK, unreadCountResponse{UnreadCount: unread})
		return
	}
	unreadOnly := strings.EqualFold(strings.TrimSpace(q.Get("unread_only")), "true") || q.Get("unread_only") == "1"
	limit := 30
	if raw := strings.TrimSpace(q.Get("limit")); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			limit = n
		}
	}
	if limit > 100 {
		limit = 100
	}
	offset := 0
	if raw := strings.TrimSpace(q.Get("offset")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 0 {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid offset")
			return
		}
		if n > maxNotificationOffset {
			httputil.WriteErr(w, http.StatusBadRequest, "offset exceeds maximum of 10000")
			return
		}
		offset = n
	}

	res, err := h.store.List(r.Context(), p.ID, ListFilter{
		SourceModule: source,
		Scope:        scope,
		UnreadOnly:   unreadOnly,
		Limit:        limit,
		Offset:       offset,
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not load notifications")
		return
	}
	if res.Notifications == nil {
		res.Notifications = []Notification{}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, res)
}

func (h *Handler) handleMarkRead(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" || len(id) > 128 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid notification id")
		return
	}
	found, unread, err := h.store.MarkRead(r.Context(), p.ID, id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not mark notification read")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "notification not found")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, markReadResponse{
		OK:          true,
		UnreadCount: unread,
	})
}

func (h *Handler) handleMarkAllRead(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	var body struct {
		SourceModule string `json:"sourceModule"`
	}
	if r.Body != nil {
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxNotificationBodyBytes)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
			return
		}
	}
	source := strings.ToLower(strings.TrimSpace(body.SourceModule))
	if source == "all" {
		source = ""
	}
	if source != "" && !IsValidSourceModule(source) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid sourceModule")
		return
	}
	updated, unread, err := h.store.MarkAllRead(r.Context(), p.ID, source)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not mark notifications read")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, markAllReadResponse{
		OK:          true,
		Updated:     updated,
		UnreadCount: unread,
	})
}

func (h *Handler) handleListPreferences(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	prefs, err := h.store.ListPreferences(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not load notification preferences")
		return
	}
	if prefs == nil {
		prefs = []Preference{}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, preferencesResponse{Preferences: prefs})
}

func (h *Handler) handleUpsertPreferences(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	var body struct {
		Preferences []Preference `json:"preferences"`
		// Also support single-object payload for ergonomics.
		Workspace string `json:"workspace"`
		Event     string `json:"event"`
		Channel   string `json:"channel"`
		Cadence   string `json:"cadence"`
		Enabled   *bool  `json:"enabled"`
		Timezone  string `json:"timezone"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxNotificationBodyBytes)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	items := body.Preferences
	if len(items) == 0 && strings.TrimSpace(body.Event) != "" {
		enabled := true
		if body.Enabled != nil {
			enabled = *body.Enabled
		}
		items = []Preference{{
			Workspace: body.Workspace,
			Event:     body.Event,
			Channel:   body.Channel,
			Cadence:   body.Cadence,
			Enabled:   enabled,
			Timezone:  body.Timezone,
		}}
	}
	if len(items) == 0 || len(items) > 50 {
		httputil.WriteErr(w, http.StatusBadRequest, "provide between 1 and 50 preference items")
		return
	}

	// Validate the whole batch before the first write: a rejected request must
	// not leave its earlier items saved.
	for i, item := range items {
		prepared, err := preparePreference(item)
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		items[i] = prepared
	}
	saved, err := h.store.UpsertPreferences(r.Context(), p.ID, items)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save notification preferences")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, preferencesResponse{Preferences: saved})
}

type notificationSourcesResponse struct {
	Sources []extcontract.NotificationSourceSpec `json:"sources"`
}

type markReadResponse struct {
	OK          bool `json:"ok"`
	UnreadCount int  `json:"unreadCount"`
}

type markAllReadResponse struct {
	OK          bool `json:"ok"`
	Updated     int  `json:"updated"`
	UnreadCount int  `json:"unreadCount"`
}

type preferencesResponse struct {
	Preferences []Preference `json:"preferences"`
}
