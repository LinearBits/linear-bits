package authoring

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxSourceBytes = 1_500_000
	// JSON escapes every newline, tab and quote, so a source inside the limit
	// can arrive well past it.
	maxSourceBody       = 2 * maxSourceBytes
	maxBuildOutputBytes = 256 << 10
)

type boundedBuildOutput struct {
	mu        sync.Mutex
	tail      []byte
	truncated bool
}

func (b *boundedBuildOutput) Write(p []byte) (int, error) {
	n := len(p)
	b.mu.Lock()
	defer b.mu.Unlock()
	if n >= maxBuildOutputBytes {
		b.tail = append(b.tail[:0], p[n-maxBuildOutputBytes:]...)
		b.truncated = true
		return n, nil
	}
	if overflow := len(b.tail) + n - maxBuildOutputBytes; overflow > 0 {
		copy(b.tail, b.tail[overflow:])
		b.tail = b.tail[:len(b.tail)-overflow]
		b.truncated = true
	}
	b.tail = append(b.tail, p...)
	return n, nil
}

func (b *boundedBuildOutput) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.truncated {
		return "[earlier build output omitted]\n" + string(b.tail)
	}
	return string(b.tail)
}

var safeID = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*$`)

// ProfileLookup is the learner session already loaded by the Pad API.
type ProfileLookup interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
}

// Handler serves dev-only animation authoring under /api/authoring.
type Handler struct {
	Auth ProfileLookup
	Repo string

	mu sync.Mutex
}

// Enabled reports whether this process may edit animation source.
//
// Authoring writes TSX into the repository and runs a build. It is a local
// development tool, so a hosted process refuses it even if the variable leaks
// into its environment.
func Enabled() bool {
	return config.String("AUTHORING_ENABLED") == "true" && !config.IsProduction()
}

// Register mounts authoring routes. Callers must only do this when Enabled is true.
func Register(mux httproute.Router, auth ProfileLookup) {
	h := &Handler{Auth: auth, Repo: defaultRepo()}
	h.recoverJournal()
	mux.HandleFunc("GET /api/authoring/health", h.Health)
	mux.HandleFunc("GET /api/authoring/animations", h.List)
	mux.HandleFunc("GET /api/authoring/animations/{id}", h.Get)
	httproute.With(mux, httproute.MaxBody(maxSourceBody)).HandleFunc("PUT /api/authoring/animations/{id}", h.Put)
	mux.HandleFunc("POST /api/authoring/problems/{id}/animations", h.AddVariant)
	mux.HandleFunc("POST /api/authoring/build", h.Build)
}

func defaultRepo() string {
	if root := config.String("AUTHORING_REPO_ROOT"); root != "" {
		return root
	}
	if info, err := os.Stat(filepath.Join("..", "packages", "anim-animations")); err == nil && info.IsDir() {
		return ".."
	}
	return "."
}

func (h *Handler) packageRoot() string {
	return filepath.Join(h.Repo, "packages", "anim-animations")
}

func (h *Handler) srcRoot() string {
	return filepath.Join(h.packageRoot(), "src")
}

// indexPath is the generated curated barrel the bundle imports; src/index.ts
// only maps over it.
func (h *Handler) indexPath() string { return filepath.Join(h.srcRoot(), "curated.generated.ts") }

func (h *Handler) variantsPath() string {
	return filepath.Join(h.packageRoot(), "problemVariants.json")
}

func (h *Handler) journalPath() string {
	return filepath.Join(h.Repo, ".local", "animation-variant-transaction.json")
}

type healthResponse struct {
	OK        bool `json:"ok"`
	Authoring bool `json:"authoring"`
}

type animationResponse struct {
	Meta     any     `json:"meta"`
	Path     any     `json:"path"`
	Source   *string `json:"source"`
	Revision string  `json:"revision"`
}

type sourceConflictResponse struct {
	Error    string `json:"error"`
	Revision string `json:"revision"`
}

type saveAnimationResponse struct {
	OK         bool   `json:"ok"`
	Path       string `json:"path"`
	Scaffolded bool   `json:"scaffolded"`
	Revision   string `json:"revision"`
}

type addVariantResponse struct {
	OK   bool   `json:"ok"`
	Path string `json:"path"`
}

type buildResponse struct {
	OK         bool   `json:"ok"`
	Target     string `json:"target,omitempty"`
	Output     string `json:"output"`
	DurationMs *int64 `json:"durationMs,omitempty"`
	Code       *int   `json:"code,omitempty"`
}

func (h *Handler) Health(w http.ResponseWriter, _ *http.Request) {
	httputil.WriteJSON(w, http.StatusOK, healthResponse{OK: true, Authoring: true})
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	if !h.requireProfile(w, r) {
		return
	}
	raw, err := os.ReadFile(filepath.Join(h.packageRoot(), "manifest.json"))
	if err != nil {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "manifest unreadable"})
		return
	}
	if !json.Valid(raw) {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "corrupt manifest"})
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(raw)
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	if !h.requireProfile(w, r) {
		return
	}
	id := r.PathValue("id")
	if !safeID.MatchString(id) {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid id"})
		return
	}
	meta, err := h.animationMeta(id)
	if err != nil {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "corrupt manifest"})
		return
	}
	if meta == nil {
		httputil.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
		return
	}
	file := h.findSource(id)
	var source *string
	if file != "" {
		body, err := os.ReadFile(file)
		if err != nil {
			httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "source unreadable"})
			return
		}
		text := string(body)
		source = &text
	}
	revision := sourceRevision(source)
	w.Header().Set("ETag", `"`+revision+`"`)
	rel := ""
	if file != "" {
		rel, _ = filepath.Rel(h.Repo, file)
	}
	httputil.WriteJSON(w, http.StatusOK, animationResponse{
		Meta:     meta,
		Path:     emptyAsNil(rel),
		Source:   source,
		Revision: revision,
	})
}

func (h *Handler) Put(w http.ResponseWriter, r *http.Request) {
	if !h.requireProfile(w, r) {
		return
	}
	id := r.PathValue("id")
	if !safeID.MatchString(id) {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid id"})
		return
	}
	var body struct {
		Source   *string `json:"source"`
		BaseHash string  `json:"baseHash"`
	}
	err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxSourceBody)).Decode(&body)
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "source too large (max ~1.5MB)"})
		return
	}
	if err != nil || body.Source == nil {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "source required"})
		return
	}
	if len(*body.Source) > maxSourceBytes {
		httputil.WriteJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "source too large (max ~1.5MB)"})
		return
	}
	expected := revisionHeader(r.Header.Get("If-Match"), body.BaseHash)
	if expected == "" {
		httputil.WriteJSON(w, http.StatusPreconditionRequired, map[string]string{"error": "source revision required"})
		return
	}
	if !revisionPattern.MatchString(expected) {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid source revision"})
		return
	}

	if !h.mu.TryLock() {
		httputil.WriteJSON(w, http.StatusConflict, map[string]string{"error": "another authoring write is in progress"})
		return
	}
	defer h.mu.Unlock()

	file := h.findSource(id)
	scaffold := file == ""
	if scaffold {
		// A scaffold is only safe for an id the manifest already registers;
		// any other new id needs AddVariant so the curated barrel and the
		// variant registry import it in the same journaled write.
		meta, err := h.animationMeta(id)
		if err != nil {
			httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "corrupt manifest"})
			return
		}
		if meta == nil {
			httputil.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "unknown animation id; add it as a problem variant first"})
			return
		}
		file = filepath.Join(h.srcRoot(), id, "index.tsx")
	}
	resolved, ok := inside(h.srcRoot(), file)
	if !ok {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "path escapes animations root"})
		return
	}
	current, err := readOptional(resolved)
	if err != nil {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to save animation source"})
		return
	}
	currentRevision := sourceRevision(current)
	if currentRevision != strings.ToLower(expected) {
		httputil.WriteJSON(w, http.StatusConflict, sourceConflictResponse{Error: "source changed on disk", Revision: currentRevision})
		return
	}
	if scaffold {
		if err := os.MkdirAll(filepath.Dir(resolved), 0o755); err != nil {
			httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to save animation source"})
			return
		}
	}
	if err := atomicWrite(resolved, []byte(*body.Source)); err != nil {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to save animation source"})
		return
	}
	revision := sourceRevision(body.Source)
	rel, _ := filepath.Rel(h.Repo, resolved)
	w.Header().Set("ETag", `"`+revision+`"`)
	httputil.WriteJSON(w, http.StatusOK, saveAnimationResponse{OK: true, Path: rel, Scaffolded: scaffold, Revision: revision})
}

func (h *Handler) AddVariant(w http.ResponseWriter, r *http.Request) {
	if !h.requireProfile(w, r) {
		return
	}
	problemID := r.PathValue("id")
	var body struct {
		AnimationID string `json:"animationId"`
		Label       string `json:"label"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}
	if !safeID.MatchString(problemID) {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid problem id"})
		return
	}
	if !safeID.MatchString(body.AnimationID) {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid animation id"})
		return
	}
	if utf8.RuneCountInString(body.Label) > 200 {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "label must be a string of at most 200 characters"})
		return
	}
	if !h.mu.TryLock() {
		httputil.WriteJSON(w, http.StatusConflict, map[string]string{"error": "another authoring write is in progress"})
		return
	}
	defer h.mu.Unlock()

	if h.findSource(body.AnimationID) != "" {
		httputil.WriteJSON(w, http.StatusConflict, map[string]string{"error": "animation id already exists"})
		return
	}
	known, err := h.knownProblem(problemID)
	if err != nil {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "corrupt manifest"})
		return
	}
	if !known {
		httputil.WriteJSON(w, http.StatusNotFound, map[string]string{"error": fmt.Sprintf("unknown problem id %q", problemID)})
		return
	}
	file := filepath.Join(h.srcRoot(), body.AnimationID, "index.tsx")
	resolved, ok := inside(h.srcRoot(), file)
	if !ok {
		httputil.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "path escapes animations root"})
		return
	}
	indexPath, variantsPath := h.indexPath(), h.variantsPath()
	originalIndex, err := os.ReadFile(indexPath)
	if err != nil {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "animation index unreadable"})
		return
	}
	originalVariants, err := os.ReadFile(variantsPath)
	if err != nil {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "variant registry unreadable"})
		return
	}
	name := uniqueExportName(body.AnimationID, string(originalIndex))
	nextIndex, err := insertIndex(string(originalIndex), body.AnimationID, name)
	if err != nil {
		slog.WarnContext(r.Context(), "authoring: failed to update animation index", "animation_id", body.AnimationID, "error", err)
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to update animation index"})
		return
	}
	nextVariants, err := addVariantEntry(originalVariants, problemID, body.AnimationID, body.Label)
	if err != nil {
		slog.WarnContext(r.Context(), "authoring: failed to update variant registry", "problem_id", problemID, "animation_id", body.AnimationID, "error", err)
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to update variant registry"})
		return
	}
	src := scaffoldSource(body.AnimationID, firstNonEmpty(body.Label, body.AnimationID), name)
	if err := h.writeVariant(h.journalPath(), indexPath, variantsPath, resolved, string(originalIndex), string(originalVariants), nextIndex, nextVariants, src); err != nil {
		httputil.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to add animation variant"})
		return
	}
	rel, _ := filepath.Rel(h.Repo, resolved)
	httputil.WriteJSON(w, http.StatusOK, addVariantResponse{OK: true, Path: rel})
}

