// Package content provides the learning catalog API — public reads plus
// admin-gated CRUD for courses, topics, items, problems, and quiz questions.
package content

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Store defines the data access methods required by this domain.
type Store interface {
	ContentCatalog(ctx context.Context) ([]ContentCourse, error)
	AdminContentCatalog(ctx context.Context) ([]ContentCourse, error)
	AdminContentCatalogSummary(ctx context.Context) (*ContentCatalogSummary, error)
	AdminCourseSources(ctx context.Context) (*AdminCourseSources, error)
	ExtensionPackOwner(ctx context.Context, table, id string) (string, error)
	PublicContentItemByID(ctx context.Context, id string) (*ContentItem, error)
	// AdminContentItemByID lazy-loads lesson_body, which AdminContentCatalog
	// omits from the tree view. The editor must call this before it can save a
	// reading/quiz item's body. See Learn infra flaw audit item 198.
	AdminContentItemByID(ctx context.Context, id string) (*ContentItem, error)
	ContentProblemByID(ctx context.Context, id string) (*ContentProblem, error)
	AdminContentProblemByID(ctx context.Context, id string) (*ContentProblem, error)
	PublicItemIDsByProblemID(ctx context.Context, problemID string) ([]string, error)
	// PublicItemIDsByProblemIDs batches placement discovery for write-path paywall
	// checks (progress/attempts/reviews sync). Keys missing from the map have no
	// published placements; a non-nil error means discovery failed entirely.
	PublicItemIDsByProblemIDs(ctx context.Context, problemIDs []string) (map[string][]string, error)
	// PublicItemKindsByIDs batches the existence+kind half of the item paywall
	// check for lesson-read sync/guest import (learning package), avoiding one
	// PublicContentItemByID query per row. Same visibility rule as
	// PublicContentItemByID; ids missing from the result are unpublished,
	// archived, or unknown.
	PublicItemKindsByIDs(ctx context.Context, ids []string) (map[string]string, error)
	RowExists(ctx context.Context, entity, id string) (bool, error)

	UpsertCourse(ctx context.Context, in CourseInput) (*ContentCourse, error)
	UpdateCourse(ctx context.Context, id string, in CourseInput) (*ContentCourse, error)
	ArchiveCourse(ctx context.Context, id string) (bool, error)
	UnarchiveCourse(ctx context.Context, id string) (bool, error)
	DeleteCourse(ctx context.Context, id string) (bool, error)

	UpsertTopic(ctx context.Context, in TopicInput) (*ContentTopic, error)
	UpdateTopic(ctx context.Context, id string, in TopicInput) (*ContentTopic, error)
	ArchiveTopic(ctx context.Context, id string) (bool, error)
	UnarchiveTopic(ctx context.Context, id string) (bool, error)
	DeleteTopic(ctx context.Context, id string) (bool, error)

	UpsertItem(ctx context.Context, in ItemInput) (*ContentItem, error)
	CreateItemWithProblem(ctx context.Context, in ItemInput) (*ContentItem, error)
	UpdateItem(ctx context.Context, id string, in ItemInput) (*ContentItem, error)
	ReorderItem(ctx context.Context, id string, delta int) (*ContentItem, error)
	ArchiveItem(ctx context.Context, id string) (bool, error)
	UnarchiveItem(ctx context.Context, id string) (bool, error)
	DeleteItem(ctx context.Context, id string) (bool, error)

	UpsertProblem(ctx context.Context, in ProblemInput) (*ContentProblem, error)
	UpdateProblem(ctx context.Context, id string, in ProblemInput) (*ContentProblem, error)
	ArchiveProblem(ctx context.Context, id string) (bool, error)
	UnarchiveProblem(ctx context.Context, id string) (bool, error)
	DeleteProblem(ctx context.Context, id string) (bool, error)

	UpsertQuestion(ctx context.Context, in QuestionInput) (*ContentQuestion, error)
	UpdateQuestion(ctx context.Context, id string, in QuestionInput) (*ContentQuestion, error)
	ArchiveQuestion(ctx context.Context, id string) (bool, error)
	UnarchiveQuestion(ctx context.Context, id string) (bool, error)
	DeleteQuestion(ctx context.Context, id string) (bool, error)

	BrowseTaxonomy(ctx context.Context) (*BrowseTaxonomy, error)
	AdminBrowseTaxonomy(ctx context.Context) (*BrowseTaxonomy, error)
	UpsertBrowseTrack(ctx context.Context, in BrowseTrackInput) (*BrowseTrack, error)
	UpdateBrowseTrack(ctx context.Context, id string, in BrowseTrackInput) (*BrowseTrack, error)
	DeleteBrowseTrack(ctx context.Context, id string) (bool, error)
	UpsertBrowseCategory(ctx context.Context, in BrowseCategoryInput) (*BrowseCategory, error)
	UpdateBrowseCategory(ctx context.Context, id string, in BrowseCategoryInput) (*BrowseCategory, error)
	ArchiveBrowseCategory(ctx context.Context, id string) (bool, error)
	UnarchiveBrowseCategory(ctx context.Context, id string) (bool, error)
	DeleteBrowseCategory(ctx context.Context, id string) (bool, error)

	ListPatternCards(ctx context.Context, includeArchived bool) ([]PatternCard, error)
	UpsertPatternCard(ctx context.Context, in PatternCardInput) (*PatternCard, error)
	UpdatePatternCard(ctx context.Context, id string, in PatternCardInput) (*PatternCard, error)
	ArchivePatternCard(ctx context.Context, id string) (bool, error)
	UnarchivePatternCard(ctx context.Context, id string) (bool, error)
	DeletePatternCard(ctx context.Context, id string) (bool, error)

	ListPatternQuests(ctx context.Context) ([]ContentPatternQuest, error)
}

