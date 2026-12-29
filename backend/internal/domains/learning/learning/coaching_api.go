package learning

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const maxCoachingCursorLength = 1024

type assignmentPageCursor struct {
	AssignedAt time.Time `json:"assignedAt"`
	ID         string    `json:"id"`
}

type coachingNotePageCursor struct {
	CreatedAt time.Time `json:"createdAt"`
	ID        string    `json:"id"`
}

func decodeCoachingCursor(raw string, target any) error {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > maxCoachingCursorLength {
		return errors.New("invalid cursor")
	}
	payload, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(raw, "="))
	if err != nil || json.Unmarshal(payload, target) != nil {
		return errors.New("invalid cursor")
	}
	return nil
}

func decodeAssignmentPageCursor(raw string) (*assignmentPageCursor, error) {
	if strings.TrimSpace(raw) == "" {
		return nil, nil
	}
	var cursor assignmentPageCursor
	if err := decodeCoachingCursor(raw, &cursor); err != nil ||
		cursor.AssignedAt.IsZero() {
		return nil, errors.New("invalid assignments cursor")
	}
	if _, err := database.ParseUUID(cursor.ID); err != nil {
		return nil, errors.New("invalid assignments cursor")
	}
	cursor.AssignedAt = cursor.AssignedAt.UTC()
	return &cursor, nil
}

func decodeCoachingNotePageCursor(raw string) (*coachingNotePageCursor, error) {
	if strings.TrimSpace(raw) == "" {
		return nil, nil
	}
	var cursor coachingNotePageCursor
	if err := decodeCoachingCursor(raw, &cursor); err != nil {
		return nil, errors.New("invalid coaching notes cursor")
	}
	if cursor.CreatedAt.IsZero() {
		return nil, errors.New("invalid coaching notes cursor")
	}
	if _, err := database.ParseUUID(cursor.ID); err != nil {
		return nil, errors.New("invalid coaching notes cursor")
	}
	cursor.CreatedAt = cursor.CreatedAt.UTC()
	return &cursor, nil
}

func encodeCoachingCursor(cursor any) string {
	payload, err := json.Marshal(cursor)
	if err != nil {
		return ""
	}
	return base64.RawURLEncoding.EncodeToString(payload)
}

func (h *Handler) coachingStore(w http.ResponseWriter) (CoachingStore, bool) {
	return storeOrUnavailable[CoachingStore](h, w, "coaching unavailable")
}

func privateCoachingRead(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("Pragma", "no-cache")
		next(w, r)
	}
}

func (h *Handler) educatorProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return nil, false
	}
	if !p.CanEditContent() {
		httputil.WriteErr(w, http.StatusForbidden, "content editor required")
		return nil, false
	}
	return p, true
}

func (h *Handler) writeCoachingError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, ErrCoachingConsentRequired):
		httputil.WriteErr(w, http.StatusForbidden, err.Error())
	case errors.Is(err, ErrEducatorNotEligible):
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, ErrLearnerNotFound),
		errors.Is(err, ErrAssignmentNotFound),
		errors.Is(err, ErrCoachingNoteNotFound):
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
	default:
		h.writeErr(w, r, err, http.StatusInternalServerError, "coaching operation failed")
	}
}

func normalizeSharingScopes(values []string) ([]string, error) {
	allowed := map[string]bool{
		"progress": true, "assessments": true, "reviews": true,
		"assignments": true, "notes": true,
	}
	out := make([]string, 0, len(values))
	seen := map[string]bool{}
	for _, raw := range values {
		value := strings.TrimSpace(raw)
		if !allowed[value] {
			return nil, errors.New("scopes may only include progress, assessments, reviews, assignments, and notes")
		}
		if !seen[value] {
			seen[value] = true
			out = append(out, value)
		}
	}
	return out, nil
}

