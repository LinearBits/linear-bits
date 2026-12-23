package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// Memory Scene display overlay: sort order + an explicit per-problem default,
// orthogonal to memory_scene_overrides (content) and memory_scene_retirements
// (hide/show). See activeSceneEntries and adminMemorySceneProblems for how
// memory_scene_display rows are merged into the learner and admin scene lists.

var errMemorySceneDisplayConflict = errors.New("memory scene display changed; reload and try again")

const maxMemorySceneDisplayBody = 16 << 10
const platformFrontSceneID = "front-scene"

type memorySceneDisplayOrderItem struct {
	SceneID         string `json:"sceneId"`
	ExpectedVersion int64  `json:"expectedVersion"`
}

type memorySceneDisplayOrderRequest struct {
	Items []memorySceneDisplayOrderItem `json:"items"`
}

type memorySceneSetDefaultRequest struct {
	ExpectedVersion int64  `json:"expectedVersion"`
	Reason          string `json:"reason"`
}

func memorySceneDisplayByProblem(
	rows []memorySceneDisplayRow,
) map[string]map[string]memorySceneDisplayRow {
	out := make(map[string]map[string]memorySceneDisplayRow)
	for _, row := range rows {
		if out[row.ProblemID] == nil {
			out[row.ProblemID] = make(map[string]memorySceneDisplayRow)
		}
		out[row.ProblemID][row.SceneID] = row
	}
	return out
}

func applyAdminMemorySceneDisplay(
	scene *adminMemoryScene,
	problemID string,
	display map[string]map[string]memorySceneDisplayRow,
) {
	row, ok := display[problemID][scene.ID]
	if !ok {
		return
	}
	scene.SortOrder = row.SortOrder
	scene.IsDefault = row.IsDefault
	scene.DisplayVersion = row.Version
}

// memorySceneFallbackOrder ranks a scene with no saved sort_order on the same
// scale ReorderMemorySceneDisplay writes (position*10). Ranking it by raw
// position put a scene created after a reorder (0, 10, 20) at rank 3 — second
// instead of last.
func memorySceneFallbackOrder(position int) int { return position * 10 }

// applyMemorySceneDisplayOrder re-sorts an already-built active-samples list:
//   - when any sample has an explicit admin sort_order: is_default first, then
//     numeric order (saved sort_order or fallback position*10), then community
//     reactionScore descending;
//   - when no sample has an explicit admin sort_order: is_default first, then
//     community reactionScore descending, then fallback position*10.
//
// Choosing one total order per problem prevents comparator cycles when some
// samples carry saved sort_order rows and sibling samples only carry reactions.
func applyMemorySceneDisplayOrder(
	samples []json.RawMessage,
	ids []string,
	rows map[string]memorySceneDisplayRow,
	reactions map[string]memorySceneReactionSummary,
) []json.RawMessage {
	type rankedSample struct {
		sample        json.RawMessage
		isDefault     bool
		order         int
		reactionScore int
	}
	ranked := make([]rankedSample, len(samples))
	anyExplicitOrder := false
	for i, sample := range samples {
		entry := rankedSample{sample: sample, order: memorySceneFallbackOrder(i)}
		if row, ok := rows[ids[i]]; ok {
			entry.isDefault = row.IsDefault
			if row.SortOrder != nil {
				anyExplicitOrder = true
				entry.order = *row.SortOrder
			}
		}
		if summary, ok := reactions[ids[i]]; ok {
			entry.reactionScore = summary.Score
		}
		ranked[i] = entry
	}
	sort.SliceStable(ranked, func(i, j int) bool {
		if ranked[i].isDefault != ranked[j].isDefault {
			return ranked[i].isDefault
		}
		if anyExplicitOrder {
			if ranked[i].order != ranked[j].order {
				return ranked[i].order < ranked[j].order
			}
			return ranked[i].reactionScore > ranked[j].reactionScore
		}
		if ranked[i].reactionScore != ranked[j].reactionScore {
			return ranked[i].reactionScore > ranked[j].reactionScore
		}
		return ranked[i].order < ranked[j].order
	})
	out := make([]json.RawMessage, len(ranked))
	for i, entry := range ranked {
		out[i] = entry.sample
	}
	return out
}

