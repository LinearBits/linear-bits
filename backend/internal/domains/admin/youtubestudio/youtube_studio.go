package youtubestudio

import (
	"context"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// YouTube Studio is the static script studio and teleprompter in
// private/youtube-studio. It has no public route: the HTML shell, the script
// data and the studio screenshots all pass the same role check, so only the
// platform owner and admins get it. A learner, a signed-out visitor or a
// legacy support/editor account gets nothing, not even the page. It is not a
// grantable module: being an admin is the whole rule.

const youtubeStudioRoot = "private/youtube-studio"

// Only what the browser app loads. The folder also holds the native prompter
// binary, authoring scripts and capture manifests, none of which are served.
var youtubeStudioTypes = map[string]string{
	".html": "text/html; charset=utf-8",
	".css":  "text/css; charset=utf-8",
	".js":   "text/javascript; charset=utf-8",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
	".svg":  "image/svg+xml",
	".md":   "text/markdown; charset=utf-8",
}

func findPrivateStudioRoot() string {
	if _, err := os.Stat(youtubeStudioRoot); err == nil {
		return youtubeStudioRoot
	}
	if priv, ok := config.LookupTrimmed("LINEARBITS_PRIVATE_ROOT"); ok {
		if priv == "" {
			return youtubeStudioRoot
		}
		candidate := filepath.Join(priv, "linear-bits", "backend", "private", "youtube-studio")
		if _, statErr := os.Stat(candidate); statErr == nil {
			return candidate
		}
		return youtubeStudioRoot
	}
	dir, err := os.Getwd()
	if err != nil {
		return youtubeStudioRoot
	}
	for range 7 {
		candidate := filepath.Join(dir, "linear-private", "linear-bits", "backend", "private", "youtube-studio")
		if _, statErr := os.Stat(candidate); statErr == nil {
			return candidate
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return youtubeStudioRoot
}

func youtubeStudioRootDir() string {
	if root := config.String("YOUTUBE_STUDIO_ROOT"); root != "" {
		return root
	}
	return findPrivateStudioRoot()
}

// youtubeStudioFile maps a request path onto a servable file, or "" when the
// path is outside what the app loads.
func youtubeStudioFile(rel string) (string, string) {
	if rel == "" {
		rel = "index.html"
	}
	if !fs.ValidPath(rel) {
		return "", ""
	}
	for _, segment := range strings.Split(rel, "/") {
		if strings.HasPrefix(segment, ".") {
			return "", ""
		}
	}
	ext := strings.ToLower(path.Ext(rel))
	contentType := youtubeStudioTypes[ext]
	if contentType == "" {
		return "", ""
	}
	top, _, _ := strings.Cut(rel, "/")
	switch {
	case rel == "index.html":
	case ext == ".md":
		// The transcript extractor's two bundled source documents.
		if !strings.HasPrefix(rel, "data/source_docs/") {
			return "", ""
		}
	case top == "css" || top == "js" || top == "assets":
		if ext == ".html" {
			return "", ""
		}
	default:
		return "", ""
	}
	return rel, contentType
}

func (h *Handler) youtubeStudioViewer(w http.ResponseWriter, r *http.Request) bool {
	_, ok := h.youtubeStudioActor(w, r)
	return ok
}

// youtubeStudioActor is youtubeStudioViewer for the handlers that also need to
// name the operator in the audit log.
func (h *Handler) youtubeStudioActor(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.youtubeStudioActorWith(w, r, (*identitykit.Profile).IsAdminTier)
}

// youtubeTranscriptViewer gates the channel transcripts (the script library,
// its sync, and the classic studio bundle that carries them) to the platform
// owner. Other admins keep articles, resources, and preferences.
func (h *Handler) youtubeTranscriptViewer(w http.ResponseWriter, r *http.Request) bool {
	_, ok := h.youtubeTranscriptActor(w, r)
	return ok
}

func (h *Handler) youtubeTranscriptActor(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.youtubeStudioActorWith(w, r, (*identitykit.Profile).IsPlatformOwner)
}

func (h *Handler) youtubeStudioActorWith(w http.ResponseWriter, r *http.Request, allowed func(*identitykit.Profile) bool) (*identitykit.Profile, bool) {
	w.Header().Add("Vary", "Cookie")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Robots-Tag", "noindex, nofollow, noarchive")
	p, ok := h.adminProfileWith(w, r, allowed)
	if !ok {
		return nil, false
	}
	if auth, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && auth.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "hidden while impersonating")
		return nil, false
	}
	return p, true
}

// auditStudioArticleStatus records a status change that publishes an article
// to, or pulls it from, the public reader. Best-effort like every recordAudit.
func (h *Handler) auditStudioArticleStatus(r *http.Request, actor *identitykit.Profile, slug, before, after string) {
	if before == after {
		return
	}
	action := auditUpdate
	switch {
	case after == "published":
		action = auditPagePublish
	case before == "published":
		action = auditPageUnpublish
	}
	from := before
	if from == "" {
		from = "new"
	}
	h.recordAudit(r.Context(), actor, r, auditEntry{
		Action: action, Resource: "studio_articles", RecordID: slug,
		Summary: "Studio article " + slug + ": " + from + " → " + after,
	})
}

// youtubeStudioFrameAncestors lets the standalone Learn page embed the studio. In
// production Learn proxies /api on its own origin, so 'self' is enough; the
// configured SPA origins cover a split deploy, and loopback covers local dev
// where Learn (:4321) and the API run on different ports.
func youtubeStudioFrameAncestors() string {
	sources := []string{"'self'"}
	seen := map[string]bool{}
	origins := config.LoadOrigins()
	candidates := append([]string{origins.AppURL}, strings.Split(origins.AllowedOrigins, ",")...)
	for _, raw := range candidates {
		parsed, err := url.Parse(strings.TrimSpace(raw))
		if err != nil || parsed.Host == "" || parsed.User != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") {
			continue
		}
		origin := parsed.Scheme + "://" + parsed.Host
		if !seen[origin] {
			seen[origin] = true
			sources = append(sources, origin)
		}
	}
	if !config.IsProduction() {
		sources = append(sources, "http://localhost:*", "http://127.0.0.1:*")
	}
	return strings.Join(sources, " ")
}

