package content

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5/pgconn"
)

// decodeJSON reads exactly one JSON value. The server-wide MaxBytesReader caps
// the body; hitting it is answered 413, not "invalid json", so an editor saving
// an oversized lesson or problem is told what actually went wrong.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	decoder := json.NewDecoder(r.Body)
	var raw json.RawMessage
	err := decoder.Decode(&raw)
	if err == nil {
		if trailing := decoder.Decode(&struct{}{}); !errors.Is(trailing, io.EOF) {
			err = trailing
			if err == nil {
				err = errors.New("trailing json")
			}
		}
	}
	// Postgres text and jsonb refuse \u0000 and lone surrogates.
	if err == nil {
		raw, err = database.JSONBSafe(raw)
	}
	if err == nil {
		err = json.Unmarshal(raw, dst)
	}
	if err == nil {
		return true
	}
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		return false
	}
	httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
	return false
}

func writeOK(w http.ResponseWriter) {
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func writeNotFoundIf(w http.ResponseWriter, ok bool, err error) bool {
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "operation failed")
		return true
	}
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return true
	}
	return false
}

func writeBadRequest(w http.ResponseWriter, err error) bool {
	if err == nil {
		return false
	}
	httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
	return true
}

// conflictIfExists is the create path's early answer for an id that already
// exists (409). It is not the guard: two creates can both pass it, so the store
// re-checks inside its create transaction (ensureContentIDFree) and the handler
// maps that refusal through writeCreateConflict.
func (h *Handler) conflictIfExists(w http.ResponseWriter, r *http.Request, entity, id string) bool {
	exists, err := h.repo.RowExists(r.Context(), entity, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create failed")
		return true
	}
	if exists {
		httputil.WriteErr(w, http.StatusConflict, "an item with this id already exists")
		return true
	}
	return false
}

// foreignKeyViolation reports a write that named a parent row (courseId,
// problemId) that does not exist: a client error, not a server fault.
func foreignKeyViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503"
}

func normalizeItemInput(body *ItemInput, idFallback string) error {
	kind, err := normalizeOptionalKind(body.Kind)
	if err != nil {
		return err
	}
	body.Kind = kind
	diff, err := normalizeOptionalDifficulty(body.Difficulty)
	if err != nil {
		return err
	}
	body.Difficulty = diff
	role, err := normalizeOptionalCurriculumRole(body.CurriculumRole)
	if err != nil {
		return err
	}
	body.CurriculumRole = role
	skillIDs, err := normalizeStringList(body.SkillIDs, "skillIds", 100, 120)
	if err != nil {
		return err
	}
	body.SkillIDs = skillIDs
	objectives, err := normalizeStringList(body.LearningObjectives, "learningObjectives", 100, 500)
	if err != nil {
		return err
	}
	body.LearningObjectives = objectives
	if body.ContentVersion != nil {
		version := strings.TrimSpace(*body.ContentVersion)
		if version == "" {
			return errors.New("contentVersion must be non-empty")
		}
		if len(version) > 120 {
			return errors.New("contentVersion may contain at most 120 characters")
		}
		body.ContentVersion = &version
	}
	if body.PassPct != nil {
		if *body.PassPct != 100 {
			return errors.New("passPct must be 100 for quiz items")
		}
		if body.Kind != nil && *body.Kind != "quiz" {
			return errors.New("passPct is only valid for quiz items")
		}
	}
	if body.Kind != nil && *body.Kind == "quiz" && body.PassPct == nil {
		passPct := 100
		body.PassPct = &passPct
	}
	if body.Title != nil {
		t := sanitizeTitle(*body.Title, idFallback)
		body.Title = &t
	}
	if body.TopicID != nil {
		tid := sanitizeID(*body.TopicID)
		if tid == "" {
			body.TopicID = nil
		} else {
			body.TopicID = &tid
		}
	}
	if body.ProblemID != nil {
		pid := sanitizeID(*body.ProblemID)
		if pid == "" {
			empty := ""
			body.ProblemID = &empty // explicit clear
		} else {
			body.ProblemID = &pid
		}
	}
	if len(body.LessonBody) > 0 {
		body.LessonBody = sanitizeLessonBodyHTML(body.LessonBody)
	}
	return nil
}

