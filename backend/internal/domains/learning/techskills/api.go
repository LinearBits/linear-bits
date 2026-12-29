package techskills

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// tech_skills.json is copied from the pinned @linearbits/encyclopedia release
// (`npm run export-tech-skills`) and used before a fresh database is initialized.
//
//go:embed tech_skills.json
var techSkillsJSON []byte

const (
	maxLookupNames   = 40
	maxJSONBodyBytes = 1 << 20
)

var ErrTooManyLookupNames = errors.New("too many tech-skill lookup names")

// Store defines the data access this domain needs.
type Store interface {
	// Catalog returns nil only before the embedded catalog has been seeded.
	// An edited catalog with no remaining skills is an authoritative empty list.
	Catalog(ctx context.Context) (*Catalog, error)
}

// Handler serves public reads and authenticated content-editor operations.
type Handler struct {
	repo            Store
	auth            identitykit.Authenticator
	flags           featureflags.Gate
	cache           catalogCache
	embeddedCatalog embeddedCatalogCache

	incidentAccess IncidentAccess
}

// HandlerOption / Option configures an optional Handler dependency.
type Option func(*Handler)

// WithFeatureGate wires the release flag gate for public tech-skills reads.
func WithFeatureGate(flags featureflags.Gate) Option {
	return func(h *Handler) { h.flags = flags }
}

func (h *Handler) publicFeature(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !featureflags.Enabled(r.Context(), h.flags, featureflags.Tech) {
			w.Header().Set("Retry-After", "60")
			httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
			return
		}
		next(w, r)
	}
}

