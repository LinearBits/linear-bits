package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/httputil"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

type youtubeStudioProfileAIConfig struct {
	apiKey string
	model  string
}

// StudioAIProfileStore is the slice of the profile store the studio assistant
// reads and writes member AI-provider keys through.
type StudioAIProfileStore interface {
	GetAIProviderForProfile(ctx context.Context, profileID, provider string) (aikit.AIProviderCredential, bool, error)
	GetActiveAIProviderForProfile(ctx context.Context, profileID string) (aikit.AIProviderCredential, bool, error)
	SetAIProviderForProfile(ctx context.Context, profileID, provider, rawKey, model string, makeActive bool) error
	DeleteAIProviderForProfile(ctx context.Context, profileID, provider string) error
}

func (h *Handler) studioProfileAIStore() StudioAIProfileStore {
	if h == nil {
		return nil
	}
	return h.studioAIProfiles
}

type youtubeStudioRuntimeAIConfig struct {
	mu        sync.RWMutex
	provider  string
	apiKey    string
	model     string
	byProfile map[string]youtubeStudioProfileAIConfig
}

var globalYouTubeAIConfig = &youtubeStudioRuntimeAIConfig{
	provider:  "openai",
	model:     "gpt-4o",
	byProfile: make(map[string]youtubeStudioProfileAIConfig),
}

// YouTubeStudioAIStatusResponse describes OpenAI availability for YouTube & Articles Studio.
type YouTubeStudioAIStatusResponse struct {
	Configured        bool     `json:"configured"`
	ServerConfigured  bool     `json:"serverConfigured"`
	ProfileConfigured bool     `json:"profileConfigured"`
	SessionConfigured bool     `json:"sessionConfigured"`
	Provider          string   `json:"provider"`
	ActiveModel       string   `json:"activeModel"`
	AvailableModels   []string `json:"availableModels"`
	KeyHint           string   `json:"keyHint,omitempty"`
}

// YouTubeStudioAIGenerateRequest represents an AI generation request for Scripts or Articles.
type YouTubeStudioAIGenerateRequest struct {
	Action            string `json:"action"`
	Title             string `json:"title"`
	Transcript        string `json:"transcript"`
	ProblemTranscript string `json:"problemTranscript,omitempty"`
	MethodTranscript  string `json:"methodTranscript,omitempty"`
	ArticleMarkdown   string `json:"articleMarkdown,omitempty"`
	Pattern           string `json:"pattern,omitempty"`
	Difficulty        string `json:"difficulty,omitempty"`
	KeyConcept        string `json:"keyConcept,omitempty"`
	CustomPrompt      string `json:"customPrompt,omitempty"`
	TargetWPM         int    `json:"targetWpm,omitempty"`
	Model             string `json:"model,omitempty"`
	APIKey            string `json:"apiKey,omitempty"`
}

// YouTubeStudioAIGenerateResponse contains structured output from OpenAI / Studio Copilot.
type YouTubeStudioAIGenerateResponse struct {
	Action        string              `json:"action"`
	Source        string              `json:"source"` // "openai" | "studio-engine"
	Provider      string              `json:"provider"`
	Model         string              `json:"model"`
	Title         string              `json:"title"`
	Subtitle      string              `json:"subtitle,omitempty"`
	Transcript    string              `json:"transcript,omitempty"`
	ArticleBody   string              `json:"articleBody,omitempty"`
	Summary       string              `json:"summary,omitempty"`
	KeyConcept    string              `json:"keyConcept,omitempty"`
	YouTubeDesc   string              `json:"youtubeDesc,omitempty"`
	ThumbnailIdea string              `json:"thumbnailIdea,omitempty"`
	Hooks         []string            `json:"hooks,omitempty"`
	Titles        []string            `json:"titles,omitempty"`
	Shorts        []map[string]string `json:"shorts,omitempty"`
	Tags          []string            `json:"tags,omitempty"`
	ReviewNotes   []string            `json:"reviewNotes,omitempty"`
	GeneratedAt   time.Time           `json:"generatedAt"`
}

