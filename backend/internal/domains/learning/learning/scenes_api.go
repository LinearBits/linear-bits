package learning

import (
	_ "embed"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// scene_book.json is exported from linear-learn by `npm run export-scene-book`
// (scripts/export-scene-book.mts); `npm run check-scene-book` fails CI when it
// drifts from the TS authoring volumes.
//
// It lives here rather than in a public JS chunk so admin retirements and
// overrides apply on the next request. The `scenes` release flag is the
// operator kill switch. Memory Rooms stay behind `problem_scenes`; this book
// does not.
//
//go:embed scene_book.json
var sceneBookJSON []byte

type sceneBookCache struct {
	once        sync.Once
	topicByID   map[string]*sceneTopic
	topicIndex  []sceneTopicSummary
	problemByID map[string]sceneCatalogProblem
	problems    []sceneCatalogProblem
	assets      []adminMemorySceneAsset
	assetBySrc  map[string]adminMemorySceneAsset
	loadErr     error
}

// load parses the embedded book once per owner instance. A parse failure is
// kept and answered as 503 rather than panicking the process: a malformed
// export must not take down every other learning route.
func (c *sceneBookCache) load() error {
	c.once.Do(func() {
		state, err := parseSceneBook(sceneBookJSON)
		if err != nil {
			c.loadErr = err
			return
		}
		c.topicByID = state.topicByID
		c.topicIndex = state.topicIndex
		c.problemByID = state.problemByID
		c.problems = state.problems
		c.assets = state.assets
		c.assetBySrc = state.assetBySrc
	})
	return c.loadErr
}

func ValidateSceneBook() error {
	_, err := parseSceneBook(sceneBookJSON)
	return err
}

func (h *Handler) registerSceneRoutes(mux, free, saved httproute.Router) {
	open := httproute.With(free, httproute.Access(httproute.Public))
	userSaved := httproute.With(saved, httproute.Access(httproute.User))
	userFree := httproute.With(free, httproute.Access(httproute.User))
	delegatedFree := httproute.With(free, httproute.Access(httproute.Delegated))
	open.HandleFunc("GET /api/learn/scenes", h.learnGated(privateSceneResponse(h.handleGetSceneTopics)))
	open.HandleFunc("GET /api/learn/scenes/{topicId}", h.learnGated(privateSceneResponse(h.handleGetSceneTopic)))
	userSaved.HandleFunc("GET /api/memory-scene-preferences", h.learnGated(h.handleGetMemoryScenePreferences))
	userSaved.HandleFunc("PUT /api/memory-scene-preferences", h.learnGated(h.handlePutMemoryScenePreferences))
	delegatedFree.HandleFunc("GET /api/content-reactions/{entityType}/{entityId}", h.learnGated(h.handleGetContentReaction))
	userFree.HandleFunc("PUT /api/content-reactions/{entityType}/{entityId}", h.learnGated(h.handlePutContentReaction))
	open.HandleFunc("GET /api/learn/scene-images/{file}", h.learnGated(h.handleGetSceneImage))
	h.registerSceneConsoleRoutes(httproute.With(mux, httproute.Access(httproute.Staff), httproute.Denied("forbidden")))
}

// The console half is declared staff-only where it is handed its router. It
// keeps the name mux because the client route contract test
// (web/src/platform/api/learningRouteContract.test.ts) reads these
// registrations by their `mux.HandleFunc(` spelling.
func (h *Handler) registerSceneConsoleRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/memory-scenes", h.learnGated(h.handleListAdminMemoryScenes))
	mux.HandleFunc("POST /api/admin/memory-scenes/{problemId}", h.learnGated(h.invalidatesSceneTopics(h.handleCreateAdminMemoryScene)))
	mux.HandleFunc("PATCH /api/admin/memory-scenes/{problemId}/{sceneId}", h.learnGated(h.invalidatesSceneTopics(h.handleUpdateAdminMemoryScene)))
	mux.HandleFunc("POST /api/admin/memory-scenes/{problemId}/{sceneId}/publish", h.learnGated(h.invalidatesSceneTopics(h.handlePublishAdminMemoryScene)))
	mux.HandleFunc("POST /api/admin/memory-scenes/{problemId}/{sceneId}/unpublish", h.learnGated(h.invalidatesSceneTopics(h.handleUnpublishAdminMemoryScene)))
	// Scene Book artwork is the raw image body, capped at maxMemorySceneImageBytes
	// by the handler and by migration 249 (the console sends WebP, usually far
	// less). Its deadline lets the upload finish on a slow admin connection; the
	// server default is sized for JSON CRUD and would cancel the insert mid-upload.
	httproute.With(mux, httproute.Timeout(60*time.Second), httproute.MaxBody(maxMemorySceneImageBytes+(64<<10))).
		HandleFunc("POST /api/admin/memory-scene-images", h.learnGated(h.handleUploadAdminMemorySceneImage))
	mux.HandleFunc("PUT /api/admin/memory-scenes/{problemId}/order", h.learnGated(h.invalidatesSceneTopics(h.handleReorderAdminMemoryScenes)))
	mux.HandleFunc("POST /api/admin/memory-scenes/{problemId}/{sceneId}/set-default", h.learnGated(h.invalidatesSceneTopics(h.handleSetDefaultAdminMemoryScene)))
}

