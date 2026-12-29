package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxProblemMemoryCardsPush = 500
	maxMemoryCardsRequestSize = 2 << 20
	maxMemorySceneJSONSize    = 64 << 10
	maxMemoryClockSkew        = 5 * time.Minute
)

var (
	memorySceneBackgrounds = map[string]bool{
		"grid": true, "dots": true, "night": true,
	}
	memorySceneTemplates = map[string]bool{
		"blank": true, "rear-loader": true, "hungry-dog": true,
		"hero-signal": true, "treasure-route": true, "custom": true,
	}
	memorySceneShapeKinds = map[string]bool{
		"dog": true, "burger": true, "crane": true, "crate": true,
		"shelf": true, "arrow": true, "star": true, "heart": true,
		"bubble": true, "warning": true, "hero": true, "label": true,
	}
	memorySceneColors = map[string]bool{
		"mint": true, "amber": true, "rose": true,
		"blue": true, "violet": true, "ink": true,
	}
)

// ProblemMemoryCardStore is the optional owner-scoped persistence surface for
// problem memory cards. Keeping it separate avoids widening the legacy learner
// Store interface used by narrow test doubles.
type ProblemMemoryCardStore interface {
	ListProblemMemoryCards(ctx context.Context, ownerID string, limit int) ([]ProblemMemoryCardDTO, error)
	UpsertProblemMemoryCards(
		ctx context.Context,
		ownerID string,
		cards []ProblemMemoryCardDTO,
	) ([]ProblemMemoryCardDTO, error)
}

