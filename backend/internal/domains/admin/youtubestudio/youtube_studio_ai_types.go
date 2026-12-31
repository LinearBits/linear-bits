package youtubestudio

import (
	"context"
	"errors"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/shared/aispend"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

// StudioAIProfileStore is the slice of the profile store the studio assistant
// reads and writes member AI-provider keys through.
type StudioAIProfileStore interface {
	GetAIProviderForProfile(ctx context.Context, profileID, provider string) (aikit.AIProviderCredential, bool, error)
	GetActiveAIProviderForProfile(ctx context.Context, profileID string) (aikit.AIProviderCredential, bool, error)
	SaveAIProviderForProfile(ctx context.Context, profileID, provider, rawKey, model string, makeActive bool) error
	DeleteAIProviderForProfile(ctx context.Context, profileID, provider string) error
}

func (h *Handler) studioProfileAIStore() StudioAIProfileStore {
	if h == nil {
		return nil
	}
	return h.studioAIProfiles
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

// errStudioAIKeyNotEncrypted refuses a key that only the plain-text
// preferences row could hold.
var errStudioAIKeyNotEncrypted = errors.New("studio AI key not stored encrypted")

type studioAIValidationError struct {
	err error
}

func (e *studioAIValidationError) Error() string { return e.err.Error() }
func (e *studioAIValidationError) Unwrap() error { return e.err }

type studioPlatformAISettingsStore interface {
	GetPlatformAISettings(ctx context.Context) (aikit.PlatformAISettings, error)
}

func studioDisabledProviders(ctx context.Context, h *Handler) ([]string, error) {
	store, ok := h.studioProfileAIStore().(studioPlatformAISettingsStore)
	if !ok || store == nil {
		return nil, nil
	}
	settings, err := store.GetPlatformAISettings(ctx)
	if err != nil {
		return nil, err
	}
	return settings.DisabledProviders, nil
}

func isStudioAIValidationError(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	for _, needle := range []string{
		"invalid api key",
		"api key",
		"invalid ai model",
		"unsupported ai provider",
		"invalid base url",
		"invalid provider label",
		"must start with",
		"too short",
		"too long",
	} {
		if strings.Contains(msg, needle) {
			return true
		}
	}
	return false
}
