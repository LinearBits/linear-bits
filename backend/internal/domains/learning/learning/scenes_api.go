package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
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

const sceneBookSchemaVersion = 1

type sceneBookDoc struct {
	SchemaVersion int             `json:"schemaVersion"`
	SourceDigest  string          `json:"sourceDigest"`
	TopicCount    int             `json:"topicCount"`
	SceneCount    int             `json:"sceneCount"`
	Topics        json.RawMessage `json:"topics"`
}

// sceneTopic keeps entries as RawMessage. The service reads only identity and
// display metadata for retirement filtering; the full authored payload stays
// opaque so new prose fields round-trip without a matching Go struct change.
type sceneTopic struct {
	ID      string            `json:"id"`
	Title   string            `json:"title"`
	Blurb   string            `json:"blurb"`
	Entries []json.RawMessage `json:"entries"`
}

// sceneTopicSummary counts problems with at least one visible scene without
// shipping any scene content in the topic rail.
type sceneTopicSummary struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Blurb  string `json:"blurb"`
	Scenes int    `json:"scenes"`
}

type sceneEntryMetadata struct {
	Problem struct {
		ID    string `json:"id"`
		Title string `json:"title"`
	} `json:"problem"`
	Samples []sceneSampleMetadata `json:"samples"`
}

type sceneSampleMetadata struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Trigger string `json:"trigger"`
	Story   string `json:"story"`
	Art     struct {
		Kind string `json:"kind"`
		Src  string `json:"src"`
	} `json:"art"`
	MotifIDs []string `json:"motifIds"`
}

type sceneCatalogProblem struct {
	TopicID      string
	TopicTitle   string
	ProblemID    string
	ProblemTitle string
	Samples      []sceneSampleMetadata
}

type memorySceneRetirement struct {
	TopicID        string
	ProblemID      string
	SceneID        string
	DeletedAt      time.Time
	DeletedByID    *string
	DeletedByEmail *string
}

type memorySceneAuditContext struct {
	ActorProfileID string
	ActorEmail     string
	ActorRole      string
	IP             string
	UserAgent      string
	RequestID      string
	Reason         string
	// Action is the audit verb for a retire/restore: "unpublish"/"publish".
	Action string
}

type memorySceneOverride struct {
	TopicID        string
	ProblemID      string
	SceneID        string
	Source         string
	Title          string
	Trigger        string
	Story          string
	ArtSrc         *string
	MotifIDs       []string
	Version        int64
	CreatedAt      time.Time
	UpdatedAt      time.Time
	UpdatedByID    *string
	UpdatedByEmail *string
}

// memorySceneDisplayRow is one admin display-order/default overlay row from
// public.memory_scene_display. Orthogonal to memorySceneOverride (content) and
// memorySceneRetirement (hide/show): a problem can have a display row for a
// scene it has never otherwise customized.
type memorySceneDisplayRow struct {
	TopicID        string
	ProblemID      string
	SceneID        string
	SortOrder      *int
	IsDefault      bool
	Version        int64
	UpdatedAt      time.Time
	UpdatedByID    *string
	UpdatedByEmail *string
}

type memorySceneState struct {
	Retirements []memorySceneRetirement
	Overrides   []memorySceneOverride
	Display     []memorySceneDisplayRow
	Reactions   map[string]map[string]memorySceneReactionSummary
}

type sceneBookState struct {
	topicByID   map[string]*sceneTopic
	topicIndex  []sceneTopicSummary
	problemByID map[string]sceneCatalogProblem
	problems    []sceneCatalogProblem
	assets      []adminMemorySceneAsset
	assetBySrc  map[string]adminMemorySceneAsset
}