func normalizeProblemInput(body *ProblemInput, idFallback string) error {
	if body.Title != "" {
		body.Title = sanitizeTitle(body.Title, idFallback)
	}
	diff, err := normalizeOptionalDifficulty(body.Difficulty)
	if err != nil {
		return err
	}
	body.Difficulty = diff
	if body.SourceURL != nil {
		sourceURL := strings.TrimSpace(*body.SourceURL)
		if sourceURL == "" {
			body.SourceURL = nil
		} else if !isProductOwnedSourceURL(sourceURL) {
			return errors.New("sourceUrl must use a product-owned URL")
		} else {
			body.SourceURL = &sourceURL
		}
	}
	tags, err := normalizeStringList(body.Tags, "tags", 100, 120)
	if err != nil {
		return err
	}
	body.Tags = tags
	if body.PluginID != nil {
		p := sanitizeID(*body.PluginID)
		body.PluginID = &p
	}
	for i := range body.Solutions {
		lang := strings.TrimSpace(body.Solutions[i].Language)
		if err := validateSolutionLanguage(lang); err != nil {
			return err
		}
		body.Solutions[i].Language = lang
	}
	return nil
}

func isProductOwnedSourceURL(value string) bool {
	parsed, err := url.Parse(value)
	if err != nil || parsed.Hostname() == "" || parsed.User != nil ||
		(parsed.Scheme != "http" && parsed.Scheme != "https") {
		return false
	}
	host := strings.ToLower(strings.TrimSuffix(parsed.Hostname(), "."))
	if host == "linearbits.com" || host == "linearpad.linearbits.com" {
		return true
	}
	appURL, err := url.Parse(config.LoadOrigins().AppURL)
	return err == nil && appURL.User == nil && parsed.Scheme == appURL.Scheme &&
		strings.EqualFold(parsed.Host, appURL.Host)
}

func normalizeQuestionInput(body *QuestionInput, questionID string) error {
	body.Prompt = strings.TrimSpace(body.Prompt)
	difficulty, err := normalizeOptionalDifficulty(body.Difficulty)
	if err != nil {
		return err
	}
	body.Difficulty = difficulty
	if body.ProblemID != nil {
		problemID := sanitizeID(*body.ProblemID)
		if problemID == "" {
			return errors.New("problemId must be non-empty")
		}
		body.ProblemID = &problemID
	}
	seenIDs := make(map[string]struct{}, len(body.Choices))
	for i := range body.Choices {
		body.Choices[i].Label = strings.TrimSpace(body.Choices[i].Label)
		body.Choices[i].Icon = strings.TrimSpace(body.Choices[i].Icon)
		body.Choices[i].ID = sanitizeID(body.Choices[i].ID)
		if body.Choices[i].ID == "" {
			body.Choices[i].ID = questionID + "#" + strconv.Itoa(i)
		}
		if _, exists := seenIDs[body.Choices[i].ID]; exists {
			return errors.New("choice ids must be unique")
		}
		seenIDs[body.Choices[i].ID] = struct{}{}
	}
	return validateQuestionChoices(body.Choices)
}

// ---- Courses ----

func (h *Handler) handleCreateCourse(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body CourseInput
	if !decodeJSON(w, r, &body) {
		return
	}
	body.ID = sanitizeID(body.ID)
	body.Title = sanitizeTitle(body.Title, body.ID)
	if body.ID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id required")
		return
	}
	if h.conflictIfExists(w, r, "course", body.ID) {
		return
	}
	c, err := h.repo.UpsertCourse(r.Context(), body)
	if writeCreateConflict(w, err) {
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create failed")
		return
	}
	h.recordContentAudit(actor, r, "create", "courses", c.ID, c.Title)
	httputil.WriteJSON(w, http.StatusOK, c)
}

