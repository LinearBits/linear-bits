package youtubestudio

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// In-memory store fallback when h.db == nil (e.g. unit tests) or before DB migration runs.
type youtubeStudioMemStore struct {
	mu                sync.RWMutex
	seeded            bool
	scripts           map[string]*YouTubeScriptRecord
	articles          map[string]*StudioArticleRecord
	preferences       map[string]*YouTubeStudioPreferences
	resources         map[string]*YouTubeResourceRecord
	resourcesSeededAt *time.Time
	// articleTombstones are deleted article slugs the seed must not restore.
	articleTombstones map[string]time.Time
	// scriptTombstones are deleted script ids the seed must not restore.
	scriptTombstones map[string]time.Time
}

var globalYouTubeMemStore = &youtubeStudioMemStore{
	scripts:     make(map[string]*YouTubeScriptRecord),
	articles:    make(map[string]*StudioArticleRecord),
	preferences: make(map[string]*YouTubeStudioPreferences),
	resources:   make(map[string]*YouTubeResourceRecord),
}

func cloneRawMessage(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return nil
	}
	cp := make(json.RawMessage, len(raw))
	copy(cp, raw)
	return cp
}

func cloneScriptRecord(src *YouTubeScriptRecord) *YouTubeScriptRecord {
	if src == nil {
		return nil
	}
	cp := *src
	if src.LeetcodeNumber != nil {
		n := *src.LeetcodeNumber
		cp.LeetcodeNumber = &n
	}
	cp.VisualCuesJSON = cloneRawMessage(src.VisualCuesJSON)
	cp.SlidesJSON = cloneRawMessage(src.SlidesJSON)
	cp.ReviewJSON = cloneRawMessage(src.ReviewJSON)
	cp.MetadataJSON = cloneRawMessage(src.MetadataJSON)
	if src.Retakes != nil {
		cp.Retakes = append([]YouTubeScriptRetake(nil), src.Retakes...)
	} else {
		cp.Retakes = []YouTubeScriptRetake{}
	}
	if src.Versions != nil {
		cp.Versions = make([]YouTubeScriptVersion, len(src.Versions))
		for i, v := range src.Versions {
			v.BlocksJSON = cloneRawMessage(v.BlocksJSON)
			v.ChaptersJSON = cloneRawMessage(v.ChaptersJSON)
			cp.Versions[i] = v
		}
	}
	if src.Tags != nil {
		cp.Tags = append([]YouTubeScriptTag(nil), src.Tags...)
	}
	if src.Bookmarks != nil {
		cp.Bookmarks = append([]YouTubeScriptBookmark(nil), src.Bookmarks...)
	}
	return &cp
}

func cloneArticleRecord(src *StudioArticleRecord) *StudioArticleRecord {
	if src == nil {
		return nil
	}
	cp := *src
	if src.PublishedAt != nil {
		t := *src.PublishedAt
		cp.PublishedAt = &t
	}
	cp.TagsJSON = cloneRawMessage(src.TagsJSON)
	cp.ArticleJSON = cloneRawMessage(src.ArticleJSON)
	if src.Versions != nil {
		cp.Versions = make([]StudioArticleVersion, len(src.Versions))
		for i, v := range src.Versions {
			v.ArticleJSON = cloneRawMessage(v.ArticleJSON)
			cp.Versions[i] = v
		}
	}
	return &cp
}

// articleWithVersionSummaries is an article as a response carries it: the live
// text in ArticleJSON and each saved version without its body. Every composer
// save adds a version, so sending every body made the studio library grow
// without bound; switching versions is resolved on the server.
func articleWithVersionSummaries(src *StudioArticleRecord) *StudioArticleRecord {
	if src == nil {
		return nil
	}
	cp := *src
	if src.Versions != nil {
		cp.Versions = make([]StudioArticleVersion, len(src.Versions))
		for i, v := range src.Versions {
			v.ArticleJSON = nil
			cp.Versions[i] = v
		}
	}
	return &cp
}

func articlesWithVersionSummaries(list []*StudioArticleRecord) []*StudioArticleRecord {
	out := make([]*StudioArticleRecord, len(list))
	for i, a := range list {
		out[i] = articleWithVersionSummaries(a)
	}
	return out
}

