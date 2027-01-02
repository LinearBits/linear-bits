package techskills

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// techSkillIDPattern is the id a new skill or category may take: it becomes a
// path segment (/api/tech-skills/{id}), so no '/', '#', '?' or spaces.
var techSkillIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9._+-]{0,79}$`)

// Bounds on the fields every public catalog payload repeats per skill.
const (
	maxSkillNameRunes    = 120
	maxSkillSummaryRunes = 500
	maxSkillAliases      = 30
	maxSkillAliasRunes   = 80
	maxSkillCategories   = 20
	maxSkillRelations    = 50
	maxSkillQuestions    = 40
	maxSkillIncidents    = 20
	maxSkillCourseLinks  = 20
)

// writeStore is the admin write surface, type-asserted from the repository so
// the read Store interface (and the nil-repo read tests) stay unchanged.
type writeStore interface {
	SkillExists(ctx context.Context, id string) (bool, error)
	SeedCatalogIfEmpty(ctx context.Context, catalog *Catalog) error
	UpsertSkill(ctx context.Context, in SkillInput) (*Skill, error)
	DeleteSkill(ctx context.Context, id string) (bool, error)
	CreateCategory(ctx context.Context, in CategoryInput) (*Category, error)
	CategoryExists(ctx context.Context, id string) (bool, error)
	UpsertCategory(ctx context.Context, in CategoryInput) (*Category, error)
	DeleteCategory(ctx context.Context, id string) (bool, error)
}

type createSkillStore interface {
	CreateSkill(ctx context.Context, in SkillInput) (*Skill, error)
}

type updateSkillStore interface {
	UpdateSkill(ctx context.Context, in SkillInput) (*Skill, error)
}

func (h *Handler) adminProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.profileWith(w, r, (*identitykit.Profile).CanEditContent, "content editor required")
}

// viewerProfile gates the admin catalog read at Content Studio `view`. The
// console lists the knowledge base to a view-only operator with the write
// controls hidden; gating the read on CanEditContent turned that panel into
// "Could not load" for every view grant.
func (h *Handler) viewerProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.profileWith(w, r, func(p *identitykit.Profile) bool {
		return p.CanViewModule(identitykit.ModuleContent)
	}, "content access required")
}

func (h *Handler) profileWith(
	w http.ResponseWriter, r *http.Request, allowed func(*identitykit.Profile) bool, denied string,
) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	if !allowed(p) {
		httputil.WriteErr(w, http.StatusForbidden, denied)
		return nil, false
	}
	return p, true
}

// deleteAdminProfile is the gate for the two destructive routes, mirroring
// internal/content's deleteAdminProfile. CanEditContent is CanManageModule
// ("content") and includes the legacy `editor` role; CanDeleteContent excludes
// it. Every other Content Studio delete already uses the stricter check, and the
// console hides delete behind `content:delete`, which is false for an editor —
// so gating both deletes on CanEditContent let an editor destroy rows through a
// button the console never offered them.
func (h *Handler) deleteAdminProfile(w http.ResponseWriter, r *http.Request) bool {
	p, ok := h.adminProfile(w, r)
	if !ok {
		return false
	}
	if !p.CanDeleteContent() {
		httputil.WriteErr(w, http.StatusForbidden, "only a full admin can delete content")
		return false
	}
	return true
}

func (h *Handler) writeRepo(w http.ResponseWriter) (writeStore, bool) {
	store, ok := h.repo.(writeStore)
	if !ok {
		httputil.WriteErr(w, http.StatusInternalServerError, "store unavailable")
		return nil, false
	}
	return store, true
}

// ensureSeeded materializes the embedded catalog before the first edit.
func (h *Handler) ensureSeeded(store writeStore, r *http.Request) error {
	embedded, err := h.embeddedCatalog.load()
	if err != nil {
		return err
	}
	return store.SeedCatalogIfEmpty(r.Context(), embedded)
}

func (h *Handler) handleCreateSkill(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	store, ok := h.writeRepo(w)
	if !ok {
		return
	}
	var in SkillInput
	if !decodeJSONRequest(w, r, &in) {
		return
	}
	normalizeSkillInput(&in)
	if !validateSkill(w, in) {
		return
	}
	if !techSkillIDPattern.MatchString(in.ID) {
		httputil.WriteErr(w, http.StatusBadRequest, "id must be lowercase letters, digits, '.', '_', '+' or '-'")
		return
	}
	if err := h.ensureSeeded(store, r); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "seed failed")
		return
	}
	var skill *Skill
	var err error
	if creator, supported := store.(createSkillStore); supported {
		skill, err = creator.CreateSkill(r.Context(), in)
	} else {
		var exists bool
		exists, err = store.SkillExists(r.Context(), in.ID)
		if err == nil && exists {
			err = ErrSkillAlreadyExists
		} else if err == nil {
			skill, err = store.UpsertSkill(r.Context(), in)
		}
	}
	if err != nil {
		if errors.Is(err, ErrSkillAlreadyExists) {
			httputil.WriteErr(w, http.StatusConflict, "a skill with that id already exists")
			return
		}
		writeMutationError(w, err, "could not save skill")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, skill)
}

func (h *Handler) handleUpdateSkill(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	store, ok := h.writeRepo(w)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" || !utf8.ValidString(id) || strings.ContainsRune(id, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "skill id is required")
		return
	}
	var in SkillInput
	if !decodeJSONRequest(w, r, &in) {
		return
	}
	in.ID = id // the path owns the id
	normalizeSkillInput(&in)
	if !validateSkill(w, in) {
		return
	}
	if err := h.ensureSeeded(store, r); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "seed failed")
		return
	}
	var skill *Skill
	var err error
	if updater, supported := store.(updateSkillStore); supported {
		skill, err = updater.UpdateSkill(r.Context(), in)
	} else {
		skill, err = store.UpsertSkill(r.Context(), in)
	}
	if err != nil {
		if errors.Is(err, ErrSkillNotFound) {
			httputil.WriteErr(w, http.StatusNotFound, "skill not found")
			return
		}
		writeMutationError(w, err, "could not save skill")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, skill)
}

func (h *Handler) handleDeleteSkill(w http.ResponseWriter, r *http.Request) {
	if !h.deleteAdminProfile(w, r) {
		return
	}
	store, ok := h.writeRepo(w)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" || !utf8.ValidString(id) || strings.ContainsRune(id, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "skill id is required")
		return
	}
	if err := h.ensureSeeded(store, r); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "seed failed")
		return
	}
	deleted, err := store.DeleteSkill(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "skill not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// handleCreateCategory answers 409 for an id that already exists. It used to
// share the upsert with PUT, so "creating" a category under a taken id silently
// replaced that category's title, summary, icon, and order; the console could
// only guard the ids it happened to have loaded.
func (h *Handler) handleCreateCategory(w http.ResponseWriter, r *http.Request) {
	h.writeCategory(w, r, "", func(store writeStore, in CategoryInput) (*Category, error) {
		return store.CreateCategory(r.Context(), in)
	})
}

// handleUpdateCategory edits the category the path names; the path owns the id.
func (h *Handler) handleUpdateCategory(w http.ResponseWriter, r *http.Request) {
	h.writeCategory(w, r, strings.TrimSpace(r.PathValue("id")),
		func(store writeStore, in CategoryInput) (*Category, error) {
			return store.UpsertCategory(r.Context(), in)
		})
}

func (h *Handler) writeCategory(
	w http.ResponseWriter, r *http.Request, pathID string,
	save func(writeStore, CategoryInput) (*Category, error),
) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	store, ok := h.writeRepo(w)
	if !ok {
		return
	}
	var in CategoryInput
	if !decodeJSONRequest(w, r, &in) {
		return
	}
	in.ID = strings.TrimSpace(in.ID)
	in.Title = strings.TrimSpace(in.Title)
	if pathID != "" {
		in.ID = pathID
	}
	if in.ID == "" || in.Title == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id and title are required")
		return
	}
	if pathID == "" && !techSkillIDPattern.MatchString(in.ID) {
		httputil.WriteErr(w, http.StatusBadRequest, "id must be lowercase letters, digits, '.', '_', '+' or '-'")
		return
	}
	if utf8.RuneCountInString(in.Title) > maxSkillNameRunes || utf8.RuneCountInString(in.Summary) > maxSkillSummaryRunes {
		httputil.WriteErr(w, http.StatusBadRequest, "title or summary too long")
		return
	}
	if err := h.ensureSeeded(store, r); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "seed failed")
		return
	}
	// PUT upserts, so it must not mint an id POST refuses; a category created
	// before the id rule existed stays editable under its id.
	if pathID != "" && !techSkillIDPattern.MatchString(in.ID) {
		if !utf8.ValidString(in.ID) || strings.ContainsRune(in.ID, 0) {
			httputil.WriteErr(w, http.StatusBadRequest, "id must be lowercase letters, digits, '.', '_', '+' or '-'")
			return
		}
		exists, err := store.CategoryExists(r.Context(), in.ID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save category")
			return
		}
		if !exists {
			httputil.WriteErr(w, http.StatusBadRequest, "id must be lowercase letters, digits, '.', '_', '+' or '-'")
			return
		}
	}
	cat, err := save(store, in)
	if err != nil {
		if errors.Is(err, ErrCategoryAlreadyExists) {
			httputil.WriteErr(w, http.StatusConflict, "a category with that id already exists")
			return
		}
		writeMutationError(w, err, "could not save category")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, cat)
}

func (h *Handler) handleDeleteCategory(w http.ResponseWriter, r *http.Request) {
	if !h.deleteAdminProfile(w, r) {
		return
	}
	store, ok := h.writeRepo(w)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" || !utf8.ValidString(id) || strings.ContainsRune(id, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "category id is required")
		return
	}
	if err := h.ensureSeeded(store, r); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "seed failed")
		return
	}
	deleted, err := store.DeleteCategory(r.Context(), id)
	if errors.Is(err, ErrCategoryInUse) {
		httputil.WriteErr(w, http.StatusConflict, "category still has skills; move them to another category first")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "category not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func normalizeSkillInput(in *SkillInput) {
	in.ID = strings.TrimSpace(in.ID)
	in.Name = strings.TrimSpace(in.Name)
	in.Summary = strings.TrimSpace(in.Summary)
	in.CategoryIDs = cleanUniqueStrings(in.CategoryIDs, false)
	in.Aliases = cleanUniqueStrings(in.Aliases, true)
	for i := range in.Related {
		in.Related[i].ToID = strings.TrimSpace(in.Related[i].ToID)
		in.Related[i].Kind = strings.TrimSpace(in.Related[i].Kind)
		if in.Related[i].Kind == "" {
			in.Related[i].Kind = "related"
		}
	}
}

func validateSkill(w http.ResponseWriter, in SkillInput) bool {
	if in.ID == "" || in.Name == "" || in.Summary == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id, name, and summary are required")
		return false
	}
	if utf8.RuneCountInString(in.Name) > maxSkillNameRunes || utf8.RuneCountInString(in.LexiconName) > maxSkillNameRunes ||
		utf8.RuneCountInString(in.Summary) > maxSkillSummaryRunes {
		httputil.WriteErr(w, http.StatusBadRequest, "name or summary too long")
		return false
	}
	if len(in.Aliases) > maxSkillAliases || len(in.CategoryIDs) > maxSkillCategories || len(in.Related) > maxSkillRelations {
		httputil.WriteErr(w, http.StatusBadRequest, "too many aliases, categories, or relations")
		return false
	}
	if len(in.InterviewQuestions) > maxSkillQuestions || len(in.IncidentPlaybooks) > maxSkillIncidents || len(in.CourseLinks) > maxSkillCourseLinks {
		httputil.WriteErr(w, http.StatusBadRequest, "too many interview questions, incident playbooks, or course links")
		return false
	}
	seenQuestionIDs := make(map[string]struct{}, len(in.InterviewQuestions))
	for _, q := range in.InterviewQuestions {
		qid := strings.TrimSpace(q.ID)
		if qid == "" || strings.TrimSpace(q.Question) == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "interview questions require id and question text")
			return false
		}
		if _, dup := seenQuestionIDs[qid]; dup {
			httputil.WriteErr(w, http.StatusBadRequest, "duplicate interview question id")
			return false
		}
		seenQuestionIDs[qid] = struct{}{}
	}
	for _, alias := range in.Aliases {
		if utf8.RuneCountInString(alias) > maxSkillAliasRunes {
			httputil.WriteErr(w, http.StatusBadRequest, "alias too long")
			return false
		}
	}
	seenRelations := make(map[string]struct{}, len(in.Related))
	for _, rel := range in.Related {
		if rel.ToID == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "related skill ids are required")
			return false
		}
		if rel.ToID == in.ID {
			httputil.WriteErr(w, http.StatusBadRequest, "a skill cannot relate to itself")
			return false
		}
		key := rel.ToID + "\x00" + rel.Kind
		if _, exists := seenRelations[key]; exists {
			httputil.WriteErr(w, http.StatusBadRequest, "duplicate skill relation")
			return false
		}
		seenRelations[key] = struct{}{}
	}
	return true
}

func cleanUniqueStrings(values []string, foldCase bool) []string {
	if values == nil {
		return []string{}
	}
	out := make([]string, 0, len(values))
	seen := make(map[string]struct{}, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		key := value
		if foldCase {
			key = strings.ToLower(value)
		}
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, value)
	}
	return out
}

func writeMutationError(w http.ResponseWriter, err error, fallback string) {
	if code, ok := classifyMutationError(err); ok {
		switch code {
		case "23503":
			httputil.WriteErr(w, http.StatusBadRequest, "unknown category or related skill")
			return
		case "23505":
			httputil.WriteErr(w, http.StatusConflict, "conflicting catalog entry")
			return
		case "22001", "22021", "22P02", "22P05", "23502", "23514":
			httputil.WriteErr(w, http.StatusBadRequest, "invalid catalog entry")
			return
		}
	}
	httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, fallback)
}
