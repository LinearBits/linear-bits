package learning

import (
	"context"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// MistakeEntry represents a persisted problem, mock interview, or Pattern Quest
// mistake entry stored for spaced review (#13).
type MistakeEntry struct {
	ID            string     `json:"id"`
	SourceKind    string     `json:"sourceKind"`
	ItemID        string     `json:"itemId"`
	Title         string     `json:"title"`
	Topic         string     `json:"topic"`
	RootCause     string     `json:"rootCause"`
	PromptExcerpt string     `json:"promptExcerpt"`
	Takeaway      string     `json:"takeaway"`
	Confidence    int        `json:"confidence"`
	NextReviewAt  time.Time  `json:"nextReviewAt"`
	ReviewCount   int        `json:"reviewCount"`
	ResolvedAt    *time.Time `json:"resolvedAt,omitempty"`
	CreatedAt     time.Time  `json:"createdAt"`
	UpdatedAt     time.Time  `json:"updatedAt"`
}

type MistakeEntryInput struct {
	SourceKind    string
	ItemID        string
	Title         string
	Topic         string
	RootCause     string
	PromptExcerpt string
	Takeaway      string
	Confidence    int
}

type MistakeJournalStore interface {
	ListMistakeEntries(ctx context.Context, profileID string, includeResolved bool, limit int) ([]MistakeEntry, error)
	CreateMistakeEntry(ctx context.Context, profileID string, in MistakeEntryInput, now time.Time) (MistakeEntry, error)
	UpdateMistakeEntry(ctx context.Context, profileID, id string, takeaway, rootCause *string, confidence *int, advanceReview, resolve, reopen bool, now time.Time) (*MistakeEntry, error)
	DeleteMistakeEntry(ctx context.Context, profileID, id string) (bool, error)
}

var validMistakeSources = map[string]bool{
	"problem": true, "mock_interview": true, "pattern_quest": true, "quiz": true,
}

var validMistakeRootCauses = map[string]bool{
	"edge_case": true, "complexity": true, "logic_bug": true, "pattern_mismatch": true,
	"communication": true, "star_framing": true, "other": true,
}

// nextReviewDelayDays computes deterministic spaced-repetition spacing in days.
func nextReviewDelayDays(confidence, reviewCount int) int {
	if confidence <= 1 {
		return 1
	}
	if confidence == 2 {
		if reviewCount == 0 {
			return 1
		}
		return 2
	}
	if confidence == 3 {
		return min(14, 2+reviewCount*3)
	}
	if confidence == 4 {
		return min(21, 4+reviewCount*4)
	}
	return min(30, 7+reviewCount*7)
}

func (h *Handler) mistakeJournalStore(w http.ResponseWriter) (MistakeJournalStore, bool) {
	if s, ok := h.repo.(MistakeJournalStore); ok {
		return s, true
	}
	httputil.WriteErr(w, http.StatusServiceUnavailable, "mistake journal unavailable")
	return nil, false
}

// clampRuneString trims and clips caller text for a text column, dropping NUL,
// which Postgres refuses (22021): a pasted NUL in a title was a 500.
func clampRuneString(raw string, maxRunes int) string {
	trimmed := strings.TrimSpace(pgtext.Text(raw))
	if utf8.RuneCountInString(trimmed) <= maxRunes {
		return trimmed
	}
	return string([]rune(trimmed)[:maxRunes])
}

func (h *Handler) handleListMistakeJournal(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.mistakeJournalStore(w)
	if !ok {
		return
	}
	includeResolved := r.URL.Query().Get("resolved") == "1" || r.URL.Query().Get("includeResolved") == "true"
	limit := 100
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 && n <= 200 {
			limit = n
		}
	}
	items, err := store.ListMistakeEntries(r.Context(), p.ID, includeResolved, limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "mistake journal query failed")
		return
	}
	now := time.Now().UTC()
	dueCount := 0
	for _, item := range items {
		if item.ResolvedAt == nil && !item.NextReviewAt.After(now) {
			dueCount++
		}
	}
	httputil.WriteJSON(w, http.StatusOK, mistakeJournalListResponse{
		Entries:  items,
		DueCount: dueCount,
	})
}

func (h *Handler) handleCreateMistakeJournal(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.mistakeJournalStore(w)
	if !ok {
		return
	}
	var body struct {
		SourceKind    string `json:"sourceKind"`
		ItemID        string `json:"itemId"`
		Title         string `json:"title"`
		Topic         string `json:"topic"`
		RootCause     string `json:"rootCause"`
		PromptExcerpt string `json:"promptExcerpt"`
		Takeaway      string `json:"takeaway"`
		Confidence    int    `json:"confidence"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 32<<10)
	if !decode(w, r, &body) {
		return
	}
	title := clampRuneString(body.Title, 160)
	if title == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "title is required")
		return
	}
	source := strings.TrimSpace(strings.ToLower(body.SourceKind))
	if !validMistakeSources[source] {
		source = "problem"
	}
	cause := strings.TrimSpace(strings.ToLower(body.RootCause))
	if !validMistakeRootCauses[cause] {
		cause = "other"
	}
	conf := body.Confidence
	if conf < 1 || conf > 5 {
		conf = 2
	}
	entry, err := store.CreateMistakeEntry(r.Context(), p.ID, MistakeEntryInput{
		SourceKind:    source,
		ItemID:        clampRuneString(body.ItemID, 120),
		Title:         title,
		Topic:         clampRuneString(body.Topic, 100),
		RootCause:     cause,
		PromptExcerpt: clampRuneString(body.PromptExcerpt, 2000),
		Takeaway:      clampRuneString(body.Takeaway, 2000),
		Confidence:    conf,
	}, time.Now().UTC())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create mistake entry")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, mistakeEntryResponse{Entry: entry})
}

func (h *Handler) handleUpdateMistakeJournal(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.mistakeJournalStore(w)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	var body struct {
		Takeaway      *string `json:"takeaway"`
		RootCause     *string `json:"rootCause"`
		Confidence    *int    `json:"confidence"`
		AdvanceReview bool    `json:"advanceReview"`
		Resolve       bool    `json:"resolve"`
		Reopen        bool    `json:"reopen"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if !decode(w, r, &body) {
		return
	}
	if body.Takeaway != nil {
		t := clampRuneString(*body.Takeaway, 2000)
		body.Takeaway = &t
	}
	if body.RootCause != nil {
		c := strings.TrimSpace(strings.ToLower(*body.RootCause))
		if !validMistakeRootCauses[c] {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid rootCause")
			return
		}
		body.RootCause = &c
	}
	if body.Confidence != nil && (*body.Confidence < 1 || *body.Confidence > 5) {
		httputil.WriteErr(w, http.StatusBadRequest, "confidence must be 1-5")
		return
	}
	updated, err := store.UpdateMistakeEntry(
		r.Context(), p.ID, id,
		body.Takeaway, body.RootCause, body.Confidence,
		body.AdvanceReview, body.Resolve, body.Reopen, time.Now().UTC(),
	)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not update mistake entry")
		return
	}
	if updated == nil {
		httputil.WriteErr(w, http.StatusNotFound, "mistake entry not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, mistakeEntryResponse{Entry: *updated})
}

func (h *Handler) handleDeleteMistakeJournal(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.mistakeJournalStore(w)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	deleted, err := store.DeleteMistakeEntry(r.Context(), p.ID, id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, deletedResponse{Deleted: true})
}
