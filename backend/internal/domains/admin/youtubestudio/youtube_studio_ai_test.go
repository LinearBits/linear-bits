package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/crypto"
)

func clearStudioAITestProfile(t *testing.T, profileID string) {
	t.Helper()
	t.Cleanup(func() {
		globalYouTubeAIConfig.mu.Lock()
		delete(globalYouTubeAIConfig.byProfile, profileID)
		globalYouTubeAIConfig.mu.Unlock()
		globalYouTubeMemStore.mu.Lock()
		delete(globalYouTubeMemStore.preferences, profileID)
		globalYouTubeMemStore.mu.Unlock()
	})
}

// The status route returned the first and last four characters of the
// platform's OPENAI_API_KEY to every admin-tier caller. Only the caller's own
// key is hinted now.
func TestStudioAIStatusHidesThePlatformKey(t *testing.T) {
	t.Setenv("OPENAI_API_KEY", "sk-platform-secret-key-7788")
	const profileID = "studio-ai-status-platform-key"
	clearStudioAITestProfile(t, profileID)
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{ID: profileID, AdminRole: "owner"}})

	rec := studioDo(t, mux, http.MethodGet, "/api/admin/youtube/ai/status", "")
	var st YouTubeStudioAIStatusResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &st); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || !st.Configured || !st.ServerConfigured {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if st.KeyHint != "" || strings.Contains(rec.Body.String(), "7788") {
		t.Fatalf("the platform key leaked a hint: %s", rec.Body.String())
	}

	rec = studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/config", `{"apiKey":"sk-admin-own-key-4455","model":"gpt-4o"}`)
	st = YouTubeStudioAIStatusResponse{}
	if err := json.Unmarshal(rec.Body.Bytes(), &st); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || st.KeyHint != maskKeyHint("sk-admin-own-key-4455") {
		t.Fatalf("the caller's own key lost its hint: status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// With a database, a key the encrypted profile store cannot take used to land
// in youtube_studio_preferences.ai_api_key as plain text. The save now fails
// and nothing is stored or held in the session.
func TestStudioAIKeyIsNeverStoredInPlainTextPostgres(t *testing.T) {
	pool := studioTestDB(t)
	ctx := context.Background()
	const profileID = "studio-ai-key-plaintext"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM public.youtube_studio_preferences WHERE profile_id = $1`, profileID)
	}
	cleanup()
	t.Cleanup(cleanup)
	clearStudioAITestProfile(t, profileID)
	// No profile store: nothing can encrypt the key.
	h := &Handler{db: database.NewDB(pool), auth: bookAuth{profile: &identitykit.Profile{ID: profileID, AdminRole: "owner"}}}
	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)

	rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/config", `{"apiKey":"sk-would-be-plaintext-1234","model":"gpt-4o"}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
	var stored int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM public.youtube_studio_preferences WHERE profile_id = $1 AND coalesce(ai_api_key, '') <> ''`, profileID).Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if stored != 0 {
		t.Fatal("the API key was written to the preferences row in plain text")
	}
	globalYouTubeAIConfig.mu.RLock()
	scoped := globalYouTubeAIConfig.byProfile[profileID]
	globalYouTubeAIConfig.mu.RUnlock()
	if scoped.apiKey != "" {
		t.Fatal("a refused key still reached the session")
	}
}

// The studio's key is the profile's encrypted OpenAI integration, which Learn's
// tutor shares. A key revoked from the profile must stop working in the studio
// at once (not at the next restart), and a model picked in the studio must not
// change the tutor's.
func TestStudioAIKeyFollowsTheEncryptedIntegrationPostgres(t *testing.T) {
	t.Setenv("SECRETS_ENCRYPTION_KEY", "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=")
	t.Setenv("OPENAI_API_KEY", "")
	if _, err := crypto.EncryptSecret("probe"); err != nil {
		t.Skipf("secrets key unavailable in this test binary: %v", err)
	}
	pool := studioTestDB(t)
	ctx := context.Background()
	const profileID = "52000000-0000-4000-8000-000000000207"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `DELETE FROM public.youtube_studio_preferences WHERE profile_id = $1`, profileID)
		_, _ = pool.Exec(ctx, `DELETE FROM public.profile_ai_integrations WHERE profile_id = $1`, profileID)
		_, _ = pool.Exec(ctx, `DELETE FROM public.profiles WHERE id = $1`, profileID)
	}
	cleanup()
	t.Cleanup(cleanup)
	clearStudioAITestProfile(t, profileID)
	if _, err := pool.Exec(ctx, `
insert into public.profiles (id, email, display_name, is_anonymous, is_admin, admin_role)
values ($1, 'studio-ai-owner@linearbits.com', 'Studio AI', false, true, 'admin')`, profileID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	profiles := profile.NewRepository(db, nil)
	h := &Handler{db: db, studioAIProfiles: profiles, auth: bookAuth{profile: &identitykit.Profile{ID: profileID, AdminRole: "admin"}}}
	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)

	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/config",
		`{"apiKey":"sk-studio-own-key-123456","model":"gpt-4o"}`); rec.Code != http.StatusOK {
		t.Fatalf("save status=%d body=%s", rec.Code, rec.Body.String())
	}
	// Studio picks another model without re-entering the key.
	if rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/config", `{"model":"o3-mini"}`); rec.Code != http.StatusOK {
		t.Fatalf("model save status=%d body=%s", rec.Code, rec.Body.String())
	}
	cred, ok, err := profiles.GetAIProviderForProfile(ctx, profileID, "openai")
	if err != nil || !ok || cred.Model != "gpt-4o" {
		t.Fatalf("tutor credential model=%q ok=%v err=%v, want gpt-4o untouched", cred.Model, ok, err)
	}

	if err := profiles.DeleteAIProviderForProfile(ctx, profileID, "openai"); err != nil {
		t.Fatal(err)
	}
	rec := studioDo(t, mux, http.MethodGet, "/api/admin/youtube/ai/status", "")
	var st YouTubeStudioAIStatusResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &st); err != nil {
		t.Fatal(err)
	}
	if st.Configured || st.SessionConfigured {
		t.Fatalf("a revoked key still configures the studio: %s", rec.Body.String())
	}
}

// customPrompt and keyConcept went into server-paid prompts verbatim.
func TestStudioAIPromptBoundsFreeText(t *testing.T) {
	huge := strings.Repeat("x", 50_000)
	for _, action := range []string{"script_hook", "script_publish_pack"} {
		_, user := buildOpenAIPromptsForAction(action, YouTubeStudioAIGenerateRequest{
			Title: huge, KeyConcept: huge, CustomPrompt: huge,
		})
		if len(user) > 4*maxStudioAIGuidanceChars+2_000 {
			t.Fatalf("%s prompt is %d bytes; free text was not bounded", action, len(user))
		}
	}
}

type fakeStudioAIProfiles struct {
	cred    aikit.AIProviderCredential
	present bool
	deleted int
}

func (f *fakeStudioAIProfiles) GetAIProviderForProfile(_ context.Context, _, provider string) (aikit.AIProviderCredential, bool, error) {
	if !f.present || provider != "openai" {
		return aikit.AIProviderCredential{}, false, nil
	}
	return f.cred, true, nil
}

func (f *fakeStudioAIProfiles) GetActiveAIProviderForProfile(_ context.Context, _ string) (aikit.AIProviderCredential, bool, error) {
	if !f.present {
		return aikit.AIProviderCredential{}, false, nil
	}
	return f.cred, true, nil
}

func (f *fakeStudioAIProfiles) SetAIProviderForProfile(_ context.Context, _, provider, rawKey, model string, _ bool) error {
	if strings.TrimSpace(rawKey) == "" {
		return errors.New("invalid api key")
	}
	f.cred = aikit.AIProviderCredential{Provider: provider, APIKey: rawKey, Model: model}
	f.present = true
	return nil
}

func (f *fakeStudioAIProfiles) DeleteAIProviderForProfile(_ context.Context, _, provider string) error {
	if provider == "openai" {
		f.cred = aikit.AIProviderCredential{}
		f.present = false
		f.deleted++
	}
	return nil
}

func TestStudioAIConfigClearDeletesEncryptedProfileKey(t *testing.T) {
	t.Setenv("OPENAI_API_KEY", "")
	const profileID = "52000000-0000-4000-8000-000000000299"
	clearStudioAITestProfile(t, profileID)
	store := &fakeStudioAIProfiles{}
	h := &Handler{
		studioAIProfiles: store,
		auth:             bookAuth{profile: &identitykit.Profile{ID: profileID, AdminRole: "admin"}},
	}
	mux := http.NewServeMux()
	h.registerYouTubeStudioDBRoutes(mux)

	rec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/config", `{"apiKey":"sk-studio-own-key-123456","model":"gpt-4o"}`)
	if rec.Code != http.StatusOK || !store.present {
		t.Fatalf("save status=%d body=%s present=%v", rec.Code, rec.Body.String(), store.present)
	}

	clearRec := studioDo(t, mux, http.MethodPost, "/api/admin/youtube/ai/config", `{"clear":true}`)
	if clearRec.Code != http.StatusOK {
		t.Fatalf("clear status=%d body=%s", clearRec.Code, clearRec.Body.String())
	}
	var st YouTubeStudioAIStatusResponse
	if err := json.Unmarshal(clearRec.Body.Bytes(), &st); err != nil {
		t.Fatal(err)
	}
	if store.present || store.deleted != 1 || st.Configured || st.ProfileConfigured || st.KeyHint != "" {
		t.Fatalf("clear left encrypted key active: deleted=%d present=%v status=%+v", store.deleted, store.present, st)
	}
}

func TestStudioSessionAIConfigDeletesClearedAndBoundsMap(t *testing.T) {
	t.Cleanup(func() {
		globalYouTubeAIConfig.mu.Lock()
		globalYouTubeAIConfig.byProfile = make(map[string]youtubeStudioProfileAIConfig)
		globalYouTubeAIConfig.mu.Unlock()
	})
	setYouTubeStudioSessionAIConfig("p-clear", "sk-temp", false, "")
	setYouTubeStudioSessionAIConfig("p-clear", "", true, "")
	globalYouTubeAIConfig.mu.RLock()
	_, stillPresent := globalYouTubeAIConfig.byProfile["p-clear"]
	globalYouTubeAIConfig.mu.RUnlock()
	if stillPresent {
		t.Fatal("clearing profile key with empty model should delete map entry")
	}
	for i := range youtubeStudioAIConfigMaxEntries + 10 {
		setYouTubeStudioSessionAIConfig("p-cap-"+strings.Repeat("x", i%3)+string(rune('A'+i%26))+string(rune('0'+i/26)), "sk-cap", false, "")
	}
	globalYouTubeAIConfig.mu.RLock()
	count := len(globalYouTubeAIConfig.byProfile)
	globalYouTubeAIConfig.mu.RUnlock()
	if count > youtubeStudioAIConfigMaxEntries {
		t.Fatalf("byProfile exceeded cap: got %d, max %d", count, youtubeStudioAIConfigMaxEntries)
	}
}
