package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxMemoryScenePreferencesPush     = 2000
	maxMemoryScenePreferencesReqBytes = 1 << 20
)

const (
	SceneReactionLocksIn       = "locks-in"
	SceneReactionOverTheTop    = "over-the-top"
	SceneReactionHardToPicture = "hard-to-picture"
)

var validSceneReactionWeights = map[string]int{
	"":                         0,
	SceneReactionLocksIn:       2,
	SceneReactionOverTheTop:    -1,
	SceneReactionHardToPicture: -2,
}

func sceneReactionWeight(reaction string) (int, bool) {
	w, ok := validSceneReactionWeights[reaction]
	return w, ok
}

type memorySceneReactionSummary struct {
	Score  int            `json:"score"`
	Counts map[string]int `json:"counts"`
}

// MemoryScenePreferenceStore persists a learner's scene reactions and pinned
// default scenes per problem. Kept as a narrow interface so test doubles only
// implement what they exercise.
type MemoryScenePreferenceStore interface {
	ListMemoryScenePreferences(
		ctx context.Context,
		ownerID string,
		limit int,
	) ([]MemoryScenePreferenceDTO, error)
	UpsertMemoryScenePreferences(
		ctx context.Context,
		ownerID string,
		prefs []MemoryScenePreferenceDTO,
	) ([]MemoryScenePreferenceDTO, error)
}

