package learning

import (
	"context"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxTechPrepCategoryOrder   = 32
	maxTechPrepStudyPackItems  = 120
	maxTechPrepSkillID         = 120
	maxTechPrepNoteRunes       = 4000
	maxTechPrepPromptRunes     = 400
	maxTechPrepSkillRows       = 500
	maxTechPrepRecentAttempts  = 200
	maxTechPrepFlashcardsCount = 100_000
	maxTechPrepIncidentsCount  = 10_000
	maxTechPrepAttemptTotal    = 1000
	maxTechPrepAttemptDuration = 86_400
	maxTechPrepPracticedIDs    = 200
	maxTechPrepQuestionIDLen   = 180
)

const (
	techPrepMasteryNotStarted = "not_started"
	techPrepMasteryStudying   = "studying"
	techPrepMasteryMastered   = "mastered"

	techPrepModeQuiz       = "quiz"
	techPrepModeFlashcard  = "flashcard"
	techPrepModeTimedDrill = "timed_drill"
	techPrepModeIncident   = "incident"

	studyPackKindSkill     = "skill"
	studyPackKindInterview = "interview"
	studyPackKindIncident  = "incident"
)

// TechStudyPackItemDTO is one item collected into the learner's cross-topic
// Study Pack print cart (either a whole skill or a specific interview/incident card).
type TechStudyPackItemDTO struct {
	ID      string `json:"id"`
	SkillID string `json:"skillId"`
	Kind    string `json:"kind"`
	Label   string `json:"label"`
}

// TechPrepProfileDTO stores the learner's Tech Hub category order and Study Pack cart.
type TechPrepProfileDTO struct {
	CategoryOrder  []string               `json:"categoryOrder"`
	StudyPackItems []TechStudyPackItemDTO `json:"studyPackItems"`
	UpdatedAt      *time.Time             `json:"updatedAt,omitempty"`
}

// TechPrepSkillStateDTO is one learner's mastery, star bookmark, drill counts,
// and private notes for a single Tech Encyclopedia skill.
type TechPrepSkillStateDTO struct {
	SkillID              string    `json:"skillId"`
	Mastery              string    `json:"mastery"`
	Starred              bool      `json:"starred"`
	FlashcardsReviewed   int       `json:"flashcardsReviewed"`
	IncidentsSolved      int       `json:"incidentsSolved"`
	PracticedQuestionIDs []string  `json:"practicedQuestionIds"`
	Notes                string    `json:"notes"`
	UpdatedAt            time.Time `json:"updatedAt"`
}

// TechPrepAttemptDTO is a single completed quiz, flashcard, timed drill, or
// incident triage attempt.
type TechPrepAttemptDTO struct {
	ID              string    `json:"id"`
	SkillID         string    `json:"skillId"`
	Mode            string    `json:"mode"`
	Score           int       `json:"score"`
	Total           int       `json:"total"`
	DurationSeconds int       `json:"durationSeconds"`
	CreatedAt       time.Time `json:"createdAt"`
}

// TechPrepSkillStatsDTO summarizes a learner's attempt history for one skill.
type TechPrepSkillStatsDTO struct {
	SkillID        string     `json:"skillId"`
	AttemptCount   int        `json:"attemptCount"`
	BestScorePct   int        `json:"bestScorePct"`
	LatestScorePct int        `json:"latestScorePct"`
	LastAttemptAt  *time.Time `json:"lastAttemptAt,omitempty"`
}

// TechPrepStateResponse is the full payload for GET /api/learning/tech-prep/state.
type TechPrepStateResponse struct {
	Profile        TechPrepProfileDTO               `json:"profile"`
	Skills         []TechPrepSkillStateDTO          `json:"skills"`
	RecentAttempts []TechPrepAttemptDTO             `json:"recentAttempts"`
	StatsBySkill   map[string]TechPrepSkillStatsDTO `json:"statsBySkill"`
	Reviews        []TechPrepReviewDTO              `json:"reviews"`
}

// TechPrepSkillResponse wraps a single updated skill state row.
type TechPrepSkillResponse struct {
	Skill TechPrepSkillStateDTO `json:"skill"`
}

// TechPrepProfileResponse wraps an updated profile row.
type TechPrepProfileResponse struct {
	Profile TechPrepProfileDTO `json:"profile"`
}