func youtubeStudioCSP() string {
	return strings.Join([]string{
		"default-src 'self'",
		// The studio is plain script tags with a theme bootstrap and inline handlers.
		"script-src 'self' 'unsafe-inline'",
		"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
		"font-src 'self' data: https://fonts.gstatic.com",
		"img-src 'self' data: blob:",
		// The extractor's optional Gemini call goes straight from the browser.
		"connect-src 'self' https://generativelanguage.googleapis.com",
		"media-src 'self' blob:",
		"object-src 'none'",
		"base-uri 'self'",
		"form-action 'none'",
		"frame-ancestors " + youtubeStudioFrameAncestors(),
	}, "; ")
}

func (h *Handler) handleYouTubeStudioRedirect(w http.ResponseWriter, r *http.Request) {
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	target := "/api/admin/youtube/studio/"
	if r.URL.RawQuery != "" {
		target += "?" + r.URL.RawQuery
	}
	//nolint:gosec // G710: constant relative path; only RawQuery is appended.
	http.Redirect(w, r, target, http.StatusMovedPermanently)
}

func (h *Handler) handleYouTubeStudio(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-cache")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	rel, contentType := youtubeStudioFile(r.PathValue("path"))
	if rel == "" {
		httputil.WriteErr(w, http.StatusNotFound, "studio file unavailable")
		return
	}
	//nolint:gosec // G703: rel is validated by youtubeStudioFile (fs.ValidPath, no dotfiles, allowlist).
	file, err := os.Open(filepath.Join(youtubeStudioRootDir(), filepath.FromSlash(rel)))
	if err != nil {
		if os.IsNotExist(err) && rel != "index.html" {
			httputil.WriteErr(w, http.StatusNotFound, "studio file unavailable")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "studio unavailable on this server")
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		httputil.WriteErr(w, http.StatusNotFound, "studio file unavailable")
		return
	}
	// The global DENY would stop Learn from embedding the studio; the
	// CSP's frame-ancestors is the narrower rule that replaces it.
	w.Header().Del("X-Frame-Options")
	w.Header().Set("Content-Security-Policy", youtubeStudioCSP())
	w.Header().Set("Referrer-Policy", "same-origin")
	w.Header().Set("Content-Type", contentType)
	http.ServeContent(w, r, path.Base(rel), info.ModTime(), file)
}

