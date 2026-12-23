package learning

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

const (
	memorySceneSourceEmbedded = "embedded"
	memorySceneSourceOverride = "embedded_override"
	memorySceneSourceCreated  = "admin_created"
	maxMemorySceneAdminBody   = 16 << 10
)

var (
	errMemorySceneConflict = errors.New("memory scene changed; refresh and try again")
	errMemorySceneNotFound = errors.New("memory scene not found")
	memorySceneIDPattern   = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
)

// validMemorySceneID accepts the ids the scene tables do. A scene id starts with
// its problem id, so some run past the 80 characters a room id may have.
func validMemorySceneID(id string) bool {
	return len(id) <= 120 && memorySceneIDPattern.MatchString(id)
}

type adminMemorySceneWriteRequest struct {
	ID              string   `json:"id"`
	ExpectedVersion *int64   `json:"expectedVersion,omitempty"`
	Title           string   `json:"title"`
	Trigger         string   `json:"trigger"`
	Story           string   `json:"story"`
	ArtSrc          string   `json:"artSrc"`
	MotifIDs        []string `json:"motifIds"`
	Reason          string   `json:"reason"`
	// Publish applies to creation only: nil or true publishes the new scene to
	// learners immediately, false saves it as an unpublished draft.
	Publish *bool `json:"publish,omitempty"`
}

func memorySceneOverridesByProblem(
	rows []memorySceneOverride,
) map[string]map[string]memorySceneOverride {
	out := make(map[string]map[string]memorySceneOverride)
	for _, row := range rows {
		if out[row.ProblemID] == nil {
			out[row.ProblemID] = make(map[string]memorySceneOverride)
		}
		out[row.ProblemID][row.SceneID] = row
	}
	return out
}

func applyMemorySceneOverride(
	raw json.RawMessage,
	override memorySceneOverride,
) (json.RawMessage, error) {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return nil, err
	}
	updates := map[string]any{
		"title": override.Title, "trigger": override.Trigger, "story": override.Story,
		"motifIds": override.MotifIDs,
	}
	if override.ArtSrc != nil {
		updates["art"] = map[string]string{"kind": "image", "src": *override.ArtSrc}
	}
	for key, value := range updates {
		encoded, err := json.Marshal(value)
		if err != nil {
			return nil, err
		}
		fields[key] = encoded
	}
	return json.Marshal(fields)
}

func memorySceneCreatedSample(override memorySceneOverride) (json.RawMessage, error) {
	if override.ArtSrc == nil {
		return nil, fmt.Errorf("created memory scene %q has no image asset", override.SceneID)
	}
	return json.Marshal(map[string]any{
		"id": override.SceneID, "title": override.Title, "trigger": override.Trigger,
		"story":    override.Story,
		"art":      map[string]string{"kind": "image", "src": *override.ArtSrc},
		"motifIds": override.MotifIDs,
	})
}

