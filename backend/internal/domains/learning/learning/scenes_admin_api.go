package learning

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

func (h *Handler) memorySceneStore(w http.ResponseWriter) (memorySceneStore, bool) {
	return storeOrUnavailable[memorySceneStore](h, w, "memory scene administration unavailable")
}

func retirementKey(problemID, sceneID string) string { return problemID + "\x00" + sceneID }

func retirementMap(rows []memorySceneRetirement) map[string]memorySceneRetirement {
	out := make(map[string]memorySceneRetirement, len(rows))
	for _, row := range rows {
		out[retirementKey(row.ProblemID, row.SceneID)] = row
	}
	return out
}

func activeSceneEntries(
	entries []json.RawMessage,
	state memorySceneState,
) ([]json.RawMessage, error) {
	retired := retirementMap(state.Retirements)
	overrides := memorySceneOverridesByProblem(state.Overrides)
	display := memorySceneDisplayByProblem(state.Display)
	out := make([]json.RawMessage, 0, len(entries))
	for _, raw := range entries {
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(raw, &fields); err != nil {
			return nil, err
		}
		var problem struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(fields["problem"], &problem); err != nil {
			return nil, err
		}
		var samples []json.RawMessage
		if err := json.Unmarshal(fields["samples"], &samples); err != nil {
			return nil, err
		}
		active := make([]json.RawMessage, 0, len(samples)+len(overrides[problem.ID]))
		// activeIDs tracks active's sample ids in lockstep so a display-order
		// merge below does not need to re-unmarshal every sample to find them.
		activeIDs := make([]string, 0, len(samples)+len(overrides[problem.ID]))
		seen := make(map[string]bool, len(samples))
		for _, sample := range samples {
			var identity struct {
				ID string `json:"id"`
			}
			if err := json.Unmarshal(sample, &identity); err != nil {
				return nil, err
			}
			if isRemovedIllustration(problem.ID, identity.ID) {
				continue
			}
			seen[identity.ID] = true
			if override, ok := overrides[problem.ID][identity.ID]; ok {
				patched, err := applyMemorySceneOverride(sample, override)
				if err != nil {
					return nil, err
				}
				sample = patched
			}
			if _, deleted := retired[retirementKey(problem.ID, identity.ID)]; !deleted {
				active = append(active, sample)
				activeIDs = append(activeIDs, identity.ID)
			}
		}
		created := make([]memorySceneOverride, 0)
		for sceneID, override := range overrides[problem.ID] {
			if isRemovedIllustration(problem.ID, sceneID) {
				continue
			}
			if override.Source == memorySceneSourceCreated && !seen[sceneID] {
				created = append(created, override)
			}
		}
		sort.Slice(created, func(i, j int) bool { return created[i].SceneID < created[j].SceneID })
		for _, override := range created {
			if _, deleted := retired[retirementKey(problem.ID, override.SceneID)]; deleted {
				continue
			}
			sample, err := memorySceneCreatedSample(override)
			if err != nil {
				return nil, err
			}
			active = append(active, sample)
			activeIDs = append(activeIDs, override.SceneID)
		}
		problemReactions := state.Reactions[problem.ID]
		if len(problemReactions) > 0 {
			for i, sceneID := range activeIDs {
				if summary, ok := problemReactions[sceneID]; ok {
					patched, err := applyMemorySceneReactionSummary(active[i], summary)
					if err != nil {
						return nil, err
					}
					active[i] = patched
				}
			}
		}
		// Additive: a problem with zero memory_scene_display rows and zero
		// community reactions skips this entirely, so its order stays
		// byte-identical to the pre-display-feature embedded-then-admin-created
		// order built above.
		if rows := display[problem.ID]; len(rows) > 0 || len(problemReactions) > 0 {
			active = applyMemorySceneDisplayOrder(active, activeIDs, rows, problemReactions)
		}
		encoded, err := json.Marshal(active)
		if err != nil {
			return nil, err
		}
		fields["samples"] = encoded
		for sceneID, row := range display[problem.ID] {
			if !row.IsDefault {
				continue
			}
			if sceneID == platformFrontSceneID {
				if isRemovedIllustration(problem.ID, sceneID) {
					break
				}
			} else {
				activeScene := false
				for _, id := range activeIDs {
					if id == sceneID {
						activeScene = true
						break
					}
				}
				if !activeScene {
					break
				}
			}
			encoded, err = json.Marshal(sceneID)
			if err != nil {
				return nil, err
			}
			fields["platformDefaultSceneId"] = encoded
			break
		}
		encoded, err = json.Marshal(fields)
		if err != nil {
			return nil, err
		}
		out = append(out, encoded)
	}
	return out, nil
}