func (h *Handler) handleUpdateCourse(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body CourseInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if body.Title != "" {
		body.Title = sanitizeTitle(body.Title, id)
	}
	if body.ExpectedUpdatedAt == nil {
		logUnversionedContentWrite("courses", id)
	}
	c, err := h.repo.UpdateCourse(r.Context(), id, body)
	if errors.Is(err, errContentStale) {
		writeContentStale(w, "course", nil)
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	if c == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.recordContentAudit(actor, r, "update", "courses", c.ID, c.Title)
	httputil.WriteJSON(w, http.StatusOK, c)
}

func (h *Handler) handleDeleteCourse(w http.ResponseWriter, r *http.Request) {
	actor, allowed := h.deleteAdminProfile(w, r)
	if !allowed {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.deleteContentWithAudit(actor, r, "courses", id, h.repo.DeleteCourse)
	if errors.Is(err, errContentHasLiveChildren) {
		httputil.WriteErr(w, http.StatusConflict, "archive this course first: deleting it also deletes every topic, item, revision and learner progress row under it")
		return
	}
	if writeNotFoundIf(w, ok, err) {
		return
	}
	writeOK(w)
}

func (h *Handler) handleArchiveCourse(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.ArchiveCourse(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "archive", "courses", id, "")
	writeOK(w)
}

func (h *Handler) handleUnarchiveCourse(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.UnarchiveCourse(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "unarchive", "courses", id, "")
	writeOK(w)
}

// ---- Topics ----

func (h *Handler) handleCreateTopic(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body TopicInput
	if !decodeJSON(w, r, &body) {
		return
	}
	body.ID = sanitizeID(body.ID)
	body.CourseID = sanitizeID(body.CourseID)
	body.Title = sanitizeTitle(body.Title, body.ID)
	if body.ID == "" || body.CourseID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id and courseId required")
		return
	}
	if h.conflictIfExists(w, r, "topic", body.ID) {
		return
	}
	t, err := h.repo.UpsertTopic(r.Context(), body)
	if foreignKeyViolation(err) {
		httputil.WriteErr(w, http.StatusBadRequest, "courseId does not exist")
		return
	}
	if writeCreateConflict(w, err) {
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create failed")
		return
	}
	h.recordContentAudit(actor, r, "create", "topics", t.ID, t.Title)
	httputil.WriteJSON(w, http.StatusOK, t)
}

func (h *Handler) handleUpdateTopic(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body TopicInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if body.Title != "" {
		body.Title = sanitizeTitle(body.Title, id)
	}
	if body.CourseID != "" {
		body.CourseID = sanitizeID(body.CourseID)
	}
	t, err := h.repo.UpdateTopic(r.Context(), id, body)
	if foreignKeyViolation(err) {
		httputil.WriteErr(w, http.StatusBadRequest, "courseId does not exist")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	if t == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.recordContentAudit(actor, r, "update", "topics", t.ID, t.Title)
	httputil.WriteJSON(w, http.StatusOK, t)
}

func (h *Handler) handleDeleteTopic(w http.ResponseWriter, r *http.Request) {
	actor, allowed := h.deleteAdminProfile(w, r)
	if !allowed {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.deleteContentWithAudit(actor, r, "topics", id, h.repo.DeleteTopic)
	if errors.Is(err, errContentHasLiveChildren) {
		httputil.WriteErr(w, http.StatusConflict, "archive this topic first: deleting it also deletes every item, revision and learner progress row under it")
		return
	}
	if writeNotFoundIf(w, ok, err) {
		return
	}
	writeOK(w)
}

func (h *Handler) handleArchiveTopic(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.ArchiveTopic(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "archive", "topics", id, "")
	writeOK(w)
}

func (h *Handler) handleUnarchiveTopic(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.UnarchiveTopic(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "unarchive", "topics", id, "")
	writeOK(w)
}