func maskKeyHint(key string) string {
	runes := []rune(strings.TrimSpace(key))
	if len(runes) <= 8 {
		if len(runes) == 0 {
			return ""
		}
		return "sk-•••"
	}
	return string(runes[:4]) + "•••" + string(runes[len(runes)-4:])
}

func (h *Handler) resolveYouTubeStudioAIClient(
	ctx context.Context,
	p *identitykit.Profile,
	inlineKey string,
	inlineModel string,
) (*resumeopenai.Client, YouTubeStudioAIStatusResponse) {
	models := []string{"gpt-4o", "gpt-4o-mini", "o3-mini"}
	envKey := strings.TrimSpace(os.Getenv("OPENAI_API_KEY"))
	envModel := strings.TrimSpace(os.Getenv("OPENAI_MODEL"))
	if envModel == "" {
		envModel = "gpt-4o"
	}

	profileID := ""
	if p != nil {
		profileID = strings.TrimSpace(p.ID)
	}

	globalYouTubeAIConfig.mu.RLock()
	sessKey := globalYouTubeAIConfig.apiKey
	sessModel := globalYouTubeAIConfig.model
	if profileID != "" && globalYouTubeAIConfig.byProfile != nil {
		if scoped, exists := globalYouTubeAIConfig.byProfile[profileID]; exists {
			sessKey = scoped.apiKey
			if scoped.model != "" {
				sessModel = scoped.model
			}
		} else {
			sessKey = ""
		}
	}
	globalYouTubeAIConfig.mu.RUnlock()

	// A failed read only costs this call the stored plain-text key and model;
	// the encrypted profile key and the server key still resolve below.
	dbPref, err := h.loadStudioPreferences(ctx, profileID)
	if err != nil {
		slog.Warn("admin: youtube studio AI preferences unreadable", "error", err)
		dbPref = nil
	}
	if dbPref != nil {
		if sessKey == "" && strings.TrimSpace(dbPref.AIAPIKey) != "" {
			sessKey = strings.TrimSpace(dbPref.AIAPIKey)
		}
		if (sessModel == "" || sessModel == "gpt-4o") && strings.TrimSpace(dbPref.AIModel) != "" {
			sessModel = strings.TrimSpace(dbPref.AIModel)
		}
	}

	var profCred aikit.AIProviderCredential
	var profConfigured bool
	if aiProfiles := h.studioProfileAIStore(); aiProfiles != nil && p != nil && strings.TrimSpace(p.ID) != "" {
		if cred, ok, err := aiProfiles.GetAIProviderForProfile(ctx, p.ID, "openai"); err == nil && ok && strings.TrimSpace(cred.APIKey) != "" {
			profCred = cred
			profConfigured = true
		} else if cred, ok, err := aiProfiles.GetActiveAIProviderForProfile(ctx, p.ID); err == nil && ok && strings.TrimSpace(cred.APIKey) != "" {
			profCred = cred
			profConfigured = true
		}
	}

	chosenModel := strings.TrimSpace(inlineModel)
	if chosenModel == "" {
		if sessModel != "" {
			chosenModel = sessModel
		} else if profConfigured && profCred.Model != "" {
			chosenModel = profCred.Model
		} else {
			chosenModel = envModel
		}
	}

	chosenKey := strings.TrimSpace(inlineKey)
	chosenProvider := "openai"
	serverPaid := false
	if chosenKey == "" {
		if sessKey != "" {
			chosenKey = sessKey
		} else if profConfigured {
			chosenKey = profCred.APIKey
			if profCred.Provider != "" {
				chosenProvider = profCred.Provider
			}
		} else if envKey != "" {
			chosenKey = envKey
			serverPaid = true
		}
	}
	chosenModel = studioAIModelFor(chosenProvider, chosenModel, profCred.Model, models)
	if serverPaid && !slices.Contains(models, chosenModel) && chosenModel != envModel {
		// The model came from the request or the stored preference, both client
		// input. On the platform's key the spend ceilings price the call from
		// aispend's table, whose fallback is a gpt-4o rate, so a dearer model
		// named here was under-counted past both ceilings. The platform key runs
		// only the listed models or the operator's OPENAI_MODEL.
		chosenModel = envModel
	}

	status := YouTubeStudioAIStatusResponse{
		Configured:        chosenKey != "",
		ServerConfigured:  envKey != "",
		ProfileConfigured: profConfigured || (dbPref != nil && strings.TrimSpace(dbPref.AIAPIKey) != ""),
		SessionConfigured: sessKey != "",
		Provider:          chosenProvider,
		ActiveModel:       chosenModel,
		AvailableModels:   models,
	}
	if !serverPaid {
		// Only the caller's own key gets a hint; the platform secret is
		// reported as configured and nothing more.
		status.KeyHint = maskKeyHint(chosenKey)
	}

	if chosenKey == "" {
		return nil, status
	}
	var client *resumeopenai.Client
	if serverPaid {
		// The platform's key goes where the operator routes it (OPENAI_BASE_URL);
		// fixed provider endpoints are for keys a user stored.
		client = resumeopenai.NewServerClientWithModel(chosenKey, chosenModel)
	} else if byok, err := resumeopenai.NewClientForProvider(chosenProvider, chosenKey, chosenModel); err == nil {
		client = byok
	} else {
		client = resumeopenai.NewPersonalOpenAIClientWithKey(chosenKey)
	}
	if serverPaid {
		// The platform's own key pays for this call, so it is metered and
		// capped like every other server-paid AI route (aispend): the monthly
		// platform ceiling, then this account's daily ceiling. An admin's own
		// key (BYOK) stays unmetered, as it is everywhere else.
		spend := studioAISpend{
			platformGuard: h.studioAIGuard,
			platformMeter: h.studioAIMeter,
			account:       h.studioAIDailyGuard(),
			accountID:     studioPreferencesKey(profileID),
		}
		client.SetMeter(spend).SetSpendGuard(spend).SetSpendSource("youtube-studio")
		if _, ok := h.studioAIGuard.(resumeopenai.ReservingSpendGuard); ok {
			client.SetSpendGuard(studioAIReservedSpend{spend})
		}
	}
	status.ActiveModel = client.Model()
	return client, status
}