type adminMemoryScene struct {
	ID         string     `json:"id"`
	Title      string     `json:"title"`
	Trigger    string     `json:"trigger"`
	Story      string     `json:"story"`
	ArtKind    string     `json:"artKind"`
	ImageURL   string     `json:"imageUrl,omitempty"`
	MotifIDs   []string   `json:"motifIds"`
	Source     string     `json:"source"`
	Customized bool       `json:"customized"`
	Version    int64      `json:"version"`
	UpdatedAt  *time.Time `json:"updatedAt,omitempty"`
	UpdatedBy  *string    `json:"updatedBy,omitempty"`
	// Published is the learner-visible state. Deleted is its inverse, kept
	// for the server's own bookkeeping and not sent. A scene is unpublished
	// exactly when a memory_scene_retirements row exists for it, and
	// DeletedAt/By say when and by whom it was taken down.
	Published bool       `json:"published"`
	Deleted   bool       `json:"-"`
	DeletedAt *time.Time `json:"deletedAt,omitempty"`
	DeletedBy *string    `json:"deletedBy,omitempty"`
	// Display fields come from memory_scene_display, orthogonal to the content
	// fields above. SortOrder/IsDefault are the zero value and DisplayVersion is
	// 0 when this scene has no display row yet — 0 is also the expectedVersion
	// a client sends to create its first one.
	SortOrder      *int  `json:"sortOrder,omitempty"`
	IsDefault      bool  `json:"isDefault"`
	DisplayVersion int64 `json:"displayVersion"`
}

type adminMemorySceneProblem struct {
	TopicID                  string             `json:"topicId"`
	TopicTitle               string             `json:"topicTitle"`
	ProblemID                string             `json:"problemId"`
	ProblemTitle             string             `json:"problemTitle"`
	ActiveCount              int                `json:"activeCount"`
	TotalCount               int                `json:"totalCount"`
	PlatformDefaultSceneID   string             `json:"platformDefaultSceneId,omitempty"`
	FrontSceneDisplayVersion int64              `json:"frontSceneDisplayVersion"`
	Scenes                   []adminMemoryScene `json:"scenes"`
}

type adminMemorySceneAsset struct {
	Src   string `json:"src"`
	Label string `json:"label"`
}

func (h *Handler) memorySceneAdmin(
	w http.ResponseWriter,
	r *http.Request,
	fullAdmin bool,
) (*identitykit.Profile, bool) {
	p, ok := h.contentViewer(w, r)
	if !ok {
		return nil, false
	}
	allowed := p.CanEditContent()
	if fullAdmin {
		allowed = p.CanDeleteContent()
	}
	if !allowed {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return nil, false
	}
	return p, true
}

func (h *Handler) handleListAdminMemoryScenes(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.contentViewer(w, r); !ok {
		return
	}
	if err := h.sceneBook.load(); err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return
	}
	store, ok := h.memorySceneStore(w)
	if !ok {
		return
	}
	state, err := store.ListMemorySceneState(r.Context())
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "list memory scenes failed")
		return
	}
	problems, activeTotal, deletedTotal := adminMemorySceneProblems(&h.sceneBook, state)
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, adminMemoryScenesResponse{
		Problems: problems, Assets: h.sceneBook.assets,
		Uploads: h.adminMemorySceneUploads(r),
		Totals: adminMemoryScenesTotals{
			Problems: len(problems), Active: activeTotal, Deleted: deletedTotal,
		},
	})
}

// adminMemorySceneUploads lists uploaded artwork for the picker. It degrades
// to an empty list: a failing uploads read must not take the whole scene desk
// down with it, since every other action there still works.
func (h *Handler) adminMemorySceneUploads(r *http.Request) []adminMemorySceneUpload {
	uploads := make([]adminMemorySceneUpload, 0)
	store, ok := h.repo.(memorySceneImageStore)
	if !ok {
		return uploads
	}
	images, err := store.ListMemorySceneImages(r.Context(), memorySceneImageListLimit)
	if err != nil {
		slog.WarnContext(r.Context(), "memory scenes: list uploaded images failed", "error", err)
		return uploads
	}
	for _, img := range images {
		uploads = append(uploads, adminMemorySceneUploadFor(img))
	}
	return uploads
}

