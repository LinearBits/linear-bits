package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/httputil"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

func (h *Handler) resolveYouTubeStudioAIClient(
	ctx context.Context,
	p *identitykit.Profile,
	inlineKey string,
	inlineModel string,
) (*resumeopenai.Client, YouTubeStudioAIStatusResponse) {
	models := []string{"gpt-4o", "gpt-4o-mini", "o3-mini"}
	openaiEnv := config.LoadOpenAIEnv()
	envKey := openaiEnv.APIKey
	envModel := openaiEnv.Model
	if envModel == "" {
		envModel = "gpt-4o"
	}

	profileID := ""
	if p != nil {
		profileID = strings.TrimSpace(p.ID)
	}

	aiCfg := h.runtimeAIConfig()
	aiCfg.mu.RLock()
	sessKey := aiCfg.apiKey
	sessModel := aiCfg.model
	if profileID != "" && aiCfg.byProfile != nil {
		if scoped, exists := aiCfg.byProfile[profileID]; exists && (scoped.updatedAt.IsZero() || time.Since(scoped.updatedAt) <= youtubeStudioAIConfigTTL) {
			sessKey = scoped.apiKey
			if scoped.model != "" {
				sessModel = scoped.model
			}
		} else {
			sessKey = ""
		}
	}
	aiCfg.mu.RUnlock()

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
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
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
	if len(model) > 128 || strings.ContainsAny(model, "\r\n\x00") {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid AI model")
		return
	}

	profileID := ""
	if p != nil {
		profileID = strings.TrimSpace(p.ID)
	}

	// A failed save must not answer 200 with the change held only in this
	// process, so the session copy follows the write. Clearing a key is the
	// exception: the old key stops being used even if the row keeps it.
	if input.Clear {
		h.setYouTubeStudioSessionAIConfig(profileID, "", true, "")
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
				if err := aiProfiles.SaveAIProviderForProfile(r.Context(), profileID, "openai", key, model, enabled); err != nil {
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
	h.setYouTubeStudioSessionAIConfig(profileID, input.APIKey, input.Clear || encrypted, model)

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

	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	var req YouTubeStudioAIGenerateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid AI generation payload")
		return
	}
	if len(strings.TrimSpace(req.Model)) > 128 || strings.ContainsAny(req.Model, "\r\n\x00") {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid AI model")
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
		if err != nil {
			slog.Warn("admin: youtube studio AI completion failed; returning template draft", "action", action, "provider", client.Provider(), "error", err)
		} else if strings.TrimSpace(completion) != "" {
			resp.Source = "openai"
			resp.Provider = client.Provider()
			resp.Model = client.Model()
			applyOpenAICompletionToResponse(&resp, action, completion)
		}
	}

	httputil.WriteJSON(w, http.StatusOK, resp)
}