type ProblemMemoryPersonalDTO struct {
	Title     string    `json:"title"`
	Body      string    `json:"body"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type ProblemMemorySceneShapeDTO struct {
	ID       string  `json:"id"`
	Kind     string  `json:"kind"`
	X        float64 `json:"x"`
	Y        float64 `json:"y"`
	Scale    float64 `json:"scale"`
	Rotation float64 `json:"rotation"`
	Color    string  `json:"color"`
	Text     string  `json:"text,omitempty"`
}

type ProblemMemorySceneDTO struct {
	Version    int                          `json:"version"`
	Title      string                       `json:"title"`
	Note       string                       `json:"note"`
	Background string                       `json:"background"`
	TemplateID string                       `json:"templateId"`
	Shapes     []ProblemMemorySceneShapeDTO `json:"shapes"`
	UpdatedAt  time.Time                    `json:"updatedAt"`
}

type problemMemorySceneDocument struct {
	Version    int                          `json:"version"`
	Title      string                       `json:"title"`
	Note       string                       `json:"note"`
	Background string                       `json:"background"`
	TemplateID string                       `json:"templateId"`
	Shapes     []ProblemMemorySceneShapeDTO `json:"shapes"`
}

func (s ProblemMemorySceneDTO) document() problemMemorySceneDocument {
	return problemMemorySceneDocument{
		Version:    s.Version,
		Title:      s.Title,
		Note:       s.Note,
		Background: s.Background,
		TemplateID: s.TemplateID,
		Shapes:     s.Shapes,
	}
}

type ProblemMemoryCardDTO struct {
	ProblemID string                    `json:"problemId"`
	Personal  *ProblemMemoryPersonalDTO `json:"personal,omitempty"`
	Scene     *ProblemMemorySceneDTO    `json:"scene,omitempty"`
	UpdatedAt time.Time                 `json:"updatedAt"`
}

func (h *Handler) registerProblemMemoryCardRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	saved.HandleFunc("GET /api/problem-memory-cards", h.learnGated(h.handleGetProblemMemoryCards))
	saved.HandleFunc("PUT /api/problem-memory-cards", h.learnGated(h.handlePutProblemMemoryCards))
	free.HandleFunc("DELETE /api/problem-memory-cards/{problemId}", h.learnGated(h.handleClearProblemMemoryCardSection))
}

// problemMemoryCardClearStore is implemented by Repository. A cleared section
// is recorded as a tombstone so a device still holding it cannot push it back.
type problemMemoryCardClearStore interface {
	ClearProblemMemoryCardSection(ctx context.Context, ownerID, problemID, section string, deletedAt time.Time) error
}

// handleClearProblemMemoryCardSection clears a card's personal cue or scene.
// The whole-collection PUT is upsert-only, so leaving a section out of it
// never cleared it, and the next pull brought it back on every device.
func (h *Handler) handleClearProblemMemoryCardSection(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := storeOrUnavailable[problemMemoryCardClearStore](h, w, "problem memory cards unavailable")
	if !ok {
		return
	}
	problemID, valid := requiredLearningItemID(w, r.PathValue("problemId"), "problemId")
	if !valid {
		return
	}
	section := strings.TrimSpace(r.URL.Query().Get("section"))
	if section != "personal" && section != "scene" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid section")
		return
	}
	if err := store.ClearProblemMemoryCardSection(
		r.Context(), ownerProfile.ID, problemID, section, deleteStamp(r, time.Now().UTC()),
	); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) problemMemoryCardStore(w http.ResponseWriter) (ProblemMemoryCardStore, bool) {
	return storeOrUnavailable[ProblemMemoryCardStore](h, w, "problem memory cards unavailable")
}

func (h *Handler) handleGetProblemMemoryCards(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if _, ok := h.problemMemoryCardStore(w); !ok {
		return
	}
	limit := getCap(r, maxProblemMemoryCardsPush)
	var (
		cards      []ProblemMemoryCardDTO
		tombstones []syncTombstone
	)
	if err := h.readTogether(r.Context(),
		func(store Store) (err error) {
			cards, err = store.(ProblemMemoryCardStore).ListProblemMemoryCards(r.Context(), ownerProfile.ID, maxProblemMemoryCardsPush)
			return err
		},
		func(store Store) (err error) {
			tombstones, err = storedSyncTombstones(r.Context(), store, ownerProfile.ID, tombstoneMemoryCards, nil, 2*maxProblemMemoryCardsPush)
			return err
		},
	); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	cards, err := h.accessibleMemoryCards(r.Context(), ownerProfile, cards)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if len(cards) > limit {
		cards = cards[:limit]
	}
	httputil.WriteJSON(w, http.StatusOK, memoryCardsListResponse{Cards: cards, Tombstones: memoryCardTombstoneDTOs(tombstones)})
}

func (h *Handler) handlePutProblemMemoryCards(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.problemMemoryCardStore(w)
	if !ok {
		return
	}
	var body struct {
		Cards []ProblemMemoryCardDTO `json:"cards"`
	}
	if !decodeProblemMemoryCards(w, r, &body) {
		return
	}
	// An empty push is a no-op, not an error. Every sibling learner-state endpoint
	// (/api/progress, /api/reviews, /api/notes, …) already accepts an empty array; this
	// one used to 400, which the client cannot retry — so a signed-in user with no cards
	// took a hard failure on every page load and stayed permanently dirty.
	if len(body.Cards) == 0 {
		httputil.WriteJSON(w, http.StatusOK, memoryCardsOnlyResponse{Cards: []ProblemMemoryCardDTO{}})
		return
	}
	if len(body.Cards) > maxProblemMemoryCardsPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many cards")
		return
	}
	// Partial success: persist every card that validates and report the ones that did
	// not, instead of rejecting the batch on the first bad card. The client pushes its
	// whole set at once, so all-or-nothing meant a single malformed card blocked sync
	// for every other card indefinitely — silently, since 400 is not retryable.
	now := time.Now().UTC()
	normalized := make([]ProblemMemoryCardDTO, len(body.Cards))
	validationErrors := make([]error, len(body.Cards))
	problemIDs := make([]string, 0, len(body.Cards))
	requested := make(map[string]bool, len(body.Cards))
	for i, card := range body.Cards {
		validationErrors[i] = normalizeProblemMemoryCard(&card, now)
		normalized[i] = card
		if validationErrors[i] == nil && !requested[card.ProblemID] {
			requested[card.ProblemID] = true
			problemIDs = append(problemIDs, card.ProblemID)
		}
	}
	var locked map[string]bool
	if h.problemGate != nil && len(problemIDs) > 0 {
		// An outage is a 503 the client retries, not every card rejected as locked.
		var err error
		if locked, err = h.problemLockVerdicts(r.Context(), ownerProfile, problemIDs); err != nil {
			h.writeReadErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
			return
		}
	}
	seen := make(map[string]bool, len(body.Cards))
	accepted := make([]ProblemMemoryCardDTO, 0, len(body.Cards))
	rejected := make([]map[string]string, 0)
	lockedRejections := 0
	for i, card := range normalized {
		if err := validationErrors[i]; err != nil {
			rejected = append(rejected, map[string]string{
				"problemId": body.Cards[i].ProblemID,
				"reason":    err.Error(),
			})
			continue
		}
		if seen[card.ProblemID] {
			rejected = append(rejected, map[string]string{
				"problemId": card.ProblemID,
				"reason":    "duplicate problemId",
			})
			continue
		}
		if isLocked, known := locked[card.ProblemID]; !known || isLocked {
			lockedRejections++
			rejected = append(rejected, map[string]string{
				"problemId": card.ProblemID,
				"reason":    "this problem is locked",
			})
			continue
		}
		seen[card.ProblemID] = true
		accepted = append(accepted, card)
	}
	// A batch of only locked cards is not malformed: answer 200 with nothing
	// stored so the client keeps them pending and sends its remaining chunks
	// (a 400 is non-retryable and stopped every chunk after this one).
	if len(accepted) == 0 && lockedRejections == len(rejected) {
		httputil.WriteJSON(w, http.StatusOK, memoryCardsLockedResponse{
			Cards:    []ProblemMemoryCardDTO{},
			Rejected: rejected,
		})
		return
	}
	// Only a wholly-unusable batch is a client error worth failing on.
	if len(accepted) == 0 {
		httputil.WriteJSON(w, http.StatusBadRequest, rejectedErrorResponse{
			Error:    "no valid cards",
			Rejected: rejected,
		})
		return
	}
	acceptedIDs := make([]string, len(accepted))
	for i, card := range accepted {
		acceptedIDs[i] = card.ProblemID
	}
	tombstoneList, err := h.syncTombstones(r.Context(), ownerProfile.ID, tombstoneMemoryCards, acceptedIDs, 2*maxProblemMemoryCardsPush)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	// A section cleared at or after this copy's stamp is the cleared section
	// coming back from a device that still held it.
	tombstones := indexSyncTombstones(tombstoneList)
	superseded := make([]MemoryCardTombstoneDTO, 0)
	live := make([]ProblemMemoryCardDTO, 0, len(accepted))
	for _, card := range accepted {
		if card.Personal != nil {
			if deletedAt, ok := tombstones.supersedes(card.ProblemID, "personal", card.Personal.UpdatedAt); ok {
				superseded = append(superseded, MemoryCardTombstoneDTO{ProblemID: card.ProblemID, Section: "personal", DeletedAt: deletedAt})
				card.Personal = nil
			}
		}
		if card.Scene != nil {
			if deletedAt, ok := tombstones.supersedes(card.ProblemID, "scene", card.Scene.UpdatedAt); ok {
				superseded = append(superseded, MemoryCardTombstoneDTO{ProblemID: card.ProblemID, Section: "scene", DeletedAt: deletedAt})
				card.Scene = nil
			}
		}
		if card.Personal != nil || card.Scene != nil {
			live = append(live, card)
		}
	}
	cards := []ProblemMemoryCardDTO{}
	if len(live) > 0 {
		cards, err = store.UpsertProblemMemoryCards(r.Context(), ownerProfile.ID, live)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
			return
		}
	}
	httputil.WriteJSON(w, http.StatusOK, memoryCardsWriteResponse{Cards: cards, Rejected: rejected, Tombstones: superseded})
}

func decodeProblemMemoryCards(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryCardsRequestSize)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		}
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return false
	}
	return true
}

func normalizeProblemMemoryCard(card *ProblemMemoryCardDTO, now time.Time) error {
	if strings.ContainsRune(card.ProblemID, 0) {
		return errors.New("problemId must not contain NUL")
	}
	card.ProblemID = canonicalItemID(card.ProblemID)
	if strings.ContainsRune(card.ProblemID, 0) {
		return errors.New("problemId must not contain NUL")
	}
	if n := utf8.RuneCountInString(card.ProblemID); n < 1 || n > 200 {
		return errors.New("problemId must contain 1 to 200 characters")
	}
	if card.Personal == nil && card.Scene == nil {
		return fmt.Errorf("card %q must include personal or scene", card.ProblemID)
	}
	if card.Personal != nil {
		if strings.ContainsRune(card.Personal.Title, 0) ||
			strings.ContainsRune(card.Personal.Body, 0) {
			return fmt.Errorf("card %q personal text must not contain NUL", card.ProblemID)
		}
		card.Personal.Title = strings.TrimSpace(card.Personal.Title)
		card.Personal.Body = strings.TrimSpace(card.Personal.Body)
		if strings.ContainsRune(card.Personal.Title, 0) || strings.ContainsRune(card.Personal.Body, 0) {
			return fmt.Errorf("card %q personal text must not contain NUL", card.ProblemID)
		}
		if n := utf8.RuneCountInString(card.Personal.Title); n < 1 || n > 72 {
			return fmt.Errorf("card %q personal title must contain 1 to 72 characters", card.ProblemID)
		}
		if n := utf8.RuneCountInString(card.Personal.Body); n < 1 || n > 720 {
			return fmt.Errorf("card %q personal body must contain 1 to 720 characters", card.ProblemID)
		}
		if err := validateMemoryCardTime(card.Personal.UpdatedAt, now); err != nil {
			return fmt.Errorf("card %q personal updatedAt %w", card.ProblemID, err)
		}
		card.Personal.UpdatedAt = card.Personal.UpdatedAt.UTC()
	}
	if card.Scene != nil {
		if err := normalizeProblemMemoryScene(card.ProblemID, card.Scene, now); err != nil {
			return err
		}
	}
	card.UpdatedAt = time.Time{}
	return nil
}

func normalizeProblemMemoryScene(
	problemID string,
	scene *ProblemMemorySceneDTO,
	now time.Time,
) error {
	if strings.ContainsRune(scene.Title, 0) || strings.ContainsRune(scene.Note, 0) ||
		strings.ContainsRune(scene.Background, 0) || strings.ContainsRune(scene.TemplateID, 0) {
		return fmt.Errorf("card %q scene text must not contain NUL", problemID)
	}
	scene.Title = strings.TrimSpace(scene.Title)
	scene.Note = strings.TrimSpace(scene.Note)
	scene.Background = strings.TrimSpace(scene.Background)
	scene.TemplateID = strings.TrimSpace(scene.TemplateID)
	if strings.ContainsRune(scene.Title, 0) || strings.ContainsRune(scene.Note, 0) {
		return fmt.Errorf("card %q scene text must not contain NUL", problemID)
	}
	if scene.Version != 1 {
		return fmt.Errorf("card %q scene version must be 1", problemID)
	}
	if utf8.RuneCountInString(scene.Title) > 72 {
		return fmt.Errorf("card %q scene title is too large", problemID)
	}
	if utf8.RuneCountInString(scene.Note) > 480 {
		return fmt.Errorf("card %q scene note is too large", problemID)
	}
	if !memorySceneBackgrounds[scene.Background] {
		return fmt.Errorf("card %q scene background is invalid", problemID)
	}
	if !memorySceneTemplates[scene.TemplateID] {
		return fmt.Errorf("card %q scene templateId is invalid", problemID)
	}
	if len(scene.Shapes) < 1 || len(scene.Shapes) > 24 {
		return fmt.Errorf("card %q scene must contain 1 to 24 shapes", problemID)
	}
	if err := validateMemoryCardTime(scene.UpdatedAt, now); err != nil {
		return fmt.Errorf("card %q scene updatedAt %w", problemID, err)
	}
	scene.UpdatedAt = scene.UpdatedAt.UTC()

	seen := make(map[string]bool, len(scene.Shapes))
	for i := range scene.Shapes {
		shape := &scene.Shapes[i]
		if strings.ContainsRune(shape.ID, 0) || strings.ContainsRune(shape.Kind, 0) ||
			strings.ContainsRune(shape.Color, 0) || strings.ContainsRune(shape.Text, 0) {
			return fmt.Errorf("card %q scene shape text must not contain NUL", problemID)
		}
		shape.ID = strings.TrimSpace(shape.ID)
		shape.Kind = strings.TrimSpace(shape.Kind)
		shape.Color = strings.TrimSpace(shape.Color)
		shape.Text = strings.TrimSpace(shape.Text)
		if strings.ContainsRune(shape.ID, 0) || strings.ContainsRune(shape.Text, 0) {
			return fmt.Errorf("card %q scene shape text must not contain NUL", problemID)
		}
		if n := utf8.RuneCountInString(shape.ID); n < 1 || n > 80 {
			return fmt.Errorf("card %q scene shape id must contain 1 to 80 characters", problemID)
		}
		if seen[shape.ID] {
			return fmt.Errorf("card %q scene shape ids must be unique", problemID)
		}
		seen[shape.ID] = true
		if !memorySceneShapeKinds[shape.Kind] {
			return fmt.Errorf("card %q scene shape kind is invalid", problemID)
		}
		if !memorySceneColors[shape.Color] {
			return fmt.Errorf("card %q scene shape color is invalid", problemID)
		}
		if !finiteInRange(shape.X, 28, 612) || !finiteInRange(shape.Y, 28, 332) {
			return fmt.Errorf("card %q scene shape position is invalid", problemID)
		}
		if !finiteInRange(shape.Scale, 0.55, 2.2) {
			return fmt.Errorf("card %q scene shape scale is invalid", problemID)
		}
		if math.IsNaN(shape.Rotation) || math.IsInf(shape.Rotation, 0) ||
			math.Abs(shape.Rotation) > 36_000 {
			return fmt.Errorf("card %q scene shape rotation is invalid", problemID)
		}
		if shape.Kind == "label" {
			if n := utf8.RuneCountInString(shape.Text); n < 1 || n > 18 {
				return fmt.Errorf("card %q label text must contain 1 to 18 characters", problemID)
			}
		} else if shape.Text != "" {
			return fmt.Errorf("card %q only label shapes may contain text", problemID)
		}
	}
	raw, err := json.Marshal(scene.document())
	if err != nil || len(raw) > maxMemorySceneJSONSize {
		return fmt.Errorf("card %q scene is too large", problemID)
	}
	return nil
}

func validateMemoryCardTime(value, now time.Time) error {
	if value.IsZero() || value.Before(time.Unix(0, 0)) {
		return errors.New("is required")
	}
	if value.After(now.Add(maxMemoryClockSkew)) {
		return errors.New("is too far in the future")
	}
	return nil
}

func finiteInRange(value, min, max float64) bool {
	return !math.IsNaN(value) && !math.IsInf(value, 0) && value >= min && value <= max
}