func memorySceneAuditContextFor(p *identitykit.Profile, r *http.Request) memorySceneAuditContext {
	ua := clipUTF8(r.UserAgent(), 512)
	requestID := clipUTF8(strings.TrimSpace(r.Header.Get("X-Request-ID")), 128)
	return memorySceneAuditContext{
		ActorProfileID: p.ID, ActorEmail: p.Email, ActorRole: p.ResolvedAdminRole(),
		IP: clientip.From(r), UserAgent: ua, RequestID: requestID,
	}
}

func adminMemorySceneTarget(
	book *sceneBookCache,
	w http.ResponseWriter,
	r *http.Request,
	state memorySceneState,
) (adminMemorySceneProblem, adminMemoryScene, bool) {
	problemID := strings.TrimSpace(r.PathValue("problemId"))
	sceneID := strings.TrimSpace(r.PathValue("sceneId"))
	problems, _, _ := adminMemorySceneProblems(book, state)
	for _, problem := range problems {
		if problem.ProblemID != problemID {
			continue
		}
		for _, sample := range problem.Scenes {
			if sample.ID == sceneID {
				return problem, sample, true
			}
		}
		httputil.WriteErr(w, http.StatusNotFound, "unknown memory scene")
		return adminMemorySceneProblem{}, adminMemoryScene{}, false
	}
	httputil.WriteErr(w, http.StatusNotFound, "unknown memory-scene problem")
	return adminMemorySceneProblem{}, adminMemoryScene{}, false
}

func (h *Handler) handleUnpublishAdminMemoryScene(w http.ResponseWriter, r *http.Request) {
	h.transitionAdminMemoryScene(w, r, false, "unpublish")
}

func (h *Handler) handlePublishAdminMemoryScene(w http.ResponseWriter, r *http.Request) {
	h.transitionAdminMemoryScene(w, r, true, "publish")
}

type memorySceneTransitionRequest struct {
	Reason string `json:"reason"`
}

// decodeMemorySceneTransition reads the optional {"reason"} body of a publish
// or unpublish. A bodyless request is valid.
func decodeMemorySceneTransition(w http.ResponseWriter, r *http.Request) (string, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxMemorySceneAdminBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var body memorySceneTransitionRequest
	if err := decoder.Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory scene payload")
		return "", false
	}
	reason := strings.TrimSpace(pgtext.Text(body.Reason))
	if utf8.RuneCountInString(reason) > 500 {
		httputil.WriteErr(w, http.StatusBadRequest, "reason must be at most 500 characters")
		return "", false
	}
	return reason, true
}

// transitionAdminMemoryScene publishes (publish=true) or unpublishes a scene.
// Both directions are idempotent: repeating one reports changed=false and
// writes no audit row. action is the audit verb.
func (h *Handler) transitionAdminMemoryScene(
	w http.ResponseWriter, r *http.Request, publish bool, action string,
) {
	actor, ok := h.memorySceneAdmin(w, r, true)
	if !ok {
		return
	}
	if err := h.sceneBook.load(); err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return
	}
	reason, ok := decodeMemorySceneTransition(w, r)
	if !ok {
		return
	}
	store, ok := h.memorySceneStore(w)
	if !ok {
		return
	}
	problemID := strings.TrimSpace(r.PathValue("problemId"))
	problemMeta, exists := h.sceneBook.problemByID[problemID]
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, "unknown problem")
		return
	}
	state, err := listMemorySceneStateForAdminProblem(r.Context(), store, problemMeta.TopicID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load memory scene failed")
		return
	}
	problem, scene, ok := adminMemorySceneTarget(&h.sceneBook, w, r, state)
	if !ok {
		return
	}
	audit := memorySceneAuditContextFor(actor, r)
	audit.Action = action
	audit.Reason = reason
	var changed bool
	if publish {
		changed, err = store.RestoreMemoryScene(
			r.Context(), problem.TopicID, problem.ProblemID, scene.ID, audit,
		)
	} else {
		changed, err = store.RetireMemoryScene(
			r.Context(), problem.TopicID, problem.ProblemID, scene.ID, audit,
		)
	}
	if err != nil {
		verb := "unpublish"
		if publish {
			verb = "publish"
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, verb+" memory scene failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, adminMemoryScenePublishResponse{
		OK: true, Changed: changed, Published: publish,
	})
}