// NewHandler constructs a techskills Handler. auth may be nil (reads still work).
func NewHandler(repo Store, auth identitykit.Authenticator, opts ...Option) *Handler {
	h := &Handler{repo: repo, auth: auth}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

// Register mounts the read and admin routes.
//
// Policy for the `tech` release flag (defaultOn false, failureMode closed):
//
//	closed:	the four public reads. /learn/tech is a preview surface, so with the
//		flag down the encyclopedia — and the resume/interview lookups fed
//		from the same catalog — answer 503 rather than serve a page nothing
//		advertises.
//	open:	the authenticated admin read and six admin writes, so editors can
//		prepare the catalog before the public surface ships.
//
// TestAdminWritesStayReachableWithTheTechFlagOff pins that asymmetry.
func (h *Handler) Register(mux httproute.Router) {
	// The catalog, skill and lookup reads treat the session as optional: a
	// signed-in caller with incident access sees the unredacted playbooks.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated), httproute.Free())
	open := httproute.With(mux, httproute.Access(httproute.Public), httproute.Free())
	delegated.HandleFunc("GET /api/tech-skills", h.publicFeature(h.handleCatalog))
	// The guard words its refusal the way viewerProfile does.
	admin := httproute.With(mux, httproute.Access(httproute.Staff),
		httproute.Denied("content access required"))
	admin.HandleFunc("GET /api/admin/tech-skills", h.handleAdminCatalog)
	open.HandleFunc("GET /api/tech-skills/categories", h.publicFeature(h.handleCategories))
	delegated.HandleFunc("POST /api/tech-skills/lookup", h.publicFeature(h.handleLookup))
	open.HandleFunc("POST /api/tech-skills/skill-prep", h.publicFeature(h.handleSkillPrep))
	open.HandleFunc("POST /api/tech-skills/skill-prep/evaluate", h.publicFeature(h.handleEvaluateSkillAnswer))
	h.registerQuestionSets(mux)

	// Admin CRUD (content-editor gated; the two deletes additionally require
	// content delete). Registered before the {id} read route so the more
	// specific method+path patterns win where they overlap.
	// The handler's own check (CanEditContent) decides the module grant.
	editor := httproute.With(mux, httproute.Access(httproute.User), httproute.Free())
	editor.HandleFunc("POST /api/tech-skills", h.invalidatesCatalog(h.handleCreateSkill))
	editor.HandleFunc("PUT /api/tech-skills/{id}", h.invalidatesCatalog(h.handleUpdateSkill))
	editor.HandleFunc("DELETE /api/tech-skills/{id}", h.invalidatesCatalog(h.handleDeleteSkill))
	editor.HandleFunc("POST /api/tech-skills/categories", h.invalidatesCatalog(h.handleCreateCategory))
	editor.HandleFunc("PUT /api/tech-skills/categories/{id}", h.invalidatesCatalog(h.handleUpdateCategory))
	editor.HandleFunc("DELETE /api/tech-skills/categories/{id}", h.invalidatesCatalog(h.handleDeleteCategory))

	delegated.HandleFunc("GET /api/tech-skills/{id}", h.publicFeature(h.handleSkill))
}

// LookupSkills resolves canonical/alias/lexicon/id names to KB entries.
// Exposed for cross-package composition (e.g. the jobs
// interview prep plan). Unmatched names map to nil.
func (h *Handler) LookupSkills(ctx context.Context, names []string) (map[string]*Skill, error) {
	if len(names) > maxLookupNames {
		return nil, ErrTooManyLookupNames
	}
	snap, err := h.publicCatalog(ctx)
	if err != nil {
		return nil, err
	}
	out := make(map[string]*Skill, len(names))
	for _, raw := range names {
		key := strings.ToLower(strings.TrimSpace(raw))
		if key == "" {
			continue
		}
		out[raw] = cloneSkill(snap.full.lookup[key])
	}
	return out, nil
}

func (h *Handler) resolveCatalog(ctx context.Context) (*Catalog, error) {
	if h.repo != nil {
		data, err := h.repo.Catalog(ctx)
		if err != nil {
			return nil, err
		}
		if data != nil {
			if data.Categories == nil {
				data.Categories = []Category{}
			}
			if data.Skills == nil {
				data.Skills = []Skill{}
			}
			h.hydrateMissingStructuredDefaults(data)
			return data, nil
		}
	}
	// Fresh database bootstrap, before any content editor writes.
	return h.embeddedCatalog.load()
}

// hydrateMissingStructuredDefaults fills newly introduced structured fields
// (interviewQuestions, resumeSignals, scaleProfile, incidentPlaybooks,
// courseLinks) from the embedded catalog only when an existing database row
// has not stored values yet, preserving all admin edits.
func (h *Handler) hydrateMissingStructuredDefaults(catalog *Catalog) {
	if catalog == nil || len(catalog.Skills) == 0 {
		return
	}
	embedded, err := h.embeddedCatalog.load()
	if err != nil || embedded == nil {
		return
	}
	byID := make(map[string]*Skill, len(embedded.Skills))
	for i := range embedded.Skills {
		byID[embedded.Skills[i].ID] = &embedded.Skills[i]
	}
	for i := range catalog.Skills {
		dst := &catalog.Skills[i]
		src := byID[dst.ID]
		if src == nil {
			continue
		}
		if len(dst.InterviewQuestions) == 0 && len(src.InterviewQuestions) > 0 {
			dst.InterviewQuestions = src.InterviewQuestions
		}
		if dst.ResumeSignals == nil && src.ResumeSignals != nil {
			dst.ResumeSignals = src.ResumeSignals
		}
		if dst.ScaleProfile == nil && src.ScaleProfile != nil {
			dst.ScaleProfile = src.ScaleProfile
		}
		if len(dst.IncidentPlaybooks) == 0 && len(src.IncidentPlaybooks) > 0 {
			dst.IncidentPlaybooks = src.IncidentPlaybooks
		}
		if len(dst.CourseLinks) == 0 && len(src.CourseLinks) > 0 {
			dst.CourseLinks = src.CourseLinks
		}
		dst.normalize()
	}
}

func setCatalogNoStore(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-store")
}

// handleAdminCatalog reads the database directly so an editor sees its own
// write even when another replica made it.
func (h *Handler) handleAdminCatalog(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	catalog, err := h.resolveCatalog(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "tech skills unavailable")
		return
	}
	setCatalogNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, catalog)
}

func (h *Handler) handleCatalog(w http.ResponseWriter, r *http.Request) {
	snap, err := h.publicCatalog(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "tech skills unavailable")
		return
	}
	setViewerNoStore(w)
	writeJSONBytes(w, h.viewFor(r, snap).catalogJSON)
}

func (h *Handler) handleCategories(w http.ResponseWriter, r *http.Request) {
	snap, err := h.publicCatalog(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "tech skills unavailable")
		return
	}
	setCatalogNoStore(w)
	writeJSONBytes(w, snap.categoriesJSON)
}

func (h *Handler) handleSkill(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	snap, err := h.publicCatalog(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "tech skills unavailable")
		return
	}
	if skill := h.viewFor(r, snap).byID[id]; skill != nil {
		setViewerNoStore(w)
		httputil.WriteJSON(w, http.StatusOK, skill)
		return
	}
	httputil.WriteErr(w, http.StatusNotFound, "tech skill not found")
}