func (h *Handler) Build(w http.ResponseWriter, r *http.Request) {
	if !h.requireProfile(w, r) {
		return
	}
	var body struct {
		Target string `json:"target"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		httputil.WriteJSON(w, http.StatusBadRequest, buildResponse{OK: false, Output: "invalid json"})
		return
	}
	if body.Target == "federation" {
		httputil.WriteJSON(w, http.StatusOK, buildResponse{
			OK:     false,
			Target: "federation",
			Output: "The animation CDN is retired. Rebuild the manifest only.",
		})
		return
	}
	if !h.mu.TryLock() {
		httputil.WriteJSON(w, http.StatusConflict, buildResponse{OK: false, Output: "Another authoring write is in progress — try again shortly."})
		return
	}
	defer h.mu.Unlock()

	script := filepath.Join(h.packageRoot(), "scripts", "build-manifest.mjs")
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
	defer cancel()
	started := time.Now()
	cmd := exec.CommandContext(ctx, "node", script)
	cmd.Dir = h.packageRoot()
	var out boundedBuildOutput
	cmd.Stdout = &out
	cmd.Stderr = &out
	err := cmd.Run()
	durationMs := time.Since(started).Milliseconds()
	result := buildResponse{
		OK:         err == nil,
		Target:     "manifest",
		Output:     out.String(),
		DurationMs: &durationMs,
	}
	if err != nil {
		var exit *exec.ExitError
		if errors.As(err, &exit) {
			code := exit.ExitCode()
			result.Code = &code
		}
		httputil.WriteJSON(w, http.StatusInternalServerError, result)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, result)
}

func (h *Handler) requireProfile(w http.ResponseWriter, r *http.Request) bool {
	if h.Auth == nil {
		httputil.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "sign in required"})
		return false
	}
	p, status, msg := h.Auth.ProfileFromRequest(r.Context(), r)
	if status != 0 || p == nil {
		if status == 0 {
			status = http.StatusUnauthorized
		}
		if msg == "" {
			msg = "sign in required"
		}
		httputil.WriteJSON(w, status, map[string]string{"error": msg})
		return false
	}
	// The Hub rewrites animation source in the repository: an operator tool,
	// so a signed-in learner is not enough even on a development build.
	if !p.HasAdminPanelAccess() {
		httputil.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "admin access required"})
		return false
	}
	return true
}