func normalizeJSONOrDefault(raw json.RawMessage, fallback string) json.RawMessage {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" || !json.Valid([]byte(trimmed)) {
		return json.RawMessage(fallback)
	}
	return json.RawMessage(trimmed)
}

func normalizeProductionStatus(status string) string {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case "draft", "review", "ready", "recorded", "published":
		return strings.ToLower(strings.TrimSpace(status))
	default:
		return "ready"
	}
}

func normalizeVersionStage(stage string) string {
	switch strings.ToLower(strings.TrimSpace(stage)) {
	case "raw", "problem", "method", "merged", "flagship", "edited", "final":
		return strings.ToLower(strings.TrimSpace(stage))
	default:
		return "merged"
	}
}

// normalizeArticleStatus fails closed: a stored status it does not know is a
// draft in review, never a published article.
func normalizeArticleStatus(status string) string {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case "published", "review", "unpublished":
		return strings.ToLower(strings.TrimSpace(status))
	default:
		return "review"
	}
}

// parseArticleStatus reads the status an operator sent: empty leaves the status
// as it is, and an unknown one ("draft", a typo) is refused rather than
// published.
func parseArticleStatus(raw string) (string, error) {
	status := strings.ToLower(strings.TrimSpace(raw))
	switch status {
	case "", "published", "review", "unpublished":
		return status, nil
	}
	return "", fmt.Errorf("unknown article status %q; use published, review or unpublished", strings.TrimSpace(raw))
}

