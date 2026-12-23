// Package ext_study_journal implements the Study Journal full-stack extension
// module (/api/ext/study-journal/*), isolated from host internal packages via
// github.com/LinearBits/linear-bits/shared/extcontract.
package ext_study_journal

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/extkit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	FeatureFlagKey    = "ext_study_journal_enabled"
	maxRequestBytes   = 64 << 10
	maxTakeawayChars  = 4000
	maxInvariantChars = 2000
	maxLanguageChars  = 48
)

var itemIDPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$`)

// SessionAuth is the minimal viewer resolver required by Study Journal routes.
type SessionAuth = extcontract.SessionAuth

// FeatureGateFn checks whether a site feature flag is enabled.
type FeatureGateFn = extcontract.FeatureGateFn

// Handler serves /api/ext/study-journal/* and background lifecycle hooks.
type Handler struct {
	store       Store
	auth        SessionAuth
	gate        FeatureGateFn
	notifierMu  sync.RWMutex
	notifier    extcontract.Notifier
	workerTicks atomic.Int64
	verifiedBus atomic.Int64
}

func (h *Handler) kit() extkit.HandlerKit {
	return extkit.HandlerKit{
		Module:  "study-journal",
		FlagKey: FeatureFlagKey,
		Auth:    h.auth,
		Gate:    h.gate,
	}
}

// NewHandler constructs a Study Journal Handler. When store is nil, an
// in-memory store is used so unit tests and database-less local runs work.
func NewHandler(store Store, auth SessionAuth, events extcontract.LearningEventSubscriber, gate FeatureGateFn) *Handler {
	if store == nil {
		store = NewMemoryStore()
	}
	h := &Handler{
		store: store,
		auth:  auth,
		gate:  gate,
	}
	if events != nil {
		events.SubscribeProblemVerified(h.Name(), h.onProblemVerified)
		events.SubscribeLessonCompleted(h.Name(), h.onLessonCompleted)
	}
	return h
}

// Name satisfies app.Module.
func (*Handler) Name() string { return "study-journal" }

// NotificationSpec satisfies app.NotifyModule.
func (*Handler) NotificationSpec() extcontract.NotificationSourceSpec {
	return extcontract.NotificationSourceSpec{
		Module: "study-journal",
		Label:  "Study Journal",
		Events: []extcontract.NotificationEventSpec{
			{
				Event:          "journal_reminder",
				Label:          "Study Journal invariant reminders",
				Description:    "Helpful nudges to capture your problem invariant after verified solves.",
				DefaultEnabled: true,
			},
		},
	}
}

// SetNotifier satisfies app.NotifyModule.
func (h *Handler) SetNotifier(notifier extcontract.Notifier) {
	if h == nil {
		return
	}
	h.notifierMu.Lock()
	h.notifier = notifier
	h.notifierMu.Unlock()
}

type searchCapableStore interface {
	SearchEntries(ctx context.Context, profileID string, query string, limit int) ([]Entry, error)
}

// Search satisfies app.SearchableModule for unified /api/search integration.
func (h *Handler) Search(ctx context.Context, viewerID, query string, limit int) ([]extcontract.SearchHit, error) {
	if h == nil || h.store == nil || strings.TrimSpace(viewerID) == "" || strings.TrimSpace(query) == "" {
		return nil, nil
	}
	searcher, ok := h.store.(searchCapableStore)
	if !ok {
		return nil, nil
	}
	entries, err := searcher.SearchEntries(ctx, viewerID, query, limit)
	if err != nil {
		return nil, err
	}
	hits := make([]extcontract.SearchHit, 0, len(entries))
	for _, entry := range entries {
		title := entry.ItemID
		if title == "" {
			title = "Study Journal Note"
		}
		subtitle := strings.TrimSpace(entry.Takeaway)
		if subtitle == "" {
			subtitle = strings.TrimSpace(entry.InvariantNote)
		}
		hits = append(hits, extcontract.SearchHit{
			Kind:     "journal_entry",
			Category: "study-journal",
			ID:       entry.ItemID,
			Title:    "Journal: " + title,
			Subtitle: subtitle,
			URL:      "/ext/study-journal?item=" + url.QueryEscape(entry.ItemID),
			Score:    0.85,
		})
	}
	return hits, nil
}

// CheckHealth satisfies app.HealthModule (mounted at GET /api/ext/study-journal/_health).
func (h *Handler) CheckHealth(ctx context.Context) error {
	if h == nil || h.store == nil {
		return errors.New("study-journal store not initialized")
	}
	return h.store.Ping(ctx)
}

// StartWorkers satisfies app.WorkerSource. The tick-only housekeeping loop is a
// contract reference demonstration (incrementing workerTicks for diagnostics).
func (h *Handler) StartWorkers(ctx context.Context, run func(name string, fn func(ctx context.Context))) {
	run("housekeeping", func(workerCtx context.Context) {
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()
		h.workerTicks.Add(1)
		for {
			select {
			case <-workerCtx.Done():
				return
			case <-ticker.C:
				h.workerTicks.Add(1)
			}
		}
	})
}

// WorkerTicks reports housekeeping iterations for tests and diagnostics.
func (h *Handler) WorkerTicks() int64 { return h.workerTicks.Load() }

// Register mounts Study Journal routes on mux.
func (h *Handler) Register(mux *http.ServeMux) {
	kit := h.kit()
	mux.HandleFunc("GET /api/ext/study-journal/entries", kit.ViewerRoute(h.handleList))
	mux.HandleFunc("PUT /api/ext/study-journal/entries/{itemId}", kit.ViewerRoute(h.handleUpsert))
	mux.HandleFunc("DELETE /api/ext/study-journal/entries/{itemId}", kit.ViewerRoute(h.handleDelete))
}

func validItemID(id string) bool {
	return itemIDPattern.MatchString(id) && id != "." && id != ".."
}

func (h *Handler) handleList(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer) {
	itemID := strings.TrimSpace(r.URL.Query().Get("itemId"))
	if itemID != "" && !validItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	entries, err := h.store.List(r.Context(), viewer.ID, itemID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not list journal entries")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"entries": entries})
}

func (h *Handler) handleUpsert(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer) {
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	if !validItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBytes))
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "entry payload too large")
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest, "could not read body")
		return
	}
	var body struct {
		Takeaway      string `json:"takeaway"`
		InvariantNote string `json:"invariantNote"`
		Language      string `json:"language"`
	}
	if err := json.Unmarshal(raw, &body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	takeaway := strings.TrimSpace(body.Takeaway)
	invariant := strings.TrimSpace(body.InvariantNote)
	language := strings.TrimSpace(body.Language)
	if takeaway == "" || utf8.RuneCountInString(takeaway) > maxTakeawayChars {
		httputil.WriteErr(w, http.StatusBadRequest, "takeaway must be 1-4000 characters")
		return
	}
	if utf8.RuneCountInString(invariant) > maxInvariantChars {
		httputil.WriteErr(w, http.StatusBadRequest, "invariantNote must be at most 2000 characters")
		return
	}
	if utf8.RuneCountInString(language) > maxLanguageChars {
		httputil.WriteErr(w, http.StatusBadRequest, "language must be at most 48 characters")
		return
	}
	// Postgres text cannot hold a NUL; the insert failed and answered 500.
	if strings.ContainsRune(takeaway+invariant+language, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "entry text must not contain NUL characters")
		return
	}

	entry, err := h.store.Upsert(r.Context(), viewer.ID, UpsertInput{
		ItemID:        itemID,
		Language:      language,
		Takeaway:      takeaway,
		InvariantNote: invariant,
	})
	if errors.Is(err, ErrEntryLimit) {
		httputil.WriteErr(w, http.StatusConflict, "journal entry limit reached")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save journal entry")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"entry": entry})
}

func (h *Handler) handleDelete(w http.ResponseWriter, r *http.Request, viewer extcontract.Viewer) {
	itemID := strings.TrimSpace(r.PathValue("itemId"))
	if !validItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid itemId")
		return
	}
	err := h.store.Delete(r.Context(), viewer.ID, itemID)
	if errors.Is(err, ErrNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "entry not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not delete journal entry")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) onProblemVerified(ctx context.Context, e extcontract.ProblemVerifiedEvent) {
	if e.ProfileID == "" || e.ProblemID == "" {
		return
	}
	if h.gate != nil && !h.gate(ctx, FeatureFlagKey) {
		return
	}
	h.verifiedBus.Add(1)
	if err := h.store.IncrementVerifiedSolve(ctx, e.ProfileID, e.ProblemID, e.Language); err != nil {
		slog.Warn("study-journal: failed to increment verified solve", "problem", e.ProblemID, "error", err)
	}
	h.notifierMu.RLock()
	notifier := h.notifier
	h.notifierMu.RUnlock()
	if notifier != nil && validItemID(e.ProblemID) {
		if existing, err := h.store.List(ctx, e.ProfileID, e.ProblemID); err == nil && len(existing) == 0 {
			if err := notifier.Notify(ctx, extcontract.NotificationInput{
				ProfileID:    e.ProfileID,
				SourceModule: "study-journal",
				EventType:    "journal_reminder",
				DedupeKey:    "study-journal:reminder:" + e.ProfileID + ":" + e.ProblemID,
				Title:        "Capture your invariant for " + e.ProblemID,
				Message:      "Solid solve! Save a 1-line takeaway in Study Journal so it sticks.",
				Type:         "info",
				ActionURL:    "/ext/study-journal?item=" + url.QueryEscape(e.ProblemID),
				EntityType:   "problem",
				EntityID:     e.ProblemID,
			}); err != nil {
				slog.Warn("study-journal: failed to send reminder notification", "problem", e.ProblemID, "error", err)
			}
		}
	}
}

func (h *Handler) onLessonCompleted(ctx context.Context, e extcontract.LessonCompletedEvent) {
	if e.ProfileID == "" || e.LessonID == "" {
		return
	}
	if h.gate != nil && !h.gate(ctx, FeatureFlagKey) {
		return
	}
	if err := h.store.IncrementVerifiedSolve(ctx, e.ProfileID, e.LessonID, ""); err != nil {
		slog.Warn("study-journal: failed to increment lesson completion", "lesson", e.LessonID, "error", err)
	}
}