type MemoryScenePreferenceDTO struct {
	ProblemID string    `json:"problemId"`
	SceneID   string    `json:"sceneId"`
	Reaction  string    `json:"reaction"`
	IsDefault bool      `json:"isDefault"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func (h *Handler) memoryScenePreferenceStore(
	w http.ResponseWriter,
) (MemoryScenePreferenceStore, bool) {
	return storeOrUnavailable[MemoryScenePreferenceStore](
		h,
		w,
		"memory scene preferences unavailable",
	)
}

func (h *Handler) handleGetMemoryScenePreferences(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.Scenes) {
		return
	}
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.memoryScenePreferenceStore(w)
	if !ok {
		return
	}
	prefs, err := store.ListMemoryScenePreferences(
		r.Context(),
		owner,
		replaceSetCap(r, maxMemoryScenePreferencesPush),
	)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if prefs == nil {
		prefs = []MemoryScenePreferenceDTO{}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, memoryScenePreferencesOnlyResponse{Preferences: prefs})
}

func (h *Handler) handlePutMemoryScenePreferences(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.Scenes) {
		return
	}
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.memoryScenePreferenceStore(w)
	if !ok {
		return
	}
	var body struct {
		Preferences []MemoryScenePreferenceDTO `json:"preferences"`
	}
	if !decodeMemoryScenePreferences(w, r, &body) {
		return
	}
	if len(body.Preferences) == 0 {
		httputil.WriteJSON(w, http.StatusOK, memoryScenePreferencesOnlyResponse{Preferences: []MemoryScenePreferenceDTO{}})
		return
	}
	if len(body.Preferences) > maxMemoryScenePreferencesPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many preferences")
		return
	}
	now := time.Now().UTC()
	type prefKey struct {
		problemID string
		sceneID   string
	}
	seen := make(map[prefKey]bool, len(body.Preferences))
	accepted := make([]MemoryScenePreferenceDTO, 0, len(body.Preferences))
	rejected := make([]map[string]string, 0)
	lookup, hasLookup := store.(contentReactionTargetLookup)
	normalized := make([]MemoryScenePreferenceDTO, len(body.Preferences))
	normalizeErrs := make([]error, len(body.Preferences))
	targetKeys := make([]sceneReactionTargetKey, 0, len(body.Preferences))
	targetSeen := make(map[sceneReactionTargetKey]bool, len(body.Preferences))
	for i := range body.Preferences {
		normalized[i] = body.Preferences[i]
		normalizeErrs[i] = normalizeMemoryScenePreference(&normalized[i], now)
		k := sceneReactionTargetKey{normalized[i].ProblemID, normalized[i].SceneID}
		if normalizeErrs[i] == nil && !targetSeen[k] {
			targetSeen[k] = true
			targetKeys = append(targetKeys, k)
		}
	}
	if hasLookup {
		prefetched, err := prefetchSceneReactionTargets(r.Context(), &h.sceneBook, lookup, targetKeys)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
			return
		}
		lookup = prefetched
	}
	for i := range body.Preferences {
		pref := normalized[i]
		if err := normalizeErrs[i]; err != nil {
			rejected = append(rejected, map[string]string{
				"problemId": body.Preferences[i].ProblemID,
				"sceneId":   body.Preferences[i].SceneID,
				"reason":    err.Error(),
			})
			continue
		}
		if hasLookup {
			exists, err := sceneReactionTargetExists(r.Context(), &h.sceneBook, lookup, pref.ProblemID, pref.SceneID)
			if err != nil {
				h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
				return
			}
			if !exists {
				rejected = append(rejected, map[string]string{
					"problemId": pref.ProblemID,
					"sceneId":   pref.SceneID,
					"reason":    "unknown or retired scene",
				})
				continue
			}
		}
		key := prefKey{problemID: pref.ProblemID, sceneID: pref.SceneID}
		if seen[key] {
			rejected = append(rejected, map[string]string{
				"problemId": pref.ProblemID,
				"sceneId":   pref.SceneID,
				"reason":    "duplicate (problemId, sceneId)",
			})
			continue
		}
		seen[key] = true
		accepted = append(accepted, pref)
	}
	if len(accepted) == 0 {
		httputil.WriteJSON(w, http.StatusBadRequest, rejectedErrorResponse{
			Error:    "no valid preferences",
			Rejected: rejected,
		})
		return
	}
	// If multiple rows for the same problemId claim IsDefault=true in a single
	// batch, keep IsDefault=true only on the one with the latest UpdatedAt.
	latestDefault := make(map[string]int)
	for i := range accepted {
		if !accepted[i].IsDefault {
			continue
		}
		pid := accepted[i].ProblemID
		if prevIdx, exists := latestDefault[pid]; !exists || !accepted[i].UpdatedAt.Before(accepted[prevIdx].UpdatedAt) {
			if exists {
				accepted[prevIdx].IsDefault = false
			}
			latestDefault[pid] = i
		} else {
			accepted[i].IsDefault = false
		}
	}
	saved, err := store.UpsertMemoryScenePreferences(r.Context(), owner, accepted)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, memoryScenePreferencesWriteResponse{
		Preferences: saved,
		Rejected:    rejected,
	})
}

func decodeMemoryScenePreferences(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryScenePreferencesReqBytes)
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

func normalizeMemoryScenePreference(pref *MemoryScenePreferenceDTO, now time.Time) error {
	if strings.ContainsRune(pref.ProblemID, 0) ||
		strings.ContainsRune(pref.SceneID, 0) ||
		strings.ContainsRune(pref.Reaction, 0) {
		return errors.New("fields must not contain NUL")
	}
	pref.ProblemID = canonicalItemID(pref.ProblemID)
	pref.SceneID = strings.TrimSpace(pref.SceneID)
	pref.Reaction = strings.TrimSpace(pref.Reaction)
	if n := utf8.RuneCountInString(pref.ProblemID); n < 1 || n > 200 {
		return errors.New("problemId must contain 1 to 200 characters")
	}
	if strings.Contains(pref.ProblemID, ":") {
		return errors.New("problemId must not contain ':'")
	}
	if !validMemorySceneID(pref.SceneID) {
		return fmt.Errorf("preference %q sceneId must be a slug of 1 to 120 characters", pref.ProblemID)
	}
	if _, ok := sceneReactionWeight(pref.Reaction); !ok {
		return fmt.Errorf("preference %q has unsupported reaction %q", pref.ProblemID, pref.Reaction)
	}
	if err := validateMemoryCardTime(pref.UpdatedAt, now); err != nil {
		return fmt.Errorf("preference %q updatedAt %w", pref.ProblemID, err)
	}
	pref.UpdatedAt = pref.UpdatedAt.UTC()
	return nil
}