// SetStudioAISpend wires the platform AI spend guard and meter into the
// studio's server-keyed AI calls. Nil leaves them unmetered and uncapped.
func (h *Handler) SetStudioAISpend(guard resumeopenai.SpendGuard, meter resumeopenai.UsageMeter) {
	h.studioAIGuard = guard
	h.studioAIMeter = meter
}

// studioAIDailyCeilingEnv sets the per-account daily ceiling in cents for
// server-paid studio AI; 0 turns it off. Unset is the default below: at gpt-4o
// list prices a studio call costs a few cents, so 500 is on the order of a
// hundred calls per admin per day.
const (
	studioAIDailyCeilingEnv     = "YOUTUBE_STUDIO_AI_DAILY_CEILING_CENTS"
	studioAIDailyCeilingDefault = 500
)

// studioAIDailyCeiling is the handler's lazily built per-account guard.
type studioAIDailyCeiling struct {
	once  sync.Once
	guard *aispend.AccountGuard
	mem   aispend.MemoryAccountLedger
}

// studioAIDailyGuard is the per-account daily guard, built on first use. Its
// ledger is the day's tally on the admin's youtube_studio_preferences row
// (migration 348), or process memory when the handler has no database.
func (h *Handler) studioAIDailyGuard() *aispend.AccountGuard {
	h.studioAIDaily.once.Do(func() {
		h.studioAIDaily.guard = aispend.NewAccountGuard(aispend.AccountGuardOptions{
			Ledger:       studioAIDailyLedger{h: h},
			CeilingCents: aispend.AccountDailyCeilingFromEnv(studioAIDailyCeilingEnv, studioAIDailyCeilingDefault),
		})
	})
	return h.studioAIDaily.guard
}