func adminMemorySceneProblems(
	book *sceneBookCache,
	state memorySceneState,
) ([]adminMemorySceneProblem, int, int) {
	retired := retirementMap(state.Retirements)
	overrides := memorySceneOverridesByProblem(state.Overrides)
	display := memorySceneDisplayByProblem(state.Display)
	problems := make([]adminMemorySceneProblem, 0, len(book.problems))
	activeTotal, deletedTotal := 0, 0
	for _, problem := range book.problems {
		out := adminMemorySceneProblem{
			TopicID: problem.TopicID, TopicTitle: problem.TopicTitle,
			ProblemID: problem.ProblemID, ProblemTitle: problem.ProblemTitle,
			Scenes: make([]adminMemoryScene, 0, len(problem.Samples)+len(overrides[problem.ProblemID])),
		}
		if front, ok := display[problem.ProblemID][platformFrontSceneID]; ok {
			out.FrontSceneDisplayVersion = front.Version
		}
		seen := make(map[string]bool, len(problem.Samples))
		for _, sample := range problem.Samples {
			if isRemovedIllustration(problem.ProblemID, sample.ID) {
				continue
			}
			seen[sample.ID] = true
			scene := adminMemoryScene{
				ID: sample.ID, Title: sample.Title, Trigger: sample.Trigger, Story: sample.Story,
				ArtKind: sample.Art.Kind, ImageURL: sample.Art.Src,
				MotifIDs: append([]string(nil), sample.MotifIDs...),
				Source:   memorySceneSourceEmbedded,
			}
			if override, ok := overrides[problem.ProblemID][sample.ID]; ok &&
				override.Source == memorySceneSourceOverride {
				applyAdminMemorySceneOverride(&scene, override)
			}
			applyAdminMemorySceneRetirement(&scene, problem.ProblemID, retired)
			applyAdminMemorySceneDisplay(&scene, problem.ProblemID, display)
			if scene.Deleted {
				deletedTotal++
			} else {
				out.ActiveCount++
				activeTotal++
			}
			out.Scenes = append(out.Scenes, scene)
		}
		created := make([]memorySceneOverride, 0)
		for sceneID, override := range overrides[problem.ProblemID] {
			if isRemovedIllustration(problem.ProblemID, sceneID) {
				continue
			}
			if override.Source == memorySceneSourceCreated && !seen[sceneID] {
				created = append(created, override)
			}
		}
		sort.Slice(created, func(i, j int) bool { return created[i].SceneID < created[j].SceneID })
		for _, override := range created {
			scene := adminMemoryScene{
				ID: override.SceneID, ArtKind: "image", Source: memorySceneSourceCreated,
			}
			applyAdminMemorySceneOverride(&scene, override)
			applyAdminMemorySceneRetirement(&scene, problem.ProblemID, retired)
			applyAdminMemorySceneDisplay(&scene, problem.ProblemID, display)
			if scene.Deleted {
				deletedTotal++
			} else {
				out.ActiveCount++
				activeTotal++
			}
			out.Scenes = append(out.Scenes, scene)
		}
		out.TotalCount = len(out.Scenes)
		out.PlatformDefaultSceneID = adminPlatformDefaultSceneID(problem.ProblemID, display[problem.ProblemID], out.Scenes)
		problems = append(problems, out)
	}
	return problems, activeTotal, deletedTotal
}

// adminPlatformDefaultSceneID matches activeSceneEntries: a default row on a
// retired or deleted scene is not the default learners see, so it is not
// reported as one.
func adminPlatformDefaultSceneID(problemID string, rows map[string]memorySceneDisplayRow, scenes []adminMemoryScene) string {
	for sceneID, row := range rows {
		if !row.IsDefault {
			continue
		}
		if sceneID == platformFrontSceneID {
			if isRemovedIllustration(problemID, sceneID) {
				return ""
			}
			return sceneID
		}
		for _, scene := range scenes {
			if scene.ID == sceneID && !scene.Deleted {
				return sceneID
			}
		}
		return ""
	}
	return ""
}

func applyAdminMemorySceneOverride(scene *adminMemoryScene, override memorySceneOverride) {
	scene.Title = override.Title
	scene.Trigger = override.Trigger
	scene.Story = override.Story
	scene.MotifIDs = append([]string(nil), override.MotifIDs...)
	if override.ArtSrc != nil {
		scene.ArtKind = "image"
		scene.ImageURL = *override.ArtSrc
	}
	scene.Customized = true
	scene.Version = override.Version
	if !override.UpdatedAt.IsZero() {
		updatedAt := override.UpdatedAt
		scene.UpdatedAt = &updatedAt
	}
	scene.UpdatedBy = override.UpdatedByEmail
	if scene.UpdatedBy == nil {
		scene.UpdatedBy = override.UpdatedByID
	}
}

func applyAdminMemorySceneRetirement(
	scene *adminMemoryScene,
	problemID string,
	retired map[string]memorySceneRetirement,
) {
	row, deleted := retired[retirementKey(problemID, scene.ID)]
	scene.Published = !deleted
	if !deleted {
		return
	}
	scene.Deleted = true
	deletedAt := row.DeletedAt
	scene.DeletedAt = &deletedAt
	scene.DeletedBy = row.DeletedByEmail
	if scene.DeletedBy == nil {
		scene.DeletedBy = row.DeletedByID
	}
}

func decodeAdminMemorySceneWrite(
	w http.ResponseWriter,
	r *http.Request,
) (adminMemorySceneWriteRequest, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxMemorySceneAdminBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	var body adminMemorySceneWriteRequest
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory scene payload")
		return adminMemorySceneWriteRequest{}, false
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid memory scene payload")
		return adminMemorySceneWriteRequest{}, false
	}
	return body, true
}