func normalizeAssignmentInput(input AssignmentInput, creating bool) (AssignmentInput, error) {
	input.LearnerID = strings.TrimSpace(input.LearnerID)
	input.Title = strings.TrimSpace(input.Title)
	if creating && input.LearnerID == "" {
		return AssignmentInput{}, errors.New("learnerId is required")
	}
	if len(input.LearnerID) > maxLearningID || strings.ContainsRune(input.LearnerID, 0) {
		return AssignmentInput{}, errors.New("invalid learnerId")
	}
	if input.LearnerID != "" {
		if _, err := database.ParseUUID(input.LearnerID); err != nil {
			return AssignmentInput{}, errors.New("invalid learnerId")
		}
	}
	if input.Title == "" || utf8.RuneCountInString(input.Title) > 300 {
		return AssignmentInput{}, errors.New("title must contain 1 to 300 characters")
	}
	if strings.ContainsRune(input.Title, 0) {
		return AssignmentInput{}, errors.New("invalid assignment title")
	}
	if len(input.ItemIDs) == 0 || len(input.ItemIDs) > 100 {
		return AssignmentInput{}, errors.New("itemIds must contain 1 to 100 items")
	}
	seen := map[string]bool{}
	items := make([]string, 0, len(input.ItemIDs))
	for _, raw := range input.ItemIDs {
		itemID := strings.TrimSpace(raw)
		if itemID == "" || len(itemID) > maxLearningID || strings.ContainsRune(itemID, 0) {
			return AssignmentInput{}, errors.New("itemIds must be non-empty and at most 200 characters")
		}
		itemID = canonicalItemID(itemID)
		if !seen[itemID] {
			seen[itemID] = true
			items = append(items, itemID)
		}
	}
	input.ItemIDs = items
	if input.DueAt != nil {
		due := input.DueAt.UTC()
		input.DueAt = &due
	}
	if creating {
		input.Status = "assigned"
	} else {
		// Educators may nudge a set back to assigned / in_progress.
		// Terminal states stay with the learner (or an explicit cancel path).
		// An omitted status keeps the learner's current one.
		switch input.Status {
		case "", "assigned", "in_progress":
		default:
			return AssignmentInput{}, errors.New("educator cannot set a terminal assignment status")
		}
	}
	return input, nil
}

var (
	// ErrAssignmentItemUnpublished rejects assignment itemIds outside the live catalog.
	ErrAssignmentItemUnpublished    = errors.New("itemIds must reference published catalog items")
	errAssignmentCatalogUnavailable = errors.New("assignment catalog validation unavailable")
)

// validateAssignmentCatalogItems requires every itemId to be a published,
// non-archived catalog item, including a non-archived linked problem for
// problem-kind items. One batched check instead of one grounding lookup per
// item. Prefers aiGrounding.PublicItemKindsByIDs, which mirrors the strict
// PublicContentItemByID predicate (course/topic/problem archival, published_at)
// this method used to enforce via a per-item grounding lookup; falls back to
// the repo's own PublishedCatalogItemIDs only when grounding isn't wired (unit
// tests). Both paths enforce the same parent/problem visibility rules. A
// missing checker fails closed: assignments must never persist unverifiable
// catalog ids merely because one wiring step was missed.
func (h *Handler) validateAssignmentCatalogItems(ctx context.Context, itemIDs []string) error {
	if len(itemIDs) == 0 {
		return nil
	}
	if h.aiGrounding != nil {
		kinds, err := h.aiGrounding.PublicItemKindsByIDs(ctx, itemIDs)
		if err != nil {
			return err
		}
		for _, id := range itemIDs {
			if _, ok := kinds[id]; !ok {
				return ErrAssignmentItemUnpublished
			}
		}
		return nil
	}
	type catalogChecker interface {
		PublishedCatalogItemIDs(context.Context, []string) (map[string]struct{}, error)
	}
	checker, ok := h.repo.(catalogChecker)
	if !ok {
		return errAssignmentCatalogUnavailable
	}
	published, err := checker.PublishedCatalogItemIDs(ctx, itemIDs)
	if err != nil {
		return err
	}
	for _, id := range itemIDs {
		if _, ok := published[id]; !ok {
			return ErrAssignmentItemUnpublished
		}
	}
	return nil
}