type memorySceneStore interface {
	ListMemorySceneState(context.Context) (memorySceneState, error)
	ListMemorySceneStateForTopic(context.Context, string) (memorySceneState, error)
	RetireMemoryScene(
		context.Context,
		string,
		string,
		string,
		memorySceneAuditContext,
	) (bool, error)
	RestoreMemoryScene(
		context.Context,
		string,
		string,
		string,
		memorySceneAuditContext,
	) (bool, error)
	CreateMemoryScene(
		ctx context.Context,
		override memorySceneOverride,
		published bool,
		audit memorySceneAuditContext,
	) (memorySceneOverride, error)
	UpdateMemoryScene(
		context.Context,
		memorySceneOverride,
		memorySceneOverride,
		int64,
		memorySceneAuditContext,
	) (memorySceneOverride, error)
	ReorderMemorySceneDisplay(
		ctx context.Context,
		topicID string,
		problemID string,
		items []memorySceneDisplayOrderItem,
		audit memorySceneAuditContext,
	) error
	SetDefaultMemoryScene(
		ctx context.Context,
		topicID string,
		problemID string,
		sceneID string,
		expectedVersion int64,
		audit memorySceneAuditContext,
	) error
}

var (
	sceneBookOnce    sync.Once
	sceneTopicByID   map[string]*sceneTopic
	sceneTopicIndex  []sceneTopicSummary
	sceneProblemByID map[string]sceneCatalogProblem
	sceneProblems    []sceneCatalogProblem
	sceneAssets      []adminMemorySceneAsset
	sceneAssetBySrc  map[string]adminMemorySceneAsset
	sceneBookLoadErr error
)

func sceneBookDigest(topics json.RawMessage) (string, error) {
	var compact bytes.Buffer
	if err := json.Compact(&compact, topics); err != nil {
		return "", fmt.Errorf("parse scene book topics: %w", err)
	}
	digest := sha256.Sum256(compact.Bytes())
	return fmt.Sprintf("%x", digest), nil
}

func parseSceneBook(body []byte) (sceneBookState, error) {
	var state sceneBookState
	var doc sceneBookDoc
	if err := json.Unmarshal(body, &doc); err != nil {
		return state, fmt.Errorf("parse scene book export: %w", err)
	}
	if doc.SchemaVersion != sceneBookSchemaVersion {
		return state, fmt.Errorf("scene book schema version %d, want %d", doc.SchemaVersion, sceneBookSchemaVersion)
	}
	digest, err := sceneBookDigest(doc.Topics)
	if err != nil {
		return state, err
	}
	if doc.SourceDigest != digest {
		return state, errors.New("scene book export has stale lifecycle identity")
	}
	var topics []sceneTopic
	if err := json.Unmarshal(doc.Topics, &topics); err != nil {
		return state, fmt.Errorf("parse scene book topics: %w", err)
	}
	if len(topics) == 0 {
		return state, errors.New("scene book has no topics")
	}
	if doc.TopicCount != len(topics) {
		return state, fmt.Errorf("scene book has %d topics, metadata says %d", len(topics), doc.TopicCount)
	}

	state.topicByID = make(map[string]*sceneTopic, len(topics))
	state.topicIndex = make([]sceneTopicSummary, 0, len(topics))
	state.problemByID = make(map[string]sceneCatalogProblem)
	state.problems = make([]sceneCatalogProblem, 0, doc.SceneCount)
	state.assetBySrc = make(map[string]adminMemorySceneAsset)
	sceneCount := 0
	for i := range topics {
		topic := &topics[i]
		topic.ID = strings.TrimSpace(topic.ID)
		if topic.ID == "" {
			return state, errors.New("scene book contains a topic without an id")
		}
		if _, exists := state.topicByID[topic.ID]; exists {
			return state, fmt.Errorf("duplicate scene topic id %q", topic.ID)
		}
		if len(topic.Entries) == 0 {
			return state, fmt.Errorf("scene topic %q has no entries", topic.ID)
		}
		state.topicByID[topic.ID] = topic
		state.topicIndex = append(state.topicIndex, sceneTopicSummary{
			ID: topic.ID, Title: topic.Title, Blurb: topic.Blurb,
			Scenes: len(topic.Entries),
		})
		sceneCount += len(topic.Entries)
		for _, raw := range topic.Entries {
			var entry sceneEntryMetadata
			if err := json.Unmarshal(raw, &entry); err != nil {
				return state, fmt.Errorf("parse scene entry in %q: %w", topic.ID, err)
			}
			entry.Problem.ID = strings.TrimSpace(entry.Problem.ID)
			if entry.Problem.ID == "" {
				return state, fmt.Errorf("scene entry in %q has no problem id", topic.ID)
			}
			if len(entry.Samples) > 3 {
				return state, fmt.Errorf("scene problem %q has %d samples, maximum 3", entry.Problem.ID, len(entry.Samples))
			}
			if _, exists := state.problemByID[entry.Problem.ID]; exists {
				return state, fmt.Errorf("duplicate scene problem id %q", entry.Problem.ID)
			}
			seenSamples := make(map[string]bool, len(entry.Samples))
			for j := range entry.Samples {
				entry.Samples[j].ID = strings.TrimSpace(entry.Samples[j].ID)
				if entry.Samples[j].ID == "" || seenSamples[entry.Samples[j].ID] {
					return state, fmt.Errorf("scene problem %q has a blank or duplicate sample id", entry.Problem.ID)
				}
				seenSamples[entry.Samples[j].ID] = true
				if src := strings.TrimSpace(entry.Samples[j].Art.Src); src != "" {
					state.assetBySrc[src] = adminMemorySceneAsset{
						Src: src, Label: entry.Samples[j].Title,
					}
				}
			}
			problem := sceneCatalogProblem{
				TopicID: topic.ID, TopicTitle: topic.Title,
				ProblemID: entry.Problem.ID, ProblemTitle: entry.Problem.Title,
				Samples: entry.Samples,
			}
			state.problemByID[problem.ProblemID] = problem
			state.problems = append(state.problems, problem)
		}
	}
	if doc.SceneCount != sceneCount {
		return state, fmt.Errorf("scene book has %d scenes, metadata says %d", sceneCount, doc.SceneCount)
	}
	state.assets = make([]adminMemorySceneAsset, 0, len(state.assetBySrc))
	for _, asset := range state.assetBySrc {
		state.assets = append(state.assets, asset)
	}
	sort.Slice(state.assets, func(i, j int) bool {
		return state.assets[i].Label < state.assets[j].Label
	})
	return state, nil
}

