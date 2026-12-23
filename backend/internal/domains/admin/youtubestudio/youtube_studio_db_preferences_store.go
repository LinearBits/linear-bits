package youtubestudio

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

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
