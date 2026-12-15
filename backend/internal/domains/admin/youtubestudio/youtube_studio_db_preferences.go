package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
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

// loadStudioPreferences reads one admin's studio preferences. A missing row is
// the defaults; a failed read is an error, because the save that follows a
// load would otherwise write those defaults over the stored row (the AI model,
// key and every teleprompter setting).
func (h *Handler) loadStudioPreferences(ctx context.Context, profileID string) (*YouTubeStudioPreferences, error) {
	return h.loadStudioPreferencesIn(ctx, h.studioPool(), profileID)
}

func (h *Handler) loadStudioPreferencesIn(ctx context.Context, q studioQuerier, profileID string) (*YouTubeStudioPreferences, error) {
	key := studioPreferencesKey(profileID)
	if h.dbAvailable() {
		var pref YouTubeStudioPreferences
		err := q.QueryRow(ctx, `
			SELECT profile_id, ai_provider, ai_model, ai_api_key, teleprompter_settings_json, updated_at
			FROM public.youtube_studio_preferences
			WHERE profile_id = $1
		`, key).Scan(
			&pref.ProfileID,
			&pref.AIProvider,
			&pref.AIModel,
			&pref.AIAPIKey,
			&pref.TeleprompterSettings,
			&pref.UpdatedAt,
		)
		switch {
		case err == nil:
			pref.TeleprompterSettings = normalizeJSONOrDefault(pref.TeleprompterSettings, "{}")
			return &pref, nil
		case errors.Is(err, pgx.ErrNoRows):
			// The database is the store: an in-process copy would outlive an
			// erased row (and the plain-text key it may hold).
			return defaultStudioPreferences(key), nil
		default:
			return nil, studioReadError{err}
		}
	}
	globalYouTubeMemStore.mu.RLock()
	defer globalYouTubeMemStore.mu.RUnlock()
	if globalYouTubeMemStore.preferences != nil {
		if pref, ok := globalYouTubeMemStore.preferences[key]; ok && pref != nil {
			cp := *pref
			cp.TeleprompterSettings = cloneRawMessage(pref.TeleprompterSettings)
			return &cp, nil
		}
	}
	return defaultStudioPreferences(key), nil
}

func (h *Handler) saveStudioPreferencesIn(ctx context.Context, q studioQuerier, pref *YouTubeStudioPreferences) error {
	if pref == nil {
		return nil
	}
	key := studioPreferencesKey(pref.ProfileID)
	pref.ProfileID = key
	if strings.TrimSpace(pref.AIProvider) == "" {
		pref.AIProvider = "openai"
	}
	if strings.TrimSpace(pref.AIModel) == "" {
		pref.AIModel = "gpt-4o"
	}
	pref.TeleprompterSettings = normalizeJSONOrDefault(pref.TeleprompterSettings, "{}")
	pref.UpdatedAt = time.Now().UTC()

	if h.dbAvailable() {
		// With a database the write is the save: parking a failed write in
		// process memory answered 200 while the next database read showed the
		// old row.
		_, err := q.Exec(ctx, `
			INSERT INTO public.youtube_studio_preferences (
				profile_id, ai_provider, ai_model, ai_api_key, teleprompter_settings_json, updated_at
			) VALUES ($1, $2, $3, $4, $5, $6)
			ON CONFLICT (profile_id) DO UPDATE SET
				ai_provider = EXCLUDED.ai_provider,
				ai_model = EXCLUDED.ai_model,
				ai_api_key = EXCLUDED.ai_api_key,
				teleprompter_settings_json = EXCLUDED.teleprompter_settings_json,
				updated_at = EXCLUDED.updated_at
		`, pref.ProfileID, pref.AIProvider, pref.AIModel, pref.AIAPIKey, pref.TeleprompterSettings, pref.UpdatedAt)
		return err
	}

	globalYouTubeMemStore.mu.Lock()
	defer globalYouTubeMemStore.mu.Unlock()
	if globalYouTubeMemStore.preferences == nil {
		globalYouTubeMemStore.preferences = make(map[string]*YouTubeStudioPreferences)
	}
	cp := *pref
	cp.TeleprompterSettings = cloneRawMessage(pref.TeleprompterSettings)
	globalYouTubeMemStore.preferences[key] = &cp
	return nil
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not load studio preferences")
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not save studio preferences")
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
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"scripts":              scripts,
		"articles":             articlesWithVersionSummaries(articles),
		"teleprompterSettings": pref.TeleprompterSettings,
		"syncedAt":             time.Now().UTC(),
	})
}