// TechPrepAttemptResponse wraps a recorded attempt plus refreshed skill stats
// and the updated skill mastery/counter row.
type TechPrepAttemptResponse struct {
	Attempt TechPrepAttemptDTO     `json:"attempt"`
	Stats   TechPrepSkillStatsDTO  `json:"stats"`
	Skill   *TechPrepSkillStateDTO `json:"skill,omitempty"`
}

// TechPrepStore is the narrow persistence contract for Tech Hub state.
type TechPrepStore interface {
	GetTechPrepState(ctx context.Context, ownerID string) (TechPrepStateResponse, error)
	UpsertTechPrepProfile(ctx context.Context, ownerID string, profile TechPrepProfileDTO) (TechPrepProfileDTO, error)
	UpsertTechPrepSkillState(ctx context.Context, ownerID string, state TechPrepSkillStateDTO) (TechPrepSkillStateDTO, error)
	SaveTechPrepQuestionPracticed(ctx context.Context, ownerID, skillID, questionID string, practiced bool) (TechPrepSkillStateDTO, error)
	InsertTechPrepAttempt(ctx context.Context, ownerID string, attempt TechPrepAttemptDTO) (TechPrepAttemptDTO, TechPrepSkillStatsDTO, *TechPrepSkillStateDTO, error)
}

func (h *Handler) registerTechPrepRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	saved.HandleFunc("GET /api/learning/tech-prep/state", h.learnGated(h.handleGetTechPrepState))
	saved.HandleFunc("PUT /api/learning/tech-prep/profile", h.learnGated(h.handlePutTechPrepProfile))
	saved.HandleFunc("PUT /api/learning/tech-prep/skills/{skillId}", h.learnGated(h.handlePutTechPrepSkillState))
	saved.HandleFunc("POST /api/learning/tech-prep/questions", h.learnGated(h.handleToggleTechPrepQuestion))
	saved.HandleFunc("POST /api/learning/tech-prep/attempts", h.learnGated(h.handlePostTechPrepAttempt))
	saved.HandleFunc("PUT /api/learning/tech-prep/reviews", h.learnGated(h.handlePutTechPrepReviews))
	saved.HandleFunc("POST /api/learning/tech-prep/reviews/grade", h.learnGated(h.handleGradeTechPrepReview))
}

func (h *Handler) techPrepStore(w http.ResponseWriter) (TechPrepStore, bool) {
	return storeOrUnavailable[TechPrepStore](h, w, "tech prep store unavailable")
}

func validTechPrepID(raw string, maxLen int) (string, bool) {
	id := strings.TrimSpace(raw)
	if id == "" || id != raw || len(id) > maxLen || !utf8.ValidString(id) || strings.ContainsRune(id, 0) {
		return "", false
	}
	return id, true
}

func validTechPrepMastery(m string) bool {
	switch m {
	case techPrepMasteryNotStarted, techPrepMasteryStudying, techPrepMasteryMastered:
		return true
	default:
		return false
	}
}

func validTechPrepMode(mode string) bool {
	switch mode {
	case techPrepModeQuiz, techPrepModeFlashcard, techPrepModeTimedDrill, techPrepModeIncident:
		return true
	default:
		return false
	}
}

func validStudyPackKind(kind string) bool {
	switch kind {
	case studyPackKindSkill, studyPackKindInterview, studyPackKindIncident:
		return true
	default:
		return false
	}
}

// viewerHasEntitlementFlag reports whether the viewer holds flag. A non-zero
// code means the lookup itself failed: the caller answers with it instead of
// treating a paying member as unentitled.
func (h *Handler) viewerHasEntitlementFlag(
	ctx context.Context, viewer *identitykit.Profile, flag string,
) (held bool, code int, msg string) {
	if viewer == nil {
		return false, 0, ""
	}
	code, msg = entitlementkit.Require(ctx, h.engine, tokenResolveOptions(viewer), flag)
	switch code {
	case 0:
		return true, 0, ""
	case http.StatusServiceUnavailable:
		return false, code, msg
	default:
		return false, 0, ""
	}
}

func (h *Handler) viewerHasPersonalization(ctx context.Context, viewer *identitykit.Profile) (bool, int, string) {
	return h.viewerHasEntitlementFlag(ctx, viewer, entitlementkit.FlagPersonalization)
}