type resolvedCacheEntry struct {
	res *entitlementkit.Resolved
	at  time.Time
}

const resolveCacheTTL = 45 * time.Second

// Handler serves content catalog and admin authoring endpoints.
type Handler struct {
	repo             Store
	auth             identitykit.Authenticator
	engine           *entitlement.Engine
	freeSet          FreeSet
	catalogResponses catalogResponseCache
	resolveMu        sync.Mutex
	resolveCache     map[string]resolvedCacheEntry
	publicPreviews   publicPreviewCache
	freeLanguages    freeLanguageCache
}

// freeLanguageCacheTTL bounds how long a replica keeps serving a language list
// after an admin save; the site config read behind it has its own 5s cache.
const freeLanguageCacheTTL = 5 * time.Second

// freeLanguageCache memoizes the free solution languages so stripping a
// problem's solutions does not re-read site config once per solution.
type freeLanguageCache struct {
	mu         sync.Mutex
	source     func(context.Context) []string
	at         time.Time
	langs      []string
	refreshing bool
}

// freeLanguageRefreshTimeout bounds the site-config read behind a refresh.
const freeLanguageRefreshTimeout = 2 * time.Second

// fallbackFreeLanguages matches the Site Config default.
var fallbackFreeLanguages = []string{"go", "python", "java", "typescript"}

// SetFreeSolutionLanguages wires where the free solution languages come from
// (site config). Without a source the authored solution languages are free.
func (h *Handler) SetFreeSolutionLanguages(source func(context.Context) []string) {
	h.freeLanguages.mu.Lock()
	h.freeLanguages.source = source
	h.freeLanguages.at = time.Time{}
	h.freeLanguages.mu.Unlock()
}