// studioAIDailyLedger implements aispend.AccountLedger on the admin's studio
// preferences row, which holds one UTC day's tally: a call on a later day
// starts it again. The preferences writes never touch these columns, and a
// row it creates carries the same defaults a missing row reads as.
type studioAIDailyLedger struct{ h *Handler }

func (l studioAIDailyLedger) ReserveAccountDay(ctx context.Context, account string, day time.Time, cost float64, ceiling int64) error {
	if !l.h.dbAvailable() {
		return l.h.studioAIDaily.mem.ReserveAccountDay(ctx, account, day, cost, ceiling)
	}
	if ceiling > 0 && cost > float64(ceiling) {
		return aispend.ErrAccountDailyCeiling
	}
	result, err := l.h.db.Pool().Exec(ctx, `
		INSERT INTO public.youtube_studio_preferences (profile_id, ai_spend_day, ai_spend_cents, ai_spend_calls)
		VALUES ($1, $2::date, $3, 1)
		ON CONFLICT (profile_id) DO UPDATE SET
			ai_spend_cents = CASE WHEN youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
				THEN youtube_studio_preferences.ai_spend_cents + EXCLUDED.ai_spend_cents ELSE EXCLUDED.ai_spend_cents END,
			ai_spend_calls = CASE WHEN youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
				THEN youtube_studio_preferences.ai_spend_calls + 1 ELSE 1 END,
			ai_spend_day = EXCLUDED.ai_spend_day
		WHERE (youtube_studio_preferences.ai_spend_day IS NULL OR youtube_studio_preferences.ai_spend_day <= EXCLUDED.ai_spend_day)
		AND ($4::bigint <= 0 OR CASE WHEN youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
			THEN youtube_studio_preferences.ai_spend_cents ELSE 0 END + EXCLUDED.ai_spend_cents <= $4::numeric)
	`, account, day.UTC().Format("2006-01-02"), cost, ceiling)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return aispend.ErrAccountDailyCeiling
	}
	return nil
}

func (l studioAIDailyLedger) AdjustAccountDay(ctx context.Context, account string, day time.Time, delta float64) error {
	if !l.h.dbAvailable() {
		return l.h.studioAIDaily.mem.AdjustAccountDay(ctx, account, day, delta)
	}
	_, err := l.h.db.Pool().Exec(ctx, `UPDATE public.youtube_studio_preferences
		SET ai_spend_cents = greatest(0, ai_spend_cents + $3::numeric)
		WHERE profile_id = $1 AND ai_spend_day = $2::date`, account, day.UTC().Format("2006-01-02"), delta)
	return err
}

func (l studioAIDailyLedger) AddAccountDay(ctx context.Context, account string, day time.Time, costCents float64) error {
	if !l.h.dbAvailable() {
		return l.h.studioAIDaily.mem.AddAccountDay(ctx, account, day, costCents)
	}
	_, err := l.h.db.Pool().Exec(ctx, `
		INSERT INTO public.youtube_studio_preferences (profile_id, ai_spend_day, ai_spend_cents, ai_spend_calls)
		VALUES ($1, $2::date, $3, 1)
		ON CONFLICT (profile_id) DO UPDATE SET
			ai_spend_cents = CASE WHEN public.youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
				THEN public.youtube_studio_preferences.ai_spend_cents + EXCLUDED.ai_spend_cents
				ELSE EXCLUDED.ai_spend_cents END,
			ai_spend_calls = CASE WHEN public.youtube_studio_preferences.ai_spend_day = EXCLUDED.ai_spend_day
				THEN public.youtube_studio_preferences.ai_spend_calls + 1
				ELSE 1 END,
			ai_spend_day = EXCLUDED.ai_spend_day
	`, account, day.UTC().Format("2006-01-02"), max(costCents, 0))
	return err
}