func (h *Handler) handleLookup(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Names []string `json:"names"`
	}
	if !decodeJSONRequest(w, r, &body) {
		return
	}
	if len(body.Names) > maxLookupNames {
		httputil.WriteErr(w, http.StatusBadRequest, "at most 40 names are allowed")
		return
	}
	snap, err := h.publicCatalog(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "tech skills unavailable")
		return
	}
	byLower := h.viewFor(r, snap).lookup

	results := make(map[string]*Skill, len(body.Names))
	for _, raw := range body.Names {
		key := strings.ToLower(strings.TrimSpace(raw))
		if key == "" {
			continue
		}
		results[raw] = byLower[key] // nil when unmatched
	}
	setViewerNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, LookupResult{Results: results})
}

// buildLookupIndex maps lower(name), lower(lexiconName), and lower(alias) → skill.
func buildLookupIndex(catalog *Catalog) map[string]*Skill {
	if catalog == nil {
		return map[string]*Skill{}
	}
	index := make(map[string]*Skill, len(catalog.Skills)*2)
	for i := range catalog.Skills {
		s := &catalog.Skills[i]
		add := func(v string) {
			v = strings.ToLower(strings.TrimSpace(v))
			if v != "" {
				if _, exists := index[v]; !exists {
					index[v] = s
				}
			}
		}
		add(s.Name)
		add(s.LexiconName)
		add(s.ID)
		for _, a := range s.Aliases {
			add(a)
		}
	}
	return index
}

type embeddedCatalogCache struct {
	once sync.Once
	data Catalog
	err  error
}

func (c *embeddedCatalogCache) load() (*Catalog, error) {
	c.once.Do(func() {
		c.data, c.err = parseEmbeddedCatalog(techSkillsJSON)
	})
	if c.err != nil {
		return nil, c.err
	}
	return cloneCatalog(&c.data), nil
}

// ValidateEmbeddedCatalog verifies the bootstrap catalog before the service
// starts accepting traffic.
func ValidateEmbeddedCatalog() error {
	_, err := parseEmbeddedCatalog(techSkillsJSON)
	return err
}

func parseEmbeddedCatalog(body []byte) (Catalog, error) {
	var data Catalog
	if err := json.Unmarshal(body, &data); err != nil {
		return Catalog{}, fmt.Errorf("parse embedded tech skills catalog: %w", err)
	}
	if len(data.Categories) == 0 {
		return Catalog{}, errors.New("embedded tech skills catalog has no categories")
	}
	if len(data.Skills) == 0 {
		return Catalog{}, errors.New("embedded tech skills catalog has no skills")
	}

	categoryIDs := make(map[string]struct{}, len(data.Categories))
	for i := range data.Categories {
		id := strings.TrimSpace(data.Categories[i].ID)
		if id == "" {
			return Catalog{}, fmt.Errorf("embedded tech skills category %d has a blank id", i)
		}
		if _, exists := categoryIDs[id]; exists {
			return Catalog{}, fmt.Errorf("embedded tech skills catalog has duplicate category id %q", id)
		}
		categoryIDs[id] = struct{}{}
	}

	skillIDs := make(map[string]struct{}, len(data.Skills))
	for i := range data.Skills {
		id := strings.TrimSpace(data.Skills[i].ID)
		if id == "" {
			return Catalog{}, fmt.Errorf("embedded tech skill %d has a blank id", i)
		}
		if _, exists := skillIDs[id]; exists {
			return Catalog{}, fmt.Errorf("embedded tech skills catalog has duplicate skill id %q", id)
		}
		skillIDs[id] = struct{}{}
	}
	for i := range data.Skills {
		skill := &data.Skills[i]
		seenCategoryIDs := make(map[string]struct{}, len(skill.CategoryIDs))
		for _, rawCategoryID := range skill.CategoryIDs {
			categoryID := strings.TrimSpace(rawCategoryID)
			if categoryID == "" {
				return Catalog{}, fmt.Errorf("embedded tech skill %q references a blank category id", skill.ID)
			}
			if _, exists := seenCategoryIDs[categoryID]; exists {
				return Catalog{}, fmt.Errorf("embedded tech skill %q repeats category id %q", skill.ID, categoryID)
			}
			seenCategoryIDs[categoryID] = struct{}{}
			if _, exists := categoryIDs[categoryID]; !exists {
				return Catalog{}, fmt.Errorf("embedded tech skill %q references unknown category id %q", skill.ID, categoryID)
			}
		}
		seenRelatedIDs := make(map[string]struct{}, len(skill.Related))
		for _, relation := range skill.Related {
			relatedID := strings.TrimSpace(relation.ToID)
			if relatedID == "" {
				return Catalog{}, fmt.Errorf("embedded tech skill %q has a relation with a blank target id", skill.ID)
			}
			if _, exists := seenRelatedIDs[relatedID]; exists {
				return Catalog{}, fmt.Errorf("embedded tech skill %q repeats related skill id %q", skill.ID, relatedID)
			}
			seenRelatedIDs[relatedID] = struct{}{}
			if _, exists := skillIDs[relatedID]; !exists {
				return Catalog{}, fmt.Errorf("embedded tech skill %q references unknown related skill id %q", skill.ID, relatedID)
			}
		}
		data.Skills[i].normalize()
	}
	return data, nil
}