func normalizeMemorySceneWrite(
	book *sceneBookCache,
	problem sceneCatalogProblem,
	body adminMemorySceneWriteRequest,
	created bool,
) (adminMemorySceneWriteRequest, error) {
	body.ID = strings.TrimSpace(body.ID)
	// Postgres text refuses NUL.
	body.Title = strings.TrimSpace(pgtext.Text(body.Title))
	body.Trigger = strings.TrimSpace(pgtext.Text(body.Trigger))
	body.Story = strings.TrimSpace(pgtext.Text(body.Story))
	body.ArtSrc = strings.TrimSpace(body.ArtSrc)
	body.Reason = strings.TrimSpace(pgtext.Text(body.Reason))
	if created && (!validMemorySceneID(body.ID) || len(body.ID) < 2) {
		return body, errors.New("scene id must be 2-120 lowercase letters, numbers, or hyphens")
	}
	if !memorySceneTextLength(body.Title, 2, 120) {
		return body, errors.New("title must be 2-120 characters")
	}
	if !memorySceneTextLength(body.Trigger, 2, 240) {
		return body, errors.New("trigger must be 2-240 characters")
	}
	if !memorySceneTextLength(body.Story, 10, 5000) {
		return body, errors.New("story must be 10-5000 characters")
	}
	if !memorySceneTextLength(body.Reason, 3, 500) {
		return body, errors.New("reason must be 3-500 characters")
	}
	if body.ArtSrc != "" {
		// An uploaded src is only shape-checked here; the handler confirms the
		// image exists, because that needs the store.
		_, catalogAsset := book.assetBySrc[body.ArtSrc]
		if _, _, uploaded := parseMemorySceneImageSrc(body.ArtSrc); !catalogAsset && !uploaded {
			return body, errors.New("choose an uploaded image or one from the published scene asset catalog")
		}
	} else if created {
		return body, errors.New("created scenes require an image")
	}
	knownMotifs := make(map[string]bool)
	for _, sample := range problem.Samples {
		for _, motifID := range sample.MotifIDs {
			knownMotifs[motifID] = true
		}
	}
	seen := make(map[string]bool)
	motifs := make([]string, 0, len(body.MotifIDs))
	for _, motifID := range body.MotifIDs {
		motifID = strings.TrimSpace(motifID)
		if motifID == "" || seen[motifID] {
			continue
		}
		if !knownMotifs[motifID] {
			return body, fmt.Errorf("unknown motif %q for this problem", motifID)
		}
		seen[motifID] = true
		motifs = append(motifs, motifID)
	}
	if len(motifs) == 0 || len(motifs) > 20 {
		return body, errors.New("choose 1-20 problem motifs")
	}
	body.MotifIDs = motifs
	return body, nil
}

func memorySceneTextLength(value string, min, max int) bool {
	length := utf8.RuneCountInString(value)
	return length >= min && length <= max
}

func findAdminMemorySceneProblem(
	book *sceneBookCache,
	state memorySceneState,
	problemID string,
) (adminMemorySceneProblem, bool) {
	problems, _, _ := adminMemorySceneProblems(book, state)
	for _, problem := range problems {
		if problem.ProblemID == problemID {
			return problem, true
		}
	}
	return adminMemorySceneProblem{}, false
}

func memorySceneOverrideFromAdmin(
	problem adminMemorySceneProblem,
	scene adminMemoryScene,
	source string,
) memorySceneOverride {
	var artSrc *string
	if scene.ImageURL != "" {
		value := scene.ImageURL
		artSrc = &value
	}
	return memorySceneOverride{
		TopicID: problem.TopicID, ProblemID: problem.ProblemID, SceneID: scene.ID,
		Source: source, Title: scene.Title, Trigger: scene.Trigger, Story: scene.Story,
		ArtSrc: artSrc, MotifIDs: append([]string(nil), scene.MotifIDs...), Version: scene.Version,
	}
}