// loadSceneBook parses the embedded book once. A parse failure is kept and
// answered as 503 rather than panicking the process: a malformed export must
// not take down every other learning route.
func loadSceneBook() error {
	sceneBookOnce.Do(func() {
		state, err := parseSceneBook(sceneBookJSON)
		if err != nil {
			sceneBookLoadErr = err
			return
		}
		sceneTopicByID = state.topicByID
		sceneTopicIndex = state.topicIndex
		sceneProblemByID = state.problemByID
		sceneProblems = state.problems
		sceneAssets = state.assets
		sceneAssetBySrc = state.assetBySrc
	})
	return sceneBookLoadErr
}

func ValidateSceneBook() error { return loadSceneBook() }

func (h *Handler) registerSceneRoutes(mux, free, saved httproute.Router) {
	free.HandleFunc("GET /api/learn/scenes", h.learnGated(privateSceneResponse(h.handleGetSceneTopics)))
	free.HandleFunc("GET /api/learn/scenes/{topicId}", h.learnGated(privateSceneResponse(h.handleGetSceneTopic)))
	saved.HandleFunc("GET /api/memory-scene-preferences", h.learnGated(h.handleGetMemoryScenePreferences))
	saved.HandleFunc("PUT /api/memory-scene-preferences", h.learnGated(h.handlePutMemoryScenePreferences))
	free.HandleFunc("GET /api/content-reactions/{entityType}/{entityId}", h.learnGated(h.handleGetContentReaction))
	free.HandleFunc("PUT /api/content-reactions/{entityType}/{entityId}", h.learnGated(h.handlePutContentReaction))
	free.HandleFunc("GET /api/learn/scene-images/{file}", h.learnGated(h.handleGetSceneImage))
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
	if err := loadSceneBook(); err != nil {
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
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"topics":         topics,
		"sceneAllowance": allowance,
	})
}

func (h *Handler) handleGetSceneTopic(w http.ResponseWriter, r *http.Request) {
	allowance, ok := h.resolveSceneAllowance(w, r)
	if !ok {
		return
	}
	topicID := strings.TrimSpace(r.PathValue("topicId"))
	topic, ok := sceneTopicByID[topicID]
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
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"id":             topic.ID,
		"title":          topic.Title,
		"blurb":          topic.Blurb,
		"entries":        entries,
		"sceneAllowance": allowance,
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