// privateSceneResponse sets the learner scene policy up front; a refusal or
// failure the handler answers afterwards is still never cached.
func privateSceneResponse(next http.HandlerFunc) http.HandlerFunc {
	return httproute.NoStoreOnError(func(w http.ResponseWriter, r *http.Request) {
		sceneCacheControl(w)
		next(w, r)
	})
}

// sceneAllowance is the per-problem unlocked plate budget for one request.
// A negative value means unlimited. Live traffic is always unlimited; the
// type remains so applySceneAllowance can still redact if a caller passes
// a finite budget (tests, a future lock).
type sceneAllowance int

const sceneAllowanceUnlimited sceneAllowance = -1

func (a sceneAllowance) unlimited() bool { return a < 0 }

// resolveSceneAllowance is the Scene Book gate: the `scenes` release flag
// and a loaded book. Every caller — guest, free, Pro — reads every plate.
func (h *Handler) resolveSceneAllowance(
	w http.ResponseWriter, r *http.Request,
) (sceneAllowance, bool) {
	if !h.requireReleaseFeature(w, r, featureflags.Scenes) {
		return 0, false
	}
	if err := h.sceneBook.load(); err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return 0, false
	}
	return sceneAllowanceUnlimited, true
}

// sceneCacheControl marks learner scene GETs private and briefly reusable.
// Shared caches stay out (Cookie Vary). Admin retirements still use no-store
// on mutating/admin routes so a retired plate cannot linger there.
func sceneCacheControl(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "private, max-age=60")
	for _, value := range w.Header().Values("Vary") {
		for _, token := range strings.Split(value, ",") {
			if strings.EqualFold(strings.TrimSpace(token), "Cookie") {
				return
			}
		}
	}
	w.Header().Add("Vary", "Cookie")
}

func (h *Handler) handleGetSceneTopics(w http.ResponseWriter, r *http.Request) {
	allowance, ok := h.resolveSceneAllowance(w, r)
	if !ok {
		return
	}
	store, ok := h.memorySceneStore(w)
	if !ok {
		return
	}
	topics, err := h.sceneTopicIndex(r.Context(), store)
	var buildErr sceneEntriesError
	if errors.As(err, &buildErr) {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load scene availability failed")
		return
	}
	sceneCacheControl(w)
	httputil.WriteJSON(w, http.StatusOK, sceneTopicsResponse{
		Topics:         topics,
		SceneAllowance: allowance,
	})
}