func (h *Handler) viewerHasCompanyLoops(ctx context.Context, viewer *identitykit.Profile) (bool, int, string) {
	return h.viewerHasEntitlementFlag(ctx, viewer, entitlementkit.FlagCompanyLoops)
}

func (h *Handler) handleGetTechPrepState(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.techPrepStore(w)
	if !ok {
		return
	}
	state, err := store.GetTechPrepState(r.Context(), owner)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "tech prep query failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	httputil.WriteJSON(w, http.StatusOK, state)
}

func (h *Handler) handlePutTechPrepProfile(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.techPrepStore(w)
	if !ok {
		return
	}
	var body struct {
		CategoryOrder  []string               `json:"categoryOrder"`
		StudyPackItems []TechStudyPackItemDTO `json:"studyPackItems"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.CategoryOrder) > maxTechPrepCategoryOrder {
		httputil.WriteErr(w, http.StatusBadRequest, "too many categories in order")
		return
	}
	if len(body.StudyPackItems) > maxTechPrepStudyPackItems {
		httputil.WriteErr(w, http.StatusBadRequest, "too many study pack items")
		return
	}
	cleanCats := make([]string, 0, len(body.CategoryOrder))
	seenCats := make(map[string]struct{}, len(body.CategoryOrder))
	for _, raw := range body.CategoryOrder {
		catID, valid := validTechPrepID(raw, 64)
		if !valid {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid category id")
			return
		}
		if _, dup := seenCats[catID]; dup {
			continue
		}
		seenCats[catID] = struct{}{}
		cleanCats = append(cleanCats, catID)
	}
	cleanItems := make([]TechStudyPackItemDTO, 0, len(body.StudyPackItems))
	seenItems := make(map[string]struct{}, len(body.StudyPackItems))
	for _, item := range body.StudyPackItems {
		itemID, okID := validTechPrepID(item.ID, 180)
		skillID, okSkill := validTechPrepID(item.SkillID, maxTechPrepSkillID)
		if !okID || !okSkill || !validStudyPackKind(item.Kind) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid study pack item")
			return
		}
		label := strings.TrimSpace(item.Label)
		if label == "" || strings.ContainsRune(label, 0) || utf8.RuneCountInString(label) > maxTechPrepPromptRunes {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid study pack label")
			return
		}
		if _, dup := seenItems[itemID]; dup {
			continue
		}
		seenItems[itemID] = struct{}{}
		cleanItems = append(cleanItems, TechStudyPackItemDTO{
			ID:      itemID,
			SkillID: skillID,
			Kind:    item.Kind,
			Label:   label,
		})
	}
	saved, err := store.UpsertTechPrepProfile(r.Context(), owner, TechPrepProfileDTO{
		CategoryOrder:  cleanCats,
		StudyPackItems: cleanItems,
	})
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "tech prep save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, TechPrepProfileResponse{Profile: saved})
}

func (h *Handler) handlePutTechPrepSkillState(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.techPrepStore(w)
	if !ok {
		return
	}
	skillID, valid := validTechPrepID(r.PathValue("skillId"), maxTechPrepSkillID)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid skill id")
		return
	}
	var body struct {
		Mastery              string   `json:"mastery"`
		Starred              bool     `json:"starred"`
		FlashcardsReviewed   int      `json:"flashcardsReviewed"`
		IncidentsSolved      int      `json:"incidentsSolved"`
		PracticedQuestionIDs []string `json:"practicedQuestionIds"`
		Notes                string   `json:"notes"`
	}
	if !decode(w, r, &body) {
		return
	}
	if body.Mastery == "" {
		body.Mastery = techPrepMasteryNotStarted
	}
	if !validTechPrepMastery(body.Mastery) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid mastery status")
		return
	}
	if body.FlashcardsReviewed < 0 || body.FlashcardsReviewed > maxTechPrepFlashcardsCount {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid flashcardsReviewed count")
		return
	}
	if body.IncidentsSolved < 0 || body.IncidentsSolved > maxTechPrepIncidentsCount {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid incidentsSolved count")
		return
	}
	if len(body.PracticedQuestionIDs) > maxTechPrepPracticedIDs {
		httputil.WriteErr(w, http.StatusBadRequest, "too many practiced question ids")
		return
	}
	cleanPracticed := make([]string, 0, len(body.PracticedQuestionIDs))
	seenPracticed := make(map[string]struct{}, len(body.PracticedQuestionIDs))
	for _, raw := range body.PracticedQuestionIDs {
		qid, okQ := validTechPrepID(raw, maxTechPrepQuestionIDLen)
		if !okQ {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid practiced question id")
			return
		}
		if _, dup := seenPracticed[qid]; dup {
			continue
		}
		seenPracticed[qid] = struct{}{}
		cleanPracticed = append(cleanPracticed, qid)
	}
	if strings.ContainsRune(body.Notes, 0) || utf8.RuneCountInString(body.Notes) > maxTechPrepNoteRunes {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid notes")
		return
	}
	saved, err := store.UpsertTechPrepSkillState(r.Context(), owner, TechPrepSkillStateDTO{
		SkillID:              skillID,
		Mastery:              body.Mastery,
		Starred:              body.Starred,
		FlashcardsReviewed:   body.FlashcardsReviewed,
		IncidentsSolved:      body.IncidentsSolved,
		PracticedQuestionIDs: cleanPracticed,
		Notes:                body.Notes,
	})
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "tech prep skill save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, TechPrepSkillResponse{Skill: saved})
}

func (h *Handler) handleToggleTechPrepQuestion(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.techPrepStore(w)
	if !ok {
		return
	}
	var body struct {
		SkillID    string `json:"skillId"`
		QuestionID string `json:"questionId"`
		Practiced  bool   `json:"practiced"`
	}
	if !decode(w, r, &body) {
		return
	}
	skillID, okSkill := validTechPrepID(body.SkillID, maxTechPrepSkillID)
	questionID, okQ := validTechPrepID(body.QuestionID, maxTechPrepQuestionIDLen)
	if !okSkill || !okQ {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid skillId or questionId")
		return
	}
	saved, err := store.SaveTechPrepQuestionPracticed(r.Context(), owner, skillID, questionID, body.Practiced)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "tech prep question update failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	httputil.WriteJSON(w, http.StatusOK, TechPrepSkillResponse{Skill: saved})
}

func (h *Handler) handlePostTechPrepAttempt(w http.ResponseWriter, r *http.Request) {
	viewer, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.techPrepStore(w)
	if !ok {
		return
	}
	var body struct {
		SkillID         string `json:"skillId"`
		Mode            string `json:"mode"`
		Score           int    `json:"score"`
		Total           int    `json:"total"`
		DurationSeconds int    `json:"durationSeconds"`
	}
	if !decode(w, r, &body) {
		return
	}
	skillID, valid := validTechPrepID(body.SkillID, maxTechPrepSkillID)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid skill id")
		return
	}
	if !validTechPrepMode(body.Mode) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid drill mode")
		return
	}
	if body.Total < 1 || body.Total > maxTechPrepAttemptTotal || body.Score < 0 || body.Score > body.Total {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid score or total")
		return
	}
	if body.DurationSeconds < 0 || body.DurationSeconds > maxTechPrepAttemptDuration {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid durationSeconds")
		return
	}
	if body.Mode == techPrepModeTimedDrill || body.Mode == techPrepModeIncident {
		hasPro, code, msg := h.viewerHasCompanyLoops(r.Context(), viewer)
		if code != 0 {
			httputil.WriteErr(w, code, msg)
			return
		}
		if !hasPro {
			httputil.WriteErr(w, http.StatusForbidden, "pro required for timed interview and incident drills")
			return
		}
	}
	created, stats, skillState, err := store.InsertTechPrepAttempt(r.Context(), viewer.ID, TechPrepAttemptDTO{
		SkillID:         skillID,
		Mode:            body.Mode,
		Score:           body.Score,
		Total:           body.Total,
		DurationSeconds: body.DurationSeconds,
	})
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "tech prep attempt save failed")
		return
	}
	h.recordActivityDay(r.Context(), viewer.ID, ActivityAttempt)
	httputil.WriteJSON(w, http.StatusCreated, TechPrepAttemptResponse{
		Attempt: created,
		Stats:   stats,
		Skill:   skillState,
	})
}