// freeSolutionLanguages returns the current list, refreshed at most every
// freeLanguageCacheTTL. The read runs outside the lock with its own deadline,
// and while one refresh is in flight every other caller keeps the last list,
// so a slow database never queues problem reads behind a mutex.
func (h *Handler) freeSolutionLanguages(ctx context.Context) []string {
	c := &h.freeLanguages
	c.mu.Lock()
	source, langs := c.source, c.langs
	fresh := !c.at.IsZero() && time.Since(c.at) < freeLanguageCacheTTL
	if source == nil || fresh || c.refreshing {
		c.mu.Unlock()
		if len(langs) == 0 {
			return fallbackFreeLanguages
		}
		return langs
	}
	c.refreshing = true
	c.mu.Unlock()

	var next []string
	// Deferred so a panicking source cannot leave refreshing set, which would
	// pin the last list until restart. A panic keeps the previous list.
	defer func() {
		c.mu.Lock()
		if next != nil {
			c.langs = next
		}
		c.at, c.refreshing = time.Now(), false
		c.mu.Unlock()
	}()
	readCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), freeLanguageRefreshTimeout)
	defer cancel()
	next = source(readCtx)
	if len(next) == 0 {
		next = fallbackFreeLanguages
	}
	return next
}

// IsFreeLanguage reports whether every viewer reads solutions in lang.
func (h *Handler) IsFreeLanguage(ctx context.Context, lang string) bool {
	lang = strings.ToLower(strings.TrimSpace(lang))
	if lang == "" {
		return false
	}
	return slices.Contains(h.freeSolutionLanguages(ctx), lang)
}

// NewHandler constructs a content Handler. auth may be nil (reads still work; writes will 401).
func NewHandler(repo Store, auth identitykit.Authenticator) *Handler {
	return &Handler{repo: repo, auth: auth}
}

func requireAdmin(p *identitykit.Profile) (int, string) {
	if p == nil || p.IsAnonymous {
		return http.StatusUnauthorized, "sign in required"
	}
	if !p.CanEditContent() {
		return http.StatusForbidden, "content editor required"
	}
	return 0, ""
}

func (h *Handler) adminProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if code, msg := requireAdmin(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	return p, true
}

// viewerProfile gates the admin catalog reads at Content Studio `view`: the
// console lets a view-only operator browse the catalog, item and problem
// details, revision history, taxonomy and patterns, and only hides the write
// controls. Requiring `manage` here turned every one of those reads into a 403.
// Writes stay on adminProfile.
func (h *Handler) viewerProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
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
	if !p.CanViewModule(identitykit.ModuleContent) {
		httputil.WriteErr(w, http.StatusForbidden, "content access required")
		return nil, false
	}
	return p, true
}

func (h *Handler) deleteAdminProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.adminProfile(w, r)
	if !ok {
		return nil, false
	}
	if !p.CanDeleteContent() {
		httputil.WriteErr(w, http.StatusForbidden, "only a full admin can delete content")
		return nil, false
	}
	return p, true
}

func sanitizeID(s string) string {
	return clipUTF8(strings.TrimSpace(s), 200)
}

// clipUTF8 cuts s to at most max bytes where a rune starts: half a rune is
// invalid UTF-8, which Postgres rejects, so a byte cut turned an overlong
// non-ASCII value into a 500.
func clipUTF8(s string, max int) string {
	if len(s) <= max {
		return s
	}
	for max > 0 && !utf8.RuneStart(s[max]) {
		max--
	}
	return s[:max]
}

// storableID reports whether id could name a stored row. Postgres text
// parameters reject NUL and invalid UTF-8 outright, so an id carrying either
// that reaches a query turns a crafted URL into a 500 that an anonymous caller
// can mint at will. No row can have such an id, so the public by-id routes
// answer 404 instead of asking.
func storableID(id string) bool {
	return !strings.ContainsRune(id, 0) && utf8.ValidString(id)
}

// pathID reads the {id} path value: 400 when it is missing, 404 when it could
// never name a stored row (see storableID).
func pathID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := sanitizeID(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "missing id")
		return "", false
	}
	if !storableID(id) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return "", false
	}
	return id, true
}

func sanitizeTitle(s string, fallback string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return fallback
	}
	return clipUTF8(s, 300)
}