type youtubeStudioEpisode struct {
	Slug  string `json:"slug"`
	ID    string `json:"id"`
	Order int    `json:"order"`
	Title string `json:"title"`
}

type youtubeStudioSummary struct {
	Available           bool                   `json:"available"`
	ProblemExplanations int                    `json:"problemExplanations"`
	Screenshots         int                    `json:"screenshots"`
	Episodes            []youtubeStudioEpisode `json:"episodes"`
	UpdatedAt           *time.Time             `json:"updatedAt"`
}

// Each Problem Explanation file opens with its id, order and title, so the
// summary reads those fields rather than ordering episodes by file name
// ("three-sum" sorts before "two-sum-…", which would number 3Sum first).
var (
	youtubeEpisodeID    = regexp.MustCompile(`(?m)^\s*id:\s*"([a-z0-9-]+)"`)
	youtubeEpisodeOrder = regexp.MustCompile(`(?m)^\s*order:\s*(\d+)`)
	youtubeEpisodeTitle = regexp.MustCompile(`(?m)^\s*title:\s*"((?:[^"\\]|\\.)*)"`)
)

func readYouTubeEpisode(file string) youtubeStudioEpisode {
	slug := strings.TrimSuffix(filepath.Base(file), ".js")
	episode := youtubeStudioEpisode{Slug: slug, ID: "pe-" + slug}
	data, err := os.ReadFile(file)
	if err != nil {
		return episode
	}
	if len(data) > 8192 {
		data = data[:8192]
	}
	if m := youtubeEpisodeID.FindSubmatch(data); m != nil {
		episode.ID = string(m[1])
	}
	if m := youtubeEpisodeOrder.FindSubmatch(data); m != nil {
		episode.Order, _ = strconv.Atoi(string(m[1]))
	}
	if m := youtubeEpisodeTitle.FindSubmatch(data); m != nil {
		if title, err := strconv.Unquote(`"` + string(m[1]) + `"`); err == nil {
			episode.Title = title
		}
	}
	return episode
}

// handleYouTubeStudioSummary feeds the standalone page header without loading the studio itself.
func (h *Handler) handleYouTubeStudioSummary(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	root := youtubeStudioRootDir()
	summary := youtubeStudioSummary{Episodes: []youtubeStudioEpisode{}}
	if info, err := os.Stat(filepath.Join(root, "index.html")); err == nil && info.Mode().IsRegular() {
		summary.Available = true
		latest := info.ModTime()
		problems, _ := filepath.Glob(filepath.Join(root, "js", "data", "problems", "*.js"))
		for _, file := range problems {
			summary.Episodes = append(summary.Episodes, readYouTubeEpisode(file))
			if info, err := os.Stat(file); err == nil && info.ModTime().After(latest) {
				latest = info.ModTime()
			}
		}
		// Unnumbered drafts go last, then file name keeps the order stable.
		sort.SliceStable(summary.Episodes, func(i, j int) bool {
			a, b := summary.Episodes[i], summary.Episodes[j]
			if (a.Order == 0) != (b.Order == 0) {
				return b.Order == 0
			}
			if a.Order != b.Order {
				return a.Order < b.Order
			}
			return a.Slug < b.Slug
		})
		summary.ProblemExplanations = len(problems)
		_ = filepath.WalkDir(filepath.Join(root, "assets", "problems"), func(p string, d fs.DirEntry, err error) error {
			if err == nil && !d.IsDir() {
				if ext := strings.ToLower(filepath.Ext(p)); ext == ".jpg" || ext == ".jpeg" || ext == ".png" || ext == ".webp" {
					summary.Screenshots++
				}
			}
			return nil
		})
		latest = latest.UTC()
		summary.UpdatedAt = &latest
	}
	httputil.WriteJSON(w, http.StatusOK, summary)
}

func (h *Handler) registerYouTubeStudioRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	admin.HandleFunc("GET /api/admin/youtube/summary", h.handleYouTubeStudioSummary)
	admin.HandleFunc("GET /api/admin/youtube/studio", h.handleYouTubeStudioRedirect)
	admin.HandleFunc("GET /api/admin/youtube/studio/{path...}", h.handleYouTubeStudio)
	h.registerYouTubeStudioDBRoutes(mux)
}