func (l studioAIDailyLedger) AccountDayCents(ctx context.Context, account string, day time.Time) (float64, error) {
	if !l.h.dbAvailable() {
		return l.h.studioAIDaily.mem.AccountDayCents(ctx, account, day)
	}
	var cents float64
	err := l.h.db.Pool().QueryRow(ctx, `
		SELECT coalesce(sum(ai_spend_cents) FILTER (WHERE ai_spend_day = $2::date), 0)::float8
		FROM public.youtube_studio_preferences
		WHERE profile_id = $1
	`, account, day.UTC().Format("2006-01-02")).Scan(&cents)
	return cents, err
}

// studioAISpend gates and meters one admin's server-paid studio AI call.
type studioAISpend struct {
	platformGuard resumeopenai.SpendGuard
	platformMeter resumeopenai.UsageMeter
	account       *aispend.AccountGuard
	accountID     string
}

type studioAIReservedSpend struct{ studioAISpend }

func (s studioAIReservedSpend) ReserveSpend(ctx context.Context, model, kind, source string, input, output int) (func(context.Context, int, int, bool) error, error) {
	account, err := s.account.ReserveSpend(ctx, s.accountID, model, input, output)
	if err != nil {
		return nil, err
	}
	platform, ok := s.platformGuard.(resumeopenai.ReservingSpendGuard)
	if !ok {
		_ = account(ctx, 0, 0, true)
		return nil, aispend.ErrSpendUnavailable
	}
	settle, err := platform.ReserveSpend(ctx, model, kind, source, input, output)
	if err != nil {
		_ = account(ctx, 0, 0, true)
		return nil, err
	}
	return func(ctx context.Context, input, output int, known bool) error {
		return errors.Join(settle(ctx, input, output, known), account(ctx, input, output, known))
	}, nil
}

// Allow checks the platform's monthly ceiling, then the account's daily one.
func (s studioAISpend) Allow(ctx context.Context) error {
	if s.platformGuard != nil {
		if err := s.platformGuard.Allow(ctx); err != nil {
			return err
		}
	}
	return s.account.Allow(ctx, s.accountID)
}

// RecordUsage meters the call against the platform ledger and the account's day.
func (s studioAISpend) RecordUsage(ctx context.Context, u resumeopenai.Usage) {
	if s.platformMeter != nil {
		s.platformMeter.RecordUsage(ctx, u)
	}
	s.account.Record(ctx, s.accountID, aispend.Usage{
		Provider: u.Provider, Model: u.Model, Kind: u.Kind,
		PromptTokens: u.PromptTokens, CompletionTokens: u.CompletionTokens,
		Source: "youtube-studio",
	})
}

// studioAIModelFor keeps an OpenAI model name off another provider. The studio
// picker lists only OpenAI models and every default it sends is "gpt-4o", so a
// member whose only AI key is, say, Anthropic had every request sent to
// Anthropic as gpt-4o, rejected, and silently replaced by the template output.
// On a non-OpenAI key an OpenAI picker value yields to the model stored with
// that key, or to the provider's default when none was stored.
func studioAIModelFor(provider, chosen, credentialModel string, openAIModels []string) string {
	if provider == "openai" || !slices.Contains(openAIModels, chosen) {
		return chosen
	}
	return strings.TrimSpace(credentialModel)
}

// GET /api/admin/youtube/ai/status
func (h *Handler) studioAIActor(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if strings.HasPrefix(r.URL.Path, "/api/studio/youtube/ai/") {
		return h.memberStudioActor(w, r)
	}
	return h.adminProfileWith(w, r, (*identitykit.Profile).IsAdminTier)
}

func (h *Handler) handleYouTubeStudioAIStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, ok := h.studioAIActor(w, r)
	if !ok {
		return
	}
	if auth, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && auth.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "hidden while impersonating")
		return
	}
	_, status := h.resolveYouTubeStudioAIClient(r.Context(), p, "", "")
	httputil.WriteJSON(w, http.StatusOK, status)
}

func setYouTubeStudioSessionAIConfig(profileID, apiKey string, clear bool, model string) {
	apiKey = strings.TrimSpace(apiKey)
	globalYouTubeAIConfig.mu.Lock()
	defer globalYouTubeAIConfig.mu.Unlock()
	if globalYouTubeAIConfig.byProfile == nil {
		globalYouTubeAIConfig.byProfile = make(map[string]youtubeStudioProfileAIConfig)
	}
	if profileID != "" {
		scoped := globalYouTubeAIConfig.byProfile[profileID]
		if clear {
			scoped.apiKey = ""
		} else if apiKey != "" {
			scoped.apiKey = apiKey
		}
		if model != "" {
			scoped.model = model
		}
		globalYouTubeAIConfig.byProfile[profileID] = scoped
		return
	}
	if clear {
		globalYouTubeAIConfig.apiKey = ""
	} else if apiKey != "" {
		globalYouTubeAIConfig.apiKey = apiKey
	}
	if model != "" {
		globalYouTubeAIConfig.model = model
	}
}

// errStudioAIKeyNotEncrypted refuses a key that only the plain-text
// preferences row could hold.
var errStudioAIKeyNotEncrypted = errors.New("studio AI key not stored encrypted")