// studioRecordID is the shape of a new script id, and studioArticleSlug of a
// new article slug (slugifyArticleSlug keeps letters of any script): ids the
// Learn router and the studio can address. Records saved before the rules
// keep working; only creates are checked.
var (
	studioRecordID    = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,119}$`)
	studioArticleSlug = regexp.MustCompile(`^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$`)
)

const (
	studioRecordIDRule      = "use lowercase letters, digits and hyphens (at most 120) for the id"
	studioArticleSlugRule   = "use letters, digits and single hyphens (at most 200 characters) for the slug"
	maxStudioArticleSlugLen = 200
)

func validStudioArticleSlug(slug string) bool {
	return utf8.RuneCountInString(slug) <= maxStudioArticleSlugLen && studioArticleSlug.MatchString(slug)
}

// maxStudioEstimatedMinutes bounds a script's target runtime.
const maxStudioEstimatedMinutes = 600

// errStudioPreconditionRequired is an edit of a stored script or article that
// does not say which copy it was made from, so a stale tab could not be told
// apart from a current one (428).
var errStudioPreconditionRequired = errors.New("studio edit without expectedUpdatedAt")

// writeStudioEditError answers a failed save like writeStudioRecordError, plus
// 428 for an edit that carried no expectedUpdatedAt.
func writeStudioEditError(w http.ResponseWriter, noun string, err error) {
	if errors.Is(err, errStudioPreconditionRequired) {
		httputil.WriteErr(w, http.StatusPreconditionRequired,
			"this "+noun+" already exists; reload the studio and save again")
		return
	}
	writeStudioRecordError(w, noun, err)
}

// writeStudioRecordError answers a failed studio read-modify-write: 404 for a
// record that is really absent, 409 for a write the stored record refuses, 400
// for a payload it cannot apply, 503 for a read or a write that did not land.
func writeStudioRecordError(w http.ResponseWriter, noun string, err error) {
	var readErr studioReadError
	var conflict studioConflictError
	var input studioInputError
	switch {
	case errors.Is(err, errStudioNotFound):
		httputil.WriteErr(w, http.StatusNotFound, noun+" not found")
	case errors.As(err, &conflict):
		httputil.WriteErr(w, http.StatusConflict, conflict.msg)
	case errors.As(err, &input):
		httputil.WriteErr(w, http.StatusBadRequest, input.msg)
	case errors.As(err, &readErr):
		writeStudioReadError(w, noun, err)
	default:
		writeStudioSaveError(w, noun, err)
	}
}

func writeStudioReadError(w http.ResponseWriter, noun string, err error) {
	slog.Error("admin: youtube studio read failed", "record", noun, "error", err)
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "could not load the "+noun+"; try again")
}

func countSpokenWords(transcript string) int {
	words := 0
	for _, line := range strings.Split(transcript, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		if strings.HasPrefix(trimmed, "[") && strings.HasSuffix(trimmed, "]") {
			continue
		}
		words += len(strings.Fields(trimmed))
	}
	return words
}

func estimateSecondsFromWords(words int) int {
	if words <= 0 {
		return 60
	}
	sec := int(float64(words) / 2.4)
	if sec < 30 {
		return 30
	}
	return sec
}

func formatDurationLabel(seconds int) string {
	if seconds <= 0 {
		return "01:00"
	}
	m := seconds / 60
	s := seconds % 60
	return fmt.Sprintf("%02d:%02d", m, s)
}

func (h *Handler) dbAvailable() bool {
	return h != nil && !h.useMemStore
}

func writeStudioSaveError(w http.ResponseWriter, noun string, err error) {
	slog.Error("admin: youtube studio save failed", "record", noun, "error", err)
	httputil.WriteErr(w, http.StatusServiceUnavailable, "could not save the "+noun+"; try again")
}

func (h *Handler) registerYouTubeStudioDBRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	user := httproute.With(mux, httproute.Access(httproute.User))
	admin.HandleFunc("GET /api/admin/youtube/resources", h.handleYouTubeStudioListResources)
	admin.HandleFunc("POST /api/admin/youtube/resources/seed", h.handleYouTubeStudioSeedResources)
	admin.HandleFunc("POST /api/admin/youtube/resources", h.handleYouTubeStudioCreateResource)
	admin.HandleFunc("PUT /api/admin/youtube/resources/{id}", h.handleYouTubeStudioUpdateResource)
	admin.HandleFunc("DELETE /api/admin/youtube/resources/{id}", h.handleYouTubeStudioDeleteResource)
	admin.HandleFunc("GET /api/admin/youtube/library", h.handleYouTubeStudioLibrary)
	admin.HandleFunc("GET /api/admin/youtube/preferences", h.handleYouTubeStudioGetPreferences)
	admin.HandleFunc("PUT /api/admin/youtube/preferences", h.handleYouTubeStudioPutPreferences)
	admin.HandleFunc("POST /api/admin/youtube/scripts", h.handleYouTubeStudioCreateScript)
	admin.HandleFunc("PUT /api/admin/youtube/scripts/{id}", h.handleYouTubeStudioUpdateScript)
	admin.HandleFunc("DELETE /api/admin/youtube/scripts/{id}", h.handleYouTubeStudioDeleteScript)
	admin.HandleFunc("POST /api/admin/youtube/scripts/{id}/versions", h.handleYouTubeStudioCreateVersion)
	admin.HandleFunc("PUT /api/admin/youtube/scripts/{id}/tags", h.handleYouTubeStudioUpdateTags)
	admin.HandleFunc("POST /api/admin/youtube/scripts/{id}/bookmarks", h.handleYouTubeStudioAddBookmark)
	admin.HandleFunc("DELETE /api/admin/youtube/scripts/{id}/bookmarks/{bookmarkId}", h.handleYouTubeStudioDeleteBookmark)
	admin.HandleFunc("GET /api/admin/youtube/articles", h.handleYouTubeStudioListArticles)
	admin.HandleFunc("PUT /api/admin/youtube/articles/{slug}", h.handleYouTubeStudioUpsertArticle)
	admin.HandleFunc("PATCH /api/admin/youtube/articles/{slug}/status", h.handleYouTubeStudioPatchArticleStatus)
	admin.HandleFunc("DELETE /api/admin/youtube/articles/{slug}", h.handleYouTubeStudioDeleteArticle)
	user.HandleFunc("GET /api/articles/published", h.handlePublicStudioArticles)
	admin.HandleFunc("GET /api/admin/youtube/ai/status", h.handleYouTubeStudioAIStatus)
	admin.HandleFunc("POST /api/admin/youtube/ai/config", h.handleYouTubeStudioAIConfig)
	admin.HandleFunc("POST /api/admin/youtube/ai/generate", h.handleYouTubeStudioAIGenerate)
}
