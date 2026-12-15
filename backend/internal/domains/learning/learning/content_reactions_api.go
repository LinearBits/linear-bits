package learning

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Memory rooms are not here: their votes live on the room's orbit next to
// its comments (migration 320), so one room has one tally.
const (
	ContentReactionScene     = "scene"
	ContentReactionAnimation = "animation"
	ContentReactionGame      = "game"

	maxContentReactionReqBytes = 4096
)

var contentReactionEntityTypes = map[string]bool{
	ContentReactionScene:     true,
	ContentReactionAnimation: true,
	ContentReactionGame:      true,
}

// ContentReactionSnapshot is the public aggregate plus the viewer's own vote.
// Mine is null for guests and for signed-in learners who have not reacted.
type ContentReactionSnapshot struct {
	Counts map[string]int `json:"counts"`
	Score  int            `json:"score"`
	Mine   *string        `json:"mine"`
}

// ContentReactionStore is the shared recall-reaction table. viewerID is empty
// for a guest read, which still returns community counts.
type ContentReactionStore interface {
	GetContentReaction(
		ctx context.Context,
		entityType, entityID, viewerID string,
	) (ContentReactionSnapshot, error)
	ToggleContentReaction(
		ctx context.Context,
		entityType, entityID, ownerID, reaction string,
	) (ContentReactionSnapshot, error)
}

func (h *Handler) contentReactionStore(w http.ResponseWriter) (ContentReactionStore, bool) {
	return storeOrUnavailable[ContentReactionStore](h, w, "content reactions unavailable")
}

// contentReactionViewer is the signed-in profile, or "" when the caller is a
// guest, signed out, or the session cannot be read. A public count must not
// turn into a 401 because the viewer has no account.
func (h *Handler) contentReactionViewer(r *http.Request) string {
	if h.auth == nil {
		return ""
	}
	p, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 || p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		return ""
	}
	return p.ID
}

func (h *Handler) handleGetContentReaction(w http.ResponseWriter, r *http.Request) {
	entityType, entityID, ok := contentReactionTarget(w, r)
	if !ok {
		return
	}
	store, ok := h.contentReactionStore(w)
	if !ok {
		return
	}
	snapshot, err := store.GetContentReaction(
		r.Context(),
		entityType,
		entityID,
		h.contentReactionViewer(r),
	)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	writeContentReaction(w, snapshot)
}

func (h *Handler) handlePutContentReaction(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	entityType, entityID, ok := contentReactionTarget(w, r)
	if !ok {
		return
	}
	store, ok := h.contentReactionStore(w)
	if !ok {
		return
	}
	var body struct {
		Reaction string `json:"reaction"`
	}
	if !decodeContentReaction(w, r, &body) {
		return
	}
	reaction := strings.TrimSpace(body.Reaction)
	if weight, known := sceneReactionWeight(reaction); !known || weight == 0 || reaction == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "unsupported reaction")
		return
	}
	exists, err := h.contentReactionTargetExists(r.Context(), store, entityType, entityID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "content reactions unavailable")
		return
	}
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, "nothing to react to")
		return
	}
	snapshot, err := store.ToggleContentReaction(r.Context(), entityType, entityID, owner, reaction)
	if errors.Is(err, ErrContentReactionLimit) {
		httputil.WriteErr(w, http.StatusConflict, "reaction limit reached")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	writeContentReaction(w, snapshot)
}

func decodeContentReaction(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxContentReactionReqBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		}
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return false
	}
	return true
}

func contentReactionTarget(w http.ResponseWriter, r *http.Request) (string, string, bool) {
	entityType, entityID, err := normalizeContentReactionTarget(
		r.PathValue("entityType"),
		r.PathValue("entityId"),
	)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return "", "", false
	}
	return entityType, entityID, true
}

func writeContentReaction(w http.ResponseWriter, snapshot ContentReactionSnapshot) {
	if snapshot.Counts == nil {
		snapshot.Counts = emptyContentReactionCounts()
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, snapshot)
}

func normalizeContentReactionTarget(entityType, entityID string) (string, string, error) {
	entityType = strings.ToLower(strings.TrimSpace(entityType))
	if !contentReactionEntityTypes[entityType] {
		return "", "", errors.New("unsupported entity type")
	}
	if strings.ContainsRune(entityID, 0) || !utf8.ValidString(entityID) {
		return "", "", errors.New("invalid entity id")
	}
	entityID = strings.TrimSpace(entityID)
	if strings.Contains(entityID, "/") {
		return "", "", errors.New("invalid entity id")
	}
	if n := utf8.RuneCountInString(entityID); n < 1 || n > 200 {
		return "", "", errors.New("entity id must contain 1 to 200 characters")
	}
	if entityType == ContentReactionScene {
		if _, _, ok := splitSceneContentReactionID(entityID); !ok {
			return "", "", errors.New("scene entity id must be problemId:sceneId")
		}
	}
	return entityType, entityID, nil
}

func splitSceneContentReactionID(entityID string) (string, string, bool) {
	problemID, sceneID, ok := strings.Cut(entityID, ":")
	if !ok || problemID == "" || sceneID == "" {
		return "", "", false
	}
	if strings.Contains(problemID, ":") || strings.Contains(sceneID, ":") {
		return "", "", false
	}
	if n := utf8.RuneCountInString(problemID); n < 1 || n > 200 {
		return "", "", false
	}
	if !memoryRoomIDPattern.MatchString(sceneID) {
		return "", "", false
	}
	return problemID, sceneID, true
}

func emptyContentReactionCounts() map[string]int {
	return map[string]int{
		SceneReactionLocksIn:       0,
		SceneReactionOverTheTop:    0,
		SceneReactionHardToPicture: 0,
	}
}

func contentReactionScore(counts map[string]int) int {
	score := 0
	for reaction, count := range counts {
		if count <= 0 {
			continue
		}
		weight, ok := sceneReactionWeight(reaction)
		if !ok || reaction == "" {
			continue
		}
		score += weight * count
	}
	return score
}

func finishContentReactionSnapshot(counts map[string]int, mine string, includeMine bool) ContentReactionSnapshot {
	if counts == nil {
		counts = emptyContentReactionCounts()
	}
	for reaction := range emptyContentReactionCounts() {
		if _, ok := counts[reaction]; !ok {
			counts[reaction] = 0
		}
	}
	snapshot := ContentReactionSnapshot{
		Counts: counts,
		Score:  contentReactionScore(counts),
	}
	if includeMine && mine != "" {
		vote := mine
		snapshot.Mine = &vote
	}
	return snapshot
}