// POST /api/admin/youtube/ai/config
func (h *Handler) handleYouTubeStudioAIConfig(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, ok := h.studioAIActor(w, r)
	if !ok {
		return
	}
	if auth, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && auth.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "hidden while impersonating")
		return
	}
	var input struct {
		APIKey string `json:"apiKey"`
		Model  string `json:"model"`
		Clear  bool   `json:"clear"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid AI config payload")
		return
	}

	model := strings.TrimSpace(input.Model)
	if model == "" {
		model = "gpt-4o"
	}

	profileID := ""
	if p != nil {
		profileID = strings.TrimSpace(p.ID)
	}

	// A failed save must not answer 200 with the change held only in this
	// process, so the session copy follows the write. Clearing a key is the
	// exception: the old key stops being used even if the row keeps it.
	if input.Clear {
		setYouTubeStudioSessionAIConfig(profileID, "", true, "")
	}
	// The preferences route writes the same row, so the read and the write run
	// under its lock; a failed read is an error rather than defaults that the
	// save would write over the stored teleprompter settings.
	encrypted := false
	err := h.withStudioLock(r.Context(), "preferences:"+studioPreferencesKey(profileID), func(q studioQuerier) error {
		pref, err := h.loadStudioPreferencesIn(r.Context(), q, profileID)
		if err != nil {
			return err
		}
		// The key lives encrypted in the profile's AI integration. The studio's
		// preferences row is plain text, so with a database it never takes a new
		// key: a save that cannot encrypt it fails instead. A key written there
		// before moves to the encrypted store on the next save.
		encrypted = false
		legacyKey := strings.TrimSpace(pref.AIAPIKey)
		if aiProfiles := h.studioProfileAIStore(); aiProfiles != nil && profileID != "" {
			store := func(key string, enabled bool) {
				if err := aiProfiles.SetAIProviderForProfile(r.Context(), profileID, "openai", key, model, enabled); err != nil {
					slog.Warn("admin: youtube studio AI key not stored encrypted", "error", err)
					return
				}
				encrypted = key != ""
			}
			if input.Clear {
				if err := aiProfiles.DeleteAIProviderForProfile(r.Context(), profileID, "openai"); err != nil {
					return err
				}
			} else if strings.TrimSpace(input.APIKey) != "" {
				store(strings.TrimSpace(input.APIKey), true)
			} else if existingCred, okCred, errCred := aiProfiles.GetAIProviderForProfile(r.Context(), profileID, "openai"); errCred == nil && okCred && strings.TrimSpace(existingCred.APIKey) != "" {
				// Learn's tutor reads this same integration: a model picked in
				// the studio stays the studio's (pref.AIModel below) instead of
				// being written over the tutor's.
				encrypted = true
			} else if legacyKey != "" {
				store(legacyKey, true)
			}
		}
		pref.AIProvider = "openai"
		pref.AIModel = model
		switch {
		case input.Clear || encrypted:
			pref.AIAPIKey = ""
		case strings.TrimSpace(input.APIKey) != "":
			if h.dbAvailable() {
				return errStudioAIKeyNotEncrypted
			}
			// Without a database the row is process memory, never at rest.
			pref.AIAPIKey = strings.TrimSpace(input.APIKey)
		}
		return h.saveStudioPreferencesIn(r.Context(), q, pref)
	})
	if errors.Is(err, errStudioAIKeyNotEncrypted) {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "the API key could not be stored encrypted, so it was not saved; try again")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not save the studio AI settings")
		return
	}
	// A key held in the encrypted store is resolved from it on every call, so
	// revoking it from the profile's integrations takes effect at once; only
	// a key with no store behind it (no database) stays in process memory.
	setYouTubeStudioSessionAIConfig(profileID, input.APIKey, input.Clear || encrypted, model)

	_, status := h.resolveYouTubeStudioAIClient(r.Context(), p, "", model)
	httputil.WriteJSON(w, http.StatusOK, status)
}

// POST /api/admin/youtube/ai/generate
func (h *Handler) handleYouTubeStudioAIGenerate(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, ok := h.studioAIActor(w, r)
	if !ok {
		return
	}
	if auth, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && auth.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "hidden while impersonating")
		return
	}

	var req YouTubeStudioAIGenerateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid AI generation payload")
		return
	}

	action := strings.ToLower(strings.TrimSpace(req.Action))
	if action == "" {
		action = "script_polish"
	}
	client, status := h.resolveYouTubeStudioAIClient(r.Context(), p, req.APIKey, req.Model)

	// Build fallback response first so we always have structured fields even if OpenAI returns freeform text or is unconfigured.
	resp := buildStudioAIFallback(action, req, status.ActiveModel)

	if client != nil && client.Enabled() {
		systemPrompt, userPrompt := buildOpenAIPromptsForAction(action, req)
		completion, err := client.CompleteBounded(r.Context(), systemPrompt, userPrompt, 3600)
		if errors.Is(err, aispend.ErrSpendUnavailable) {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "studio AI is temporarily unavailable; your draft is unchanged")
			return
		}
		if errors.Is(err, aispend.ErrSpendCeiling) || errors.Is(err, aispend.ErrKillSwitch) {
			// The platform's AI budget is spent (or AI is switched off): the
			// call was never made. Say so rather than dress the template up as
			// an answer; the studio client falls back to its local draft.
			slog.Warn("admin: youtube studio AI refused by the spend guard", "error", err)
			httputil.WriteErr(w, http.StatusServiceUnavailable, "studio AI is paused: the monthly AI budget is spent")
			return
		}
		if errors.Is(err, aispend.ErrAccountDailyCeiling) {
			// This admin has spent today's share of the platform key; another
			// admin, or this one on their own key, can still run.
			httputil.WriteErr(w, http.StatusTooManyRequests, "you have used today's studio AI budget; it resets at 00:00 UTC")
			return
		}
		if errors.Is(err, resumeopenai.ErrCreditExhausted) {
			httputil.WriteErr(w, http.StatusPaymentRequired, resumeopenai.CreditExhaustedMessage)
			return
		}
		if err == nil && strings.TrimSpace(completion) != "" {
			resp.Source = "openai"
			resp.Provider = client.Provider()
			resp.Model = client.Model()
			applyOpenAICompletionToResponse(&resp, action, completion)
		}
	}

	httputil.WriteJSON(w, http.StatusOK, resp)
}