// Register mounts public + admin content routes.
func (h *Handler) Register(mux httproute.Router) {
	// Public reads. An error answer is never cached (NoStoreOnError).
	mux.HandleFunc("GET /api/content/catalog", NoStoreOnError(h.handleContentCatalog))
	mux.HandleFunc("GET /api/content/browse", NoStoreOnError(h.handleContentBrowse))
	mux.HandleFunc("GET /api/content/items/{id}", NoStoreOnError(h.handleContentItem))
	mux.HandleFunc("GET /api/content/checkpoints/{id}", NoStoreOnError(h.handleContentCheckpoint))
	h.registerAnswerRoutes(mux)
	mux.HandleFunc("GET /api/content/pattern-quests", NoStoreOnError(h.handleListPatternQuests))
	mux.HandleFunc("GET /api/content/public-previews", NoStoreOnError(h.handlePublicProblemPreviews))
	mux.HandleFunc("GET /api/content/public-previews/{itemId}", NoStoreOnError(h.handlePublicProblemPreview))
	mux.HandleFunc("GET /api/content/problems/{id}", NoStoreOnError(h.handleContentProblem))
	mux.HandleFunc("GET /api/content/problems/{id}/solutions", h.handleContentProblemSolutions)
	mux.HandleFunc("GET /api/content/problems/{id}/doodles", NoStoreOnError(h.handleProblemDoodles))

	// Admin catalog (includes archived). Drafts and answer keys: never stored.
	mux.HandleFunc("GET /api/content/admin/catalog", privateNoStore(h.handleAdminCatalog))
	mux.HandleFunc("GET /api/content/admin/catalog-summary", privateNoStore(h.handleAdminCatalogSummary))
	mux.HandleFunc("GET /api/content/admin/courses", privateNoStore(h.handleAdminCourses))
	mux.HandleFunc("GET /api/content/admin/browse", privateNoStore(h.handleAdminBrowse))
	mux.HandleFunc("GET /api/content/admin/items/{id}", privateNoStore(h.handleAdminItem))
	mux.HandleFunc("GET /api/content/admin/problems/{id}", privateNoStore(h.handleAdminProblem))
	mux.HandleFunc("GET /api/content/admin/items/{id}/revisions", privateNoStore(h.handleItemRevisions))
	mux.HandleFunc("POST /api/content/admin/import", privateNoStore(h.handleAdminContentImport))
	mux.HandleFunc("GET /api/content/patterns", NoStoreOnError(h.handleListPatterns))
	mux.HandleFunc("GET /api/content/admin/patterns", privateNoStore(h.handleAdminListPatterns))

	// Browse taxonomy
	mux.HandleFunc("POST /api/content/browse/tracks", h.handleCreateBrowseTrack)
	mux.HandleFunc("PUT /api/content/browse/tracks/{id}", h.packManaged("browse_tracks", h.handleUpdateBrowseTrack))
	mux.HandleFunc("DELETE /api/content/browse/tracks/{id}", h.packManaged("browse_tracks", h.handleDeleteBrowseTrack))
	mux.HandleFunc("POST /api/content/browse/categories", h.handleCreateBrowseCategory)
	mux.HandleFunc("PUT /api/content/browse/categories/{id}", h.packManaged("browse_categories", h.handleUpdateBrowseCategory))
	mux.HandleFunc("DELETE /api/content/browse/categories/{id}", h.packManaged("browse_categories", h.handleDeleteBrowseCategory))
	mux.HandleFunc("POST /api/content/browse/categories/{id}/archive", h.packManaged("browse_categories", h.handleArchiveBrowseCategory))
	mux.HandleFunc("POST /api/content/browse/categories/{id}/unarchive", h.packManaged("browse_categories", h.handleUnarchiveBrowseCategory))

	// Pattern cards
	mux.HandleFunc("POST /api/content/patterns", h.handleCreatePattern)
	mux.HandleFunc("PUT /api/content/patterns/{id}", h.handleUpdatePattern)
	mux.HandleFunc("DELETE /api/content/patterns/{id}", h.handleDeletePattern)
	mux.HandleFunc("POST /api/content/patterns/{id}/archive", h.handleArchivePattern)
	mux.HandleFunc("POST /api/content/patterns/{id}/unarchive", h.handleUnarchivePattern)

	// Courses
	mux.HandleFunc("POST /api/content/courses", h.handleCreateCourse)
	mux.HandleFunc("PUT /api/content/courses/{id}", h.packManaged("courses", h.handleUpdateCourse))
	mux.HandleFunc("DELETE /api/content/courses/{id}", h.packManaged("courses", h.handleDeleteCourse))
	mux.HandleFunc("POST /api/content/courses/{id}/archive", h.packManaged("courses", h.handleArchiveCourse))
	mux.HandleFunc("POST /api/content/courses/{id}/unarchive", h.packManaged("courses", h.handleUnarchiveCourse))

	// Topics
	mux.HandleFunc("POST /api/content/topics", h.handleCreateTopic)
	mux.HandleFunc("PUT /api/content/topics/{id}", h.packManaged("topics", h.handleUpdateTopic))
	mux.HandleFunc("DELETE /api/content/topics/{id}", h.packManaged("topics", h.handleDeleteTopic))
	mux.HandleFunc("POST /api/content/topics/{id}/archive", h.packManaged("topics", h.handleArchiveTopic))
	mux.HandleFunc("POST /api/content/topics/{id}/unarchive", h.packManaged("topics", h.handleUnarchiveTopic))

	// Items
	mux.HandleFunc("POST /api/content/items", h.handleCreateItem)
	mux.HandleFunc("PUT /api/content/items/{id}", h.packManaged("items", h.handleUpdateItem))
	mux.HandleFunc("DELETE /api/content/items/{id}", h.packManaged("items", h.handleDeleteItem))
	mux.HandleFunc("POST /api/content/items/{id}/archive", h.packManaged("items", h.handleArchiveItem))
	mux.HandleFunc("POST /api/content/items/{id}/unarchive", h.packManaged("items", h.handleUnarchiveItem))
	mux.HandleFunc("POST /api/content/items/{id}/reorder", h.packManaged("items", h.handleReorderItem))
	mux.HandleFunc("POST /api/content/items/{id}/publish", h.packManaged("items", h.handlePublishItem))
	mux.HandleFunc("POST /api/content/items/{id}/unpublish", h.packManaged("items", h.handleUnpublishItem))

	// Problems
	mux.HandleFunc("POST /api/content/problems", h.handleCreateProblem)
	mux.HandleFunc("PUT /api/content/problems/{id}", h.packManaged("problems", h.handleUpdateProblem))
	mux.HandleFunc("DELETE /api/content/problems/{id}", h.packManaged("problems", h.handleDeleteProblem))
	mux.HandleFunc("POST /api/content/problems/{id}/archive", h.packManaged("problems", h.handleArchiveProblem))
	mux.HandleFunc("POST /api/content/problems/{id}/unarchive", h.packManaged("problems", h.handleUnarchiveProblem))

	// Questions
	mux.HandleFunc("POST /api/content/questions", h.handleCreateQuestion)
	mux.HandleFunc("PUT /api/content/questions/{id}", h.handleUpdateQuestion)
	mux.HandleFunc("DELETE /api/content/questions/{id}", h.handleDeleteQuestion)
	mux.HandleFunc("POST /api/content/questions/{id}/archive", h.handleArchiveQuestion)
	mux.HandleFunc("POST /api/content/questions/{id}/unarchive", h.handleUnarchiveQuestion)
}