func normalizeCoachingNoteBody(body string) (string, error) {
	body = strings.TrimSpace(body)
	if body == "" || utf8.RuneCountInString(body) > 5000 {
		return "", errors.New("coaching note must contain 1 to 5000 characters")
	}
	if strings.ContainsRune(body, 0) {
		return "", errors.New("invalid coaching note")
	}
	return body, nil
}

func (h *Handler) handleGetCoachingShares(w http.ResponseWriter, r *http.Request) {
	learner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	shares, err := store.ListCoachingShares(r.Context(), learner.ID)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, coachingSharesResponse{Shares: shares})
}

func (h *Handler) handleGetEligibleEducators(w http.ResponseWriter, r *http.Request) {
	learner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	// Do not dump the staff directory on the learner route — including to
	// support operators who CanManageUsers. Everyone only sees coaches they
	// already share with. Empty shares is a normal empty state (200).
	shares, err := store.ListCoachingShares(r.Context(), learner.ID)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	educators := make([]CoachingPeer, 0, len(shares))
	for _, share := range shares {
		educators = append(educators, CoachingPeer{
			ID: share.EducatorID, DisplayName: share.EducatorName,
		})
	}
	httputil.WriteJSON(w, http.StatusOK, coachingEducatorsResponse{Educators: educators})
}

func (h *Handler) handlePutCoachingShare(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.Coaching) {
		return
	}
	learner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	var body struct {
		Scopes []string `json:"scopes"`
	}
	if !decode(w, r, &body) {
		return
	}
	scopes, err := normalizeSharingScopes(body.Scopes)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	educatorID, valid := requiredLearningUUID(w, r.PathValue("educatorId"), "educatorId")
	if !valid {
		return
	}
	sharing, err := store.SaveCoachingShare(r.Context(), learner.ID, educatorID, scopes)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, sharing)
}

func (h *Handler) handleDeleteCoachingShare(w http.ResponseWriter, r *http.Request) {
	learner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	educatorID, valid := requiredLearningUUID(w, r.PathValue("educatorId"), "educatorId")
	if !valid {
		return
	}
	sharing, err := store.SaveCoachingShare(r.Context(), learner.ID, educatorID, []string{})
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, sharing)
}

func (h *Handler) handleGetLearnerAssignments(w http.ResponseWriter, r *http.Request) {
	learner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	cursor, err := decodeAssignmentPageCursor(r.URL.Query().Get("cursor"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	limit := limitParam(r)
	var next *assignmentPageCursor
	var assignments []Assignment
	type assignmentPageStore interface {
		ListLearnerAssignmentsPage(
			context.Context, string, *assignmentPageCursor, int,
		) ([]Assignment, *assignmentPageCursor, error)
	}
	if pageStore, ok := store.(assignmentPageStore); ok {
		assignments, next, err = pageStore.ListLearnerAssignmentsPage(
			r.Context(), learner.ID, cursor, limit,
		)
	} else {
		assignments, err = store.ListLearnerAssignments(r.Context(), learner.ID)
		if err == nil && len(assignments) > limit {
			httputil.WriteErr(w, http.StatusNotImplemented, "coaching pagination required")
			return
		}
	}
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	body := map[string]any{"assignments": assignments}
	if next != nil {
		body["nextCursor"] = encodeCoachingCursor(next)
	}
	httputil.WriteJSON(w, http.StatusOK, body)
}

func (h *Handler) handlePatchLearnerAssignment(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.Coaching) {
		return
	}
	learner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	var body struct {
		Status string `json:"status"`
	}
	if !decode(w, r, &body) {
		return
	}
	body.Status = strings.TrimSpace(body.Status)
	// Learners own their own progress, including marking the set complete —
	// rejecting `completed` made Profile → Assignments' only button always fail.
	// Cancelling stays educator-only, and UpdateLearnerAssignmentStatus scopes
	// the write to the learner's own row and refuses terminal states.
	if body.Status != "assigned" && body.Status != "in_progress" && body.Status != "completed" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid learner assignment status")
		return
	}
	assignmentID, valid := requiredLearningUUID(w, r.PathValue("id"), "id")
	if !valid {
		return
	}
	assignment, err := store.UpdateLearnerAssignmentStatus(
		r.Context(), learner.ID, assignmentID, body.Status,
	)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, assignment)
}