func applyMemorySceneReactionSummary(
	sample json.RawMessage,
	summary memorySceneReactionSummary,
) (json.RawMessage, error) {
	if len(summary.Counts) == 0 && summary.Score == 0 {
		return sample, nil
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(sample, &fields); err != nil {
		return nil, err
	}
	scoreJSON, err := json.Marshal(summary.Score)
	if err != nil {
		return nil, err
	}
	fields["reactionScore"] = scoreJSON
	if len(summary.Counts) > 0 {
		countsJSON, err := json.Marshal(summary.Counts)
		if err != nil {
			return nil, err
		}
		fields["reactionCounts"] = countsJSON
	}
	return json.Marshal(fields)
}

// reorderAdminMemorySceneList applies the same is_default/sort_order rule to
// the admin single-problem scenes list. Deleted scenes are not meaningfully
// orderable via display metadata (retire/restore already governs whether they
// appear to learners at all), so they are left out of the ranking and appended
// back in their original relative order.
func reorderAdminMemorySceneList(scenes []adminMemoryScene) []adminMemoryScene {
	type ranked struct {
		scene adminMemoryScene
		order int
	}
	active := make([]ranked, 0, len(scenes))
	deleted := make([]adminMemoryScene, 0)
	for _, scene := range scenes {
		if scene.Deleted {
			deleted = append(deleted, scene)
			continue
		}
		order := memorySceneFallbackOrder(len(active))
		if scene.SortOrder != nil {
			order = *scene.SortOrder
		}
		active = append(active, ranked{scene: scene, order: order})
	}
	sort.SliceStable(active, func(i, j int) bool {
		if active[i].scene.IsDefault != active[j].scene.IsDefault {
			return active[i].scene.IsDefault
		}
		return active[i].order < active[j].order
	})
	out := make([]adminMemoryScene, 0, len(scenes))
	for _, r := range active {
		out = append(out, r.scene)
	}
	return append(out, deleted...)
}

func decodeMemorySceneDisplayJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxMemorySceneDisplayBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory scene display payload")
		return false
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory scene display payload")
		return false
	}
	return true
}

func validateMemorySceneDisplayOrder(
	problem adminMemorySceneProblem,
	body memorySceneDisplayOrderRequest,
) error {
	if len(body.Items) == 0 {
		return errors.New("items is required")
	}
	knownActive := make(map[string]bool, len(problem.Scenes))
	for _, scene := range problem.Scenes {
		if !scene.Deleted {
			knownActive[scene.ID] = true
		}
	}
	seen := make(map[string]bool, len(body.Items))
	for i := range body.Items {
		id := strings.TrimSpace(body.Items[i].SceneID)
		body.Items[i].SceneID = id
		if id == "" || !knownActive[id] {
			return fmt.Errorf("unknown active scene %q for this problem", body.Items[i].SceneID)
		}
		if seen[id] {
			return fmt.Errorf("duplicate scene %q", id)
		}
		seen[id] = true
		if body.Items[i].ExpectedVersion < 0 {
			return fmt.Errorf("scene %q expectedVersion must be >= 0", id)
		}
	}
	return nil
}

func listMemorySceneStateForAdminProblem(
	ctx context.Context,
	store memorySceneStore,
	topicID string,
) (memorySceneState, error) {
	if _, isRepo := store.(*Repository); isRepo && topicID != "" {
		return store.ListMemorySceneStateForTopic(ctx, topicID)
	}
	return store.ListMemorySceneState(ctx)
}