func decodeJSONRequest(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxJSONBodyBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request body too large")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid request body")
		}
		return false
	}
	var trailing any
	if err := decoder.Decode(&trailing); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "request body must contain one JSON value")
		return false
	}
	return true
}

func cloneCatalog(src *Catalog) *Catalog {
	if src == nil {
		return nil
	}
	out := &Catalog{
		Categories: append([]Category(nil), src.Categories...),
		Skills:     make([]Skill, len(src.Skills)),
	}
	if out.Categories == nil {
		out.Categories = []Category{}
	}
	for i := range src.Skills {
		out.Skills[i] = *cloneSkill(&src.Skills[i])
	}
	return out
}

func cloneSkill(src *Skill) *Skill {
	if src == nil {
		return nil
	}
	out := *src
	out.CategoryIDs = append([]string(nil), src.CategoryIDs...)
	out.Aliases = append([]string(nil), src.Aliases...)
	out.WhenToUse = append([]string(nil), src.WhenToUse...)
	out.WhenNot = append([]string(nil), src.WhenNot...)
	out.Pitfalls = append([]Pitfall(nil), src.Pitfalls...)
	out.InterviewAngles = append([]InterviewAngle(nil), src.InterviewAngles...)
	if src.InterviewQuestions != nil {
		out.InterviewQuestions = make([]CuratedInterviewQuestion, len(src.InterviewQuestions))
		for i, q := range src.InterviewQuestions {
			q.KeyPoints = append([]string(nil), q.KeyPoints...)
			q.RedFlags = append([]string(nil), q.RedFlags...)
			q.FollowUps = append([]string(nil), q.FollowUps...)
			if q.Roles != nil {
				q.Roles = append([]string(nil), q.Roles...)
			}
			out.InterviewQuestions[i] = q
		}
	}
	if src.ResumeSignals != nil {
		rs := *src.ResumeSignals
		rs.TypicalRoles = append([]string(nil), rs.TypicalRoles...)
		rs.StrongBulletPatterns = append([]string(nil), rs.StrongBulletPatterns...)
		rs.WeakBulletFlags = append([]string(nil), rs.WeakBulletFlags...)
		rs.VerificationHints = append([]string(nil), rs.VerificationHints...)
		rs.ATSAliases = append([]string(nil), rs.ATSAliases...)
		if rs.ExpertiseLevels != nil {
			levels := make([]ExpertiseLevel, len(rs.ExpertiseLevels))
			for i, lvl := range rs.ExpertiseLevels {
				lvl.Signals = append([]string(nil), lvl.Signals...)
				levels[i] = lvl
			}
			rs.ExpertiseLevels = levels
		}
		out.ResumeSignals = &rs
	}
	out.CheatSheet = append([]CheatSheetEntry(nil), src.CheatSheet...)
	out.UsageExamples = append([]UsageExample(nil), src.UsageExamples...)
	out.ReviewPoints = append([]ReviewPoint(nil), src.ReviewPoints...)
	out.ProductionChecklist = append([]string(nil), src.ProductionChecklist...)
	if src.ScaleProfile != nil {
		sp := *src.ScaleProfile
		out.ScaleProfile = &sp
	}
	out.IncidentPlaybooks = append([]IncidentPlaybook(nil), src.IncidentPlaybooks...)
	out.CourseLinks = append([]CourseBridge(nil), src.CourseLinks...)
	out.Related = append([]Relation(nil), src.Related...)
	out.Metadata = append(json.RawMessage(nil), src.Metadata...)
	out.normalize()
	return &out
}
