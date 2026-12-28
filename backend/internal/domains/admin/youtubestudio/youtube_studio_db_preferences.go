package youtubestudio

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func studioPreferencesKey(profileID string) string {
	if key := strings.TrimSpace(profileID); key != "" {
		return key
	}
	return "default"
}

func defaultStudioPreferences(key string) *YouTubeStudioPreferences {
	return &YouTubeStudioPreferences{
		ProfileID:            key,
		AIProvider:           "openai",
		AIModel:              "gpt-4o",
		TeleprompterSettings: json.RawMessage("{}"),
	}
}

func (h *Handler) currentStudioProfileID(r *http.Request) string {
	if h == nil || h.auth == nil {
		return "default"
	}
	if p, status, _ := h.auth.ProfileFromRequest(r.Context(), r); status == 0 && p != nil && strings.TrimSpace(p.ID) != "" {
		return strings.TrimSpace(p.ID)
	}
	return "default"
}

// GET /api/admin/youtube/preferences
func (h *Handler) handleYouTubeStudioGetPreferences(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeStudioViewer(w, r) {
		return
	}
	pref, err := h.loadStudioPreferences(r.Context(), h.currentStudioProfileID(r))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not load studio preferences")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, pref)
}

// PUT /api/admin/youtube/preferences
func (h *Handler) handleYouTubeStudioPutPreferences(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeStudioViewer(w, r) {
		return
	}
	var input struct {
		AIProvider           *string         `json:"aiProvider"`
		AIModel              *string         `json:"aiModel"`
		TeleprompterSettings json.RawMessage `json:"teleprompterSettings"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid preferences payload")
		return
	}
	profileID := h.currentStudioProfileID(r)
	var pref *YouTubeStudioPreferences
	// The AI settings route writes the same row, so the read and the write run
	// under the row's lock: neither save can put back a field the other changed.
	err := h.withStudioLock(r.Context(), "preferences:"+studioPreferencesKey(profileID), func(q studioQuerier) error {
		loaded, err := h.loadStudioPreferencesIn(r.Context(), q, profileID)
		if err != nil {
			return err
		}
		if input.AIProvider != nil && strings.TrimSpace(*input.AIProvider) != "" {
			loaded.AIProvider = strings.TrimSpace(*input.AIProvider)
		}
		if input.AIModel != nil && strings.TrimSpace(*input.AIModel) != "" {
			loaded.AIModel = strings.TrimSpace(*input.AIModel)
		}
		if len(input.TeleprompterSettings) > 0 {
			loaded.TeleprompterSettings = normalizeJSONOrDefault(input.TeleprompterSettings, "{}")
		}
		pref = loaded
		return h.saveStudioPreferencesIn(r.Context(), q, loaded)
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save studio preferences")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, pref)
}

// GET /api/admin/youtube/library
func (h *Handler) handleYouTubeStudioLibrary(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeTranscriptViewer(w, r) {
		return
	}
	// The client replaces its local library with this answer, so a failed read
	// must be an error, never an empty or seed-only library.
	scripts, err := h.getScriptsList(r.Context())
	if err != nil {
		writeStudioReadError(w, "library", err)
		return
	}
	articles, err := h.getArticlesList(r.Context())
	if err != nil {
		writeStudioReadError(w, "library", err)
		return
	}
	pref, err := h.loadStudioPreferences(r.Context(), h.currentStudioProfileID(r))
	if err != nil {
		writeStudioReadError(w, "library", err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, studioLibraryResponse{
		Scripts:              scripts,
		Articles:             articlesWithVersionSummaries(articles),
		TeleprompterSettings: pref.TeleprompterSettings,
		SyncedAt:             time.Now().UTC(),
	})
}