// writeMemorySceneDisplayResult re-reads memory scene state and answers with
// the fresh, display-ordered single-problem shape handleListAdminMemoryScenes
// already produces per problem — the same "reuse the existing GET shape"
// contract adminMemorySceneTarget's callers rely on.
func (h *Handler) writeMemorySceneDisplayResult(
	w http.ResponseWriter,
	r *http.Request,
	store memorySceneStore,
	topicID string,
	problemID string,
) {
	state, err := listMemorySceneStateForAdminProblem(r.Context(), store, topicID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load memory scene failed")
		return
	}
	problem, ok := findAdminMemorySceneProblem(&h.sceneBook, state, problemID)
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "unknown memory-scene problem")
		return
	}
	problem.Scenes = reorderAdminMemorySceneList(problem.Scenes)
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, problem)
}

func (h *Handler) handleReorderAdminMemoryScenes(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memorySceneAdmin(w, r, false)
	if !ok {
		return
	}
	if err := h.sceneBook.load(); err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return
	}
	problemID := strings.TrimSpace(r.PathValue("problemId"))
	catalogProblem, exists := h.sceneBook.problemByID[problemID]
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, "unknown memory-scene problem")
		return
	}
	var body memorySceneDisplayOrderRequest
	if !decodeMemorySceneDisplayJSON(w, r, &body) {
		return
	}
	store, ok := h.memorySceneStore(w)
	if !ok {
		return
	}
	state, err := listMemorySceneStateForAdminProblem(r.Context(), store, catalogProblem.TopicID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load memory scene failed")
		return
	}
	current, ok := findAdminMemorySceneProblem(&h.sceneBook, state, problemID)
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "unknown memory-scene problem")
		return
	}
	if err := validateMemorySceneDisplayOrder(current, body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	audit := memorySceneAuditContextFor(actor, r)
	err = store.ReorderMemorySceneDisplay(r.Context(), catalogProblem.TopicID, problemID, body.Items, audit)
	if errors.Is(err, errMemorySceneDisplayConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "reorder memory scenes failed")
		return
	}
	h.writeMemorySceneDisplayResult(w, r, store, catalogProblem.TopicID, problemID)
}

func (h *Handler) handleSetDefaultAdminMemoryScene(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memorySceneAdmin(w, r, false)
	if !ok {
		return
	}
	if !actor.IsAdminTier() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return
	}
	if err := h.sceneBook.load(); err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return
	}
	problemID := strings.TrimSpace(r.PathValue("problemId"))
	sceneID := strings.TrimSpace(r.PathValue("sceneId"))
	catalogProblem, exists := h.sceneBook.problemByID[problemID]
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, "unknown memory-scene problem")
		return
	}
	if sceneID == platformFrontSceneID && isRemovedIllustration(problemID, platformFrontSceneID) {
		httputil.WriteErr(w, http.StatusConflict, "front illustration unavailable")
		return
	}
	var body memorySceneSetDefaultRequest
	if !decodeMemorySceneDisplayJSON(w, r, &body) {
		return
	}
	if body.ExpectedVersion < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "expectedVersion must be >= 0")
		return
	}
	store, ok := h.memorySceneStore(w)
	if !ok {
		return
	}
	state, err := listMemorySceneStateForAdminProblem(r.Context(), store, catalogProblem.TopicID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load memory scene failed")
		return
	}
	if sceneID != platformFrontSceneID {
		_, scene, ok := adminMemorySceneTarget(&h.sceneBook, w, r, state)
		if !ok {
			return
		}
		if scene.Deleted {
			httputil.WriteErr(w, http.StatusConflict, "cannot set a deleted scene as the default")
			return
		}
	}
	audit := memorySceneAuditContextFor(actor, r)
	audit.Reason = strings.TrimSpace(pgtext.Text(body.Reason))
	if utf8.RuneCountInString(audit.Reason) > 500 {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be at most 500 characters")
		return
	}
	err = store.SaveDefaultMemoryScene(
		r.Context(), catalogProblem.TopicID, problemID, sceneID, body.ExpectedVersion, audit,
	)
	if errors.Is(err, errMemorySceneDisplayConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "set default memory scene failed")
		return
	}
	h.writeMemorySceneDisplayResult(w, r, store, catalogProblem.TopicID, problemID)
}