func (h *Handler) handleCreateAdminMemoryScene(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memorySceneAdmin(w, r, true)
	if !ok {
		return
	}
	if err := h.sceneBook.load(); err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scenes unavailable")
		return
	}
	problemID := strings.TrimSpace(r.PathValue("problemId"))
	problem, exists := h.sceneBook.problemByID[problemID]
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, "unknown memory-scene problem")
		return
	}
	body, ok := decodeAdminMemorySceneWrite(w, r)
	if !ok {
		return
	}
	body, err := normalizeMemorySceneWrite(&h.sceneBook, problem, body, true)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if isRemovedIllustration(problemID, body.ID) {
		httputil.WriteErr(w, http.StatusBadRequest, "selected illustration was removed")
		return
	}
	if !h.requireUploadedMemorySceneImage(w, r, body.ArtSrc) {
		return
	}
	published := body.Publish == nil || *body.Publish
	store, ok := h.memorySceneStore(w)
	if !ok {
		return
	}
	state, err := listMemorySceneStateForAdminProblem(r.Context(), store, problem.TopicID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load memory scenes failed")
		return
	}
	current, _ := findAdminMemorySceneProblem(&h.sceneBook, state, problemID)
	for _, scene := range current.Scenes {
		if scene.ID == body.ID {
			httputil.WriteErr(w, http.StatusConflict, "memory scene id already exists for this problem")
			return
		}
	}
	artSrc := body.ArtSrc
	override := memorySceneOverride{
		TopicID: problem.TopicID, ProblemID: problem.ProblemID, SceneID: body.ID,
		Source: memorySceneSourceCreated, Title: body.Title, Trigger: body.Trigger,
		Story: body.Story, ArtSrc: &artSrc, MotifIDs: body.MotifIDs,
	}
	audit := memorySceneAuditContextFor(actor, r)
	audit.Reason = body.Reason
	created, err := store.CreateMemoryScene(r.Context(), override, published, audit)
	if errors.Is(err, errMemorySceneConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "create memory scene failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusCreated, adminMemorySceneCreateResponse{
		OK: true, Version: created.Version, Published: published,
	})
}

// requireUploadedMemorySceneImage answers 400 when src names an uploaded image
// that is not stored, so a scene can never reference a picture that 404s.
// Catalog srcs pass through; normalizeMemorySceneWrite already vetted them.
func (h *Handler) requireUploadedMemorySceneImage(
	w http.ResponseWriter, r *http.Request, src string,
) bool {
	uploaded, exists, err := h.uploadedMemorySceneImageExists(r.Context(), src)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "scene image storage unavailable")
		return false
	}
	if uploaded && !exists {
		httputil.WriteErr(w, http.StatusBadRequest, "the uploaded image was not found; upload it again")
		return false
	}
	return true
}

func (h *Handler) handleUpdateAdminMemoryScene(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memorySceneAdmin(w, r, false)
	if !ok {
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
	body, ok := decodeAdminMemorySceneWrite(w, r)
	if !ok {
		return
	}
	if strings.TrimSpace(body.ID) != "" {
		httputil.WriteErr(w, http.StatusBadRequest, "scene id cannot be changed")
		return
	}
	if body.ExpectedVersion == nil || *body.ExpectedVersion < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "expectedVersion is required")
		return
	}
	if body.Publish != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "publish or unpublish an existing scene with its own endpoint")
		return
	}
	catalogProblem := h.sceneBook.problemByID[problem.ProblemID]
	body, err = normalizeMemorySceneWrite(&h.sceneBook, catalogProblem, body, false)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if *body.ExpectedVersion != scene.Version {
		httputil.WriteErr(w, http.StatusConflict, errMemorySceneConflict.Error())
		return
	}
	if !h.requireUploadedMemorySceneImage(w, r, body.ArtSrc) {
		return
	}
	persistedSource := memorySceneSourceOverride
	if scene.Source == memorySceneSourceCreated {
		persistedSource = memorySceneSourceCreated
	}
	beforeSource := scene.Source
	if scene.Customized && scene.Source == memorySceneSourceEmbedded {
		beforeSource = memorySceneSourceOverride
	}
	before := memorySceneOverrideFromAdmin(problem, scene, beforeSource)
	var artSrc *string
	if body.ArtSrc != "" {
		value := body.ArtSrc
		artSrc = &value
	}
	after := memorySceneOverride{
		TopicID: problem.TopicID, ProblemID: problem.ProblemID, SceneID: scene.ID,
		Source: persistedSource, Title: body.Title, Trigger: body.Trigger, Story: body.Story,
		ArtSrc: artSrc, MotifIDs: body.MotifIDs,
	}
	if scene.Source == memorySceneSourceCreated && artSrc == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "created scenes require an image")
		return
	}
	audit := memorySceneAuditContextFor(actor, r)
	audit.Reason = body.Reason
	updated, err := store.UpdateMemoryScene(
		r.Context(), before, after, *body.ExpectedVersion, audit,
	)
	if errors.Is(err, errMemorySceneConflict) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if errors.Is(err, errMemorySceneNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "update memory scene failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, adminMemorySceneUpdateResponse{OK: true, Version: updated.Version})
}