func (h *Handler) handleGetSceneTopic(w http.ResponseWriter, r *http.Request) {
	allowance, ok := h.resolveSceneAllowance(w, r)
	if !ok {
		return
	}
	topicID := strings.TrimSpace(r.PathValue("topicId"))
	topic, ok := h.sceneBook.topicByID[topicID]
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "unknown scene topic")
		return
	}
	store, ok := h.memorySceneStore(w)
	if !ok {
		return
	}
	entries, err := h.activeSceneTopicEntries(r.Context(), store, topicID, topic.Entries)
	var buildErr sceneEntriesError
	if errors.As(err, &buildErr) {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load scene availability failed")
		return
	}
	entries, err = applySceneAllowance(entries, allowance)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return
	}
	sceneCacheControl(w)
	httputil.WriteJSON(w, http.StatusOK, sceneTopicDetailResponse{
		ID:             topic.ID,
		Title:          topic.Title,
		Blurb:          topic.Blurb,
		Entries:        entries,
		SceneAllowance: allowance,
	})
}

// applySceneAllowance redacts every plate past the caller's allowance.
// Live traffic passes unlimited. A finite budget still withholds trigger,
// story, art and motif ids and marks the plate `"locked": true`, so a
// future lock does not have to reinvent the whitelist.
func applySceneAllowance(
	entries []json.RawMessage, allowance sceneAllowance,
) ([]json.RawMessage, error) {
	if allowance.unlimited() {
		return entries, nil
	}
	out := make([]json.RawMessage, 0, len(entries))
	for _, raw := range entries {
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(raw, &fields); err != nil {
			return nil, err
		}
		var samples []json.RawMessage
		if err := json.Unmarshal(fields["samples"], &samples); err != nil {
			return nil, err
		}
		for i := range samples {
			if i < int(allowance) {
				continue
			}
			redacted, err := redactSceneSample(samples[i])
			if err != nil {
				return nil, err
			}
			samples[i] = redacted
		}
		encoded, err := json.Marshal(samples)
		if err != nil {
			return nil, err
		}
		fields["samples"] = encoded
		// The entry's own notes are per-problem, not per-plate, so they travel
		// with the allowance: a reader who can open a plate reads the notes
		// beside it, and a reader with no allowance gets neither.
		if allowance <= 0 && len(samples) > 0 {
			redacted, err := redactSceneNotes(fields["problem"])
			if err != nil {
				return nil, err
			}
			fields["problem"] = redacted
		}
		encoded, err = json.Marshal(fields)
		if err != nil {
			return nil, err
		}
		out = append(out, encoded)
	}
	return out, nil
}

// redactSceneSample rebuilds a plate from its identity alone. It is a
// whitelist, not a delete list: a new authored prose field added to the scene
// schema is withheld by default instead of leaking until someone remembers to
// add it here.
func redactSceneSample(sample json.RawMessage) (json.RawMessage, error) {
	var identity struct {
		ID    string `json:"id"`
		Title string `json:"title"`
	}
	if err := json.Unmarshal(sample, &identity); err != nil {
		return nil, err
	}
	return json.Marshal(map[string]any{
		"id":     identity.ID,
		"title":  identity.Title,
		"locked": true,
	})
}

// redactSceneNotes strips the recall method from an entry with no readable
// plate, keeping only what identifies and advertises it.
//
// Kept: id, family, title, studioItemId, uncataloged — identity, the pairing
// key, and the handles a "open the problem" link needs. The entry's `method`
// and `eyebrow` sit outside this object and are also kept: naming the
// technique is the hook, not the goods.
//
// Withheld: invariant, steps, mnemonic, pitfall, edgeCases and both
// complexities. Together those are the worked method — the thing the plate is
// a picture OF. Serving them beside a locked plate would have made the lock
// decorative.
//
// A whitelist, so a new authored note field is withheld by default.
func redactSceneNotes(problem json.RawMessage) (json.RawMessage, error) {
	var identity struct {
		ID           string `json:"id"`
		Family       string `json:"family"`
		Title        string `json:"title"`
		StudioItemID string `json:"studioItemId"`
		Uncataloged  bool   `json:"uncataloged"`
	}
	if err := json.Unmarshal(problem, &identity); err != nil {
		return nil, err
	}
	kept := map[string]any{
		"id":     identity.ID,
		"family": identity.Family,
		"title":  identity.Title,
		"locked": true,
	}
	if identity.StudioItemID != "" {
		kept["studioItemId"] = identity.StudioItemID
	}
	if identity.Uncataloged {
		kept["uncataloged"] = true
	}
	return json.Marshal(kept)
}