func (h *Handler) handleContentCatalog(w http.ResponseWriter, r *http.Request) {
	// A failed profile lookup is not a guest. Answering it with the guest
	// catalog marked `public, max-age=300` put sign-in locks on everything in a
	// signed-in browser for five minutes after one transient database error.
	//
	// The session is resolved ONCE: a second lookup (profileOrNil) could fail
	// after the first succeeded and quietly fall back to that same guest body.
	var viewer *identitykit.Profile
	if h.auth != nil {
		p, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
		if code >= http.StatusInternalServerError {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Retry-After", "2")
			httputil.WriteErr(w, http.StatusServiceUnavailable, "catalog temporarily unavailable")
			return
		}
		if code == 0 && p != nil && !p.IsAnonymous {
			viewer = p
		}
	}
	signedIn := viewer != nil
	entry, err := h.catalogResponseView(r.Context(), viewer, catalogViewIndex(r))
	if err != nil {
		if requestWasCanceled(r, err) {
			return
		}
		if errors.Is(err, errCatalogEntitlementsUnavailable) {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Retry-After", "2")
			httputil.WriteErr(w, http.StatusServiceUnavailable, "catalog temporarily unavailable")
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	writeCatalogResponse(w, r, entry, signedIn)
}

func writeCatalogResponse(w http.ResponseWriter, r *http.Request, entry catalogResponseEntry, signedIn bool) {
	payload, etag := entry.payload, entry.etag
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Add("Vary", "Cookie")
	w.Header().Set("ETag", etag)
	if signedIn {
		// Paywall flags are per-profile and change the moment an upgrade or a
		// token unlock lands, so the browser revalidates on every read. The ETag
		// hashes this exact payload, so a 304 only confirms bytes the browser
		// already holds and never resurrects another session's catalog.
		w.Header().Set("Cache-Control", "private, no-cache")
	} else {
		w.Header().Set("Cache-Control", "public, max-age=300")
	}
	match := strings.TrimSpace(r.Header.Get("If-None-Match"))
	if match != "" && etagMatches(match, etag) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	// The body was compressed once when it was built. Setting Content-Encoding
	// here makes the transport's gzip middleware pass it through untouched.
	if entry.gzipped != nil && acceptsCatalogGzip(r) {
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Add("Vary", "Accept-Encoding")
		w.Header().Set("Content-Length", strconv.Itoa(len(entry.gzipped)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(entry.gzipped)
		return
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(payload)
}

func etagMatches(header, etag string) bool {
	for _, part := range strings.Split(header, ",") {
		candidate := strings.TrimSpace(part)
		if candidate == "*" || strings.TrimPrefix(candidate, "W/") == etag {
			return true
		}
	}
	return false
}

func setPersonalizedContentCacheHeaders(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
}

func (h *Handler) handleContentItem(w http.ResponseWriter, r *http.Request) {
	setPersonalizedContentCacheHeaders(w)
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	// A retired twin (itemalias) answers with its canonical item; the response
	// carries the canonical id, which tells the client where the item now lives.
	item, err := h.repo.PublicContentItemByID(r.Context(), itemalias.Canonical(id))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !isPublicContentItem(item) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	viewer := h.profileOrNil(r)
	h.gateItem(r.Context(), viewer, item)
	viewerID := ""
	if viewer != nil {
		viewerID = viewer.ID
	}
	redactItemLessonBodyForPublic(item, viewerID)
	httputil.WriteJSON(w, http.StatusOK, item)
}

func (h *Handler) handleContentProblem(w http.ResponseWriter, r *http.Request) {
	setPersonalizedContentCacheHeaders(w)
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	briefOnly := strings.EqualFold(strings.TrimSpace(r.URL.Query().Get("view")), "brief")
	p, _, err := h.gatedContentProblem(r, id, briefOnly)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	redactProblemForPublic(p)
	httputil.WriteJSON(w, http.StatusOK, p)
}

// problemRefs are the ids one problem request resolved to: the canonical
// problem id and the catalog item it was reached through.
type problemRefs struct {
	canonicalID string
	itemID      string
}

// gatedContentProblem loads problem {id} for this request's viewer with every
// paywall applied (nil when there is no such problem). Every surface that
// shows solution material decides access here, so a doodle explainer can never
// open for a viewer the problem page would withhold the solution from.
func (h *Handler) gatedContentProblem(r *http.Request, id string, briefOnly bool) (*ContentProblem, problemRefs, error) {
	// Anonymous viewers are served at the READ tier rather than rejected: the
	// statement and narrative are the pitch, and a visitor who cannot see the
	// problem has nothing to decide about. resolveOpts(nil) resolves them as
	// free with no profile id, which is what makes the positional gate emit the
	// sign-in hint instead of an upgrade hint. Redaction happens on the way out
	// in gateProblemAccess; secrets are withheld by access.includeSecrets.
	viewer := h.profileOrNil(r)
	// Problems are gated via the catalog item that references them when known;
	// omitting itemId still applies problem-level and discoverable item paywalls.
	// Studio deep-links often send the catalog item id in the path; resolve it
	// before gating so placement discovery cannot miss and leak solutions.
	//
	// A retired twin (itemalias) is served as the problem that replaced it —
	// the canonical item's content, gated as that item — rather than a 404 or
	// a redirect hint: an old link keeps working and lands on the merged page.
	id = itemalias.Canonical(id)
	itemID := itemalias.Canonical(r.URL.Query().Get("itemId"))
	canonicalID, itemHint := h.canonicalProblemRef(r.Context(), id)
	if itemID == "" {
		itemID = itemHint
	}
	refs := problemRefs{canonicalID: canonicalID, itemID: itemID}
	access := h.evaluateProblemAccess(r.Context(), viewer, canonicalID, itemID)

	var p *ContentProblem
	var err error
	if briefOnly {
		if brief, ok := h.repo.(problemBriefLoader); ok && canonicalID != "" {
			p, err = brief.ContentProblemBriefByCanonicalID(r.Context(), canonicalID)
		} else if loader, ok := h.repo.(interface {
			ContentProblemByIDWithSecrets(context.Context, string, bool) (*ContentProblem, error)
		}); ok {
			p, err = loader.ContentProblemByIDWithSecrets(r.Context(), id, false)
		} else {
			p, err = h.repo.ContentProblemByID(r.Context(), id)
		}
	} else if canonical, ok := h.repo.(interface {
		ContentProblemByCanonicalIDWithSecrets(context.Context, string, bool) (*ContentProblem, error)
	}); ok && canonicalID != "" {
		p, err = canonical.ContentProblemByCanonicalIDWithSecrets(r.Context(), canonicalID, access.includeSecrets)
	} else if loader, ok := h.repo.(interface {
		ContentProblemByIDWithSecrets(context.Context, string, bool) (*ContentProblem, error)
	}); ok {
		p, err = loader.ContentProblemByIDWithSecrets(r.Context(), id, access.includeSecrets)
	} else {
		p, err = h.repo.ContentProblemByID(r.Context(), id)
	}
	if err != nil || p == nil {
		return nil, refs, err
	}
	h.gateProblemAccess(r.Context(), access, p)
	return p, refs, nil
}

func (h *Handler) handleAdminCatalog(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	courses, err := h.repo.AdminContentCatalog(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if courses == nil {
		courses = []ContentCourse{}
	}
	httputil.WriteJSON(w, http.StatusOK, courses)
}

func (h *Handler) handleAdminCatalogSummary(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	summary, err := h.repo.AdminContentCatalogSummary(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if summary == nil {
		summary = &ContentCatalogSummary{}
	}
	httputil.WriteJSON(w, http.StatusOK, summary)
}

// handleAdminItem serves the one field AdminContentCatalog's tree omits on
// purpose: lesson_body. The editor calls this before letting an operator save
// a reading/quiz item, so a load failure keeps Save disabled instead of the
// editor seeding a blank body from the tree response. See Learn infra flaw
// audit item 198.
func (h *Handler) handleAdminItem(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	item, err := h.repo.AdminContentItemByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if item == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, item)
}

func (h *Handler) handleAdminProblem(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	p, err := h.repo.AdminContentProblemByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, p)
}