// Release policy for the `coaching` flag — a drain: nothing new is granted,
// assigned or written, everything already shared stays readable, and either
// side can always step back. failureMode is "open". The check is the first
// statement of each closed handler, inside learnGated.
//
// CLOSED when `coaching` is off (503 + Retry-After: 60):
//   - PUT    /api/coaching/sharing/{educatorId}          grants (or widens) an
//     educator's view of the learner's evidence
//   - PATCH  /api/assignments/{id}                       learner assignment
//     status write
//   - POST   /api/educator/assignments                   creates an assignment
//   - PUT    /api/educator/assignments/{id}              edits an assignment;
//     educators cannot cancel through it (terminal states are refused), so
//     closing it strands no withdrawal
//   - POST   /api/educator/learners/{learnerId}/notes    creates a coaching note
//   - PUT    /api/educator/notes/{id}                    edits a coaching note
//
// OPEN while `coaching` is off:
//   - GET    /api/coaching/educators                     read
//   - GET    /api/coaching/sharing                       read
//   - DELETE /api/coaching/sharing/{educatorId}          revocation: a learner
//     can always withdraw sharing (narrowing via PUT waits; DELETE is the exit)
//   - GET    /api/assignments                            read
//   - GET    /api/educator/learners                      read
//   - GET    /api/educator/learners/{learnerId}          read
//   - DELETE /api/educator/notes/{id}                    de-escalation: an
//     educator can always retract what they wrote
//
// coaching_release_flags_test.go walks this function and fails on a route that
// is in neither list.
func (h *Handler) registerCoachingRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	free.HandleFunc("GET /api/coaching/educators", h.learnGated(privateCoachingRead(h.handleGetEligibleEducators)))
	free.HandleFunc("GET /api/coaching/sharing", h.learnGated(privateCoachingRead(h.handleGetCoachingShares)))
	saved.HandleFunc("PUT /api/coaching/sharing/{educatorId}", h.learnGated(h.handlePutCoachingShare))
	free.HandleFunc("DELETE /api/coaching/sharing/{educatorId}", h.learnGated(h.handleDeleteCoachingShare))
	saved.HandleFunc("GET /api/assignments", h.learnGated(privateCoachingRead(h.handleGetLearnerAssignments)))
	saved.HandleFunc("PATCH /api/assignments/{id}", h.learnGated(h.handlePatchLearnerAssignment))
	saved.HandleFunc("GET /api/educator/learners", h.learnGated(privateCoachingRead(h.handleGetEducatorLearners)))
	saved.HandleFunc("GET /api/educator/learners/{learnerId}", h.learnGated(privateCoachingRead(h.handleGetEducatorLearner)))
	saved.HandleFunc("POST /api/educator/assignments", h.learnGated(h.handleCreateAssignment))
	saved.HandleFunc("PUT /api/educator/assignments/{id}", h.learnGated(h.handleUpdateAssignment))
	saved.HandleFunc("POST /api/educator/learners/{learnerId}/notes", h.learnGated(h.handleCreateCoachingNote))
	saved.HandleFunc("PUT /api/educator/notes/{id}", h.learnGated(h.handleUpdateCoachingNote))
	free.HandleFunc("DELETE /api/educator/notes/{id}", h.learnGated(h.handleDeleteCoachingNote))
}
