package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

type LearningAIProfileStore interface {
	GetOpenAIKeyForProfile(context.Context, string) (string, bool, error)
}

type learningAIActiveProviderStore interface {
	GetActiveAIProviderForProfile(
		context.Context,
		string,
	) (aikit.AIProviderCredential, bool, error)
}

type learningAIProviderListStore interface {
	ListAIProviderIntegrations(context.Context, string) ([]aikit.AIProviderIntegrationStatus, error)
}

type learningAIProviderLookupStore interface {
	GetAIFeatureRoutesForProfile(context.Context, string) (map[string]aikit.AIFeatureRoute, error)
	GetAIProviderForProfile(context.Context, string, string) (aikit.AIProviderCredential, bool, error)
}

type learningAIPlatformSettingsStore interface {
	GetPlatformAISettings(context.Context) (aikit.PlatformAISettings, error)
}

type learningAIPlatformEligibilityStore interface {
	IsAIPlatformEligible(context.Context, string) (bool, error)
}

type configuredLearningAIProvider struct {
	profiles LearningAIProfileStore
	fallback *resumeopenai.Client
}

type boundLearningAIProvider struct{ client *resumeopenai.Client }

func newConfiguredLearningAIProvider(
	profiles LearningAIProfileStore,
	fallback *resumeopenai.Client,
) *configuredLearningAIProvider {
	return &configuredLearningAIProvider{profiles: profiles, fallback: fallback}
}

func (p *configuredLearningAIProvider) ResolveClient(
	ctx context.Context,
	ownerID string,
) (*resumeopenai.Client, bool, error) {
	client, byok, err := p.resolve(ctx, ownerID)
	return client, byok, err
}

func (p *configuredLearningAIProvider) resolve(
	ctx context.Context,
	ownerID string,
) (*resumeopenai.Client, bool, error) {
	if p.profiles != nil {
		var disabledProviders []string
		if settingsStore, ok := p.profiles.(learningAIPlatformSettingsStore); ok {
			if settings, err := settingsStore.GetPlatformAISettings(ctx); err == nil {
				disabledProviders = settings.DisabledProviders
			}
		}
		isDisabled := func(prov string) bool {
			prov = strings.ToLower(strings.TrimSpace(prov))
			for _, d := range disabledProviders {
				if d == prov {
					return true
				}
			}
			return false
		}

		skipLegacyKey := false
		var savedProviders []aikit.AIProviderIntegrationStatus
		if providers, ok := p.profiles.(learningAIActiveProviderStore); ok {
			credential, configured, err := providers.GetActiveAIProviderForProfile(ctx, ownerID)
			if err != nil {
				return nil, false, err
			}
			if configured && strings.TrimSpace(credential.APIKey) != "" && !isDisabled(credential.Provider) {
				client, err := resumeopenai.NewClientForProvider(
					credential.Provider,
					credential.APIKey,
					credential.Model,
				)
				return client, true, err
			}
			if listStore, ok := p.profiles.(learningAIProviderListStore); ok {
				integrations, err := listStore.ListAIProviderIntegrations(ctx, ownerID)
				if err != nil {
					return nil, false, err
				}
				savedProviders = integrations
				skipLegacyKey = len(integrations) > 0
			}
		}

		staffPlatformPreferred := false
		if p.fallback != nil && p.fallback.Enabled() && len(savedProviders) > 0 {
			if eligibility, ok := p.profiles.(learningAIPlatformEligibilityStore); ok {
				if staff, err := eligibility.IsAIPlatformEligible(ctx, ownerID); err == nil && staff {
					staffPlatformPreferred = true
				}
			} else {
				// Preserve test stubs where no eligibility store is present and a saved provider intentionally skips to platform.
				staffPlatformPreferred = true
			}
		}

		if !staffPlatformPreferred {
			if lookup, ok := p.profiles.(learningAIProviderLookupStore); ok {
				if routes, err := lookup.GetAIFeatureRoutesForProfile(ctx, ownerID); err == nil {
					for _, feature := range []string{aikit.FeatureWriting, aikit.FeatureResume, aikit.FeatureApply} {
						route, exists := routes[feature]
						if !exists || route.Provider == "" || route.Provider == "default" || isDisabled(route.Provider) {
							continue
						}
						cred, configured, err := lookup.GetAIProviderForProfile(ctx, ownerID, route.Provider)
						if err == nil && configured && strings.TrimSpace(cred.APIKey) != "" {
							model := strings.TrimSpace(route.Model)
							if model == "" {
								model = cred.Model
							}
							client, err := resumeopenai.NewClientForProvider(cred.Provider, cred.APIKey, model)
							return client, true, err
						}
					}
				}
				for _, entry := range savedProviders {
					if !entry.Configured || isDisabled(entry.Provider) {
						continue
					}
					cred, configured, err := lookup.GetAIProviderForProfile(ctx, ownerID, entry.Provider)
					if err == nil && configured && strings.TrimSpace(cred.APIKey) != "" {
						client, err := resumeopenai.NewClientForProvider(cred.Provider, cred.APIKey, cred.Model)
						return client, true, err
					}
				}
			}
		}

		if !skipLegacyKey && !isDisabled("openai") {
			key, configured, err := p.profiles.GetOpenAIKeyForProfile(ctx, ownerID)
			if err != nil {
				return nil, false, err
			}
			if configured && strings.TrimSpace(key) != "" {
				return resumeopenai.NewPersonalOpenAIClientWithKey(key), true, nil
			}
		}
	}
	if p.fallback != nil && p.fallback.Enabled() {
		return p.fallback, false, nil
	}
	return nil, false, nil
}

func (p *configuredLearningAIProvider) Available(ctx context.Context, ownerID string) (bool, error) {
	client, _, err := p.resolve(ctx, ownerID)
	return client != nil, err
}

func (p *configuredLearningAIProvider) Bind(
	ctx context.Context,
	ownerID string,
) (LearningAIProvider, learningAIProviderIdentity, error) {
	client, byok, err := p.resolve(ctx, ownerID)
	if err != nil || client == nil {
		return nil, learningAIProviderIdentity{}, err
	}
	return &boundLearningAIProvider{client: client}, learningAIProviderIdentity{
		Provider: client.Provider(), Model: client.Model(), BYOK: byok,
	}, nil
}

func (p *configuredLearningAIProvider) Generate(
	ctx context.Context,
	request LearningAIProviderRequest,
) (LearningAIProviderResult, error) {
	bound, _, err := p.Bind(ctx, request.OwnerID)
	if err != nil {
		return LearningAIProviderResult{}, err
	}
	if bound == nil {
		return LearningAIProviderResult{}, fmt.Errorf("learning AI provider unavailable")
	}
	return bound.Generate(ctx, request)
}

func (p *boundLearningAIProvider) Generate(
	ctx context.Context,
	request LearningAIProviderRequest,
) (LearningAIProviderResult, error) {
	var contextBuilder strings.Builder
	for _, citation := range request.Grounding {
		contextBuilder.WriteString("\n\nSOURCE ")
		contextBuilder.WriteString(citation.ID)
		contextBuilder.WriteString(" — ")
		contextBuilder.WriteString(citation.Title)
		contextBuilder.WriteString("\n")
		contextBuilder.WriteString(compactLearningAIContext(request.Mode, citation))
	}
	userPrompt := fmt.Sprintf(
		"Mode: %s\nHint level: %d\nGrounded course context:%s\nLearner request: %s",
		request.Mode,
		request.HintLevel,
		contextBuilder.String(),
		request.Prompt,
	)
	text, err := p.client.CompleteBounded(ctx, request.SystemPolicy, userPrompt, learningAIOutputBudget(request.Mode))
	if err != nil {
		return LearningAIProviderResult{}, err
	}
	return LearningAIProviderResult{Text: text, Provider: p.client.Provider()}, nil
}

func learningAIOutputBudget(mode string) int {
	switch mode {
	case "socratic_hint", "quiz_me", "recall_drill", "teach_back":
		return 400
	case "worked_example", "approach_compare", "debug_strategy":
		return 800
	case "solution_review":
		return 900
	default:
		return 640
	}
}

func compactLearningAIContext(mode string, citation LearningAICitation) string {
	switch mode {
	case "quiz_me", "review_brief", "recall_drill", "teach_back", "study_plan":
	default:
		return citation.Text
	}
	if citation.CompactText != "" {
		return citation.CompactText
	}
	var source struct {
		Title              string   `json:"title"`
		Summary            string   `json:"summary"`
		Kind               string   `json:"kind"`
		CurriculumRole     string   `json:"curriculumRole"`
		SkillIDs           []string `json:"skillIds"`
		LearningObjectives []string `json:"learningObjectives"`
		PublicProblem      *struct {
			Title     string `json:"title"`
			Statement string `json:"statement,omitempty"`
			Summary   string `json:"summary,omitempty"`
		} `json:"publicProblem,omitempty"`
	}
	if err := json.Unmarshal([]byte(citation.Text), &source); err != nil || source.Title == "" {
		return citation.Text
	}
	source.Title = clipUTF8(source.Title, 120)
	source.Summary = clipUTF8(source.Summary, 180)
	source.Kind = clipUTF8(source.Kind, 64)
	source.CurriculumRole = clipUTF8(source.CurriculumRole, 100)
	if len(source.SkillIDs) > 4 {
		source.SkillIDs = source.SkillIDs[:4]
	}
	for i := range source.SkillIDs {
		source.SkillIDs[i] = clipUTF8(source.SkillIDs[i], 64)
	}
	if len(source.LearningObjectives) > 3 {
		source.LearningObjectives = source.LearningObjectives[:3]
	}
	for i := range source.LearningObjectives {
		source.LearningObjectives[i] = clipUTF8(source.LearningObjectives[i], 120)
	}
	if source.PublicProblem != nil {
		source.PublicProblem.Title = clipUTF8(source.PublicProblem.Title, 100)
		source.PublicProblem.Statement = clipUTF8(source.PublicProblem.Statement, 600)
		source.PublicProblem.Summary = clipUTF8(source.PublicProblem.Summary, 160)
	}
	encoded, err := json.Marshal(source)
	if err != nil {
		return citation.Text
	}
	if len(encoded) > 2400 {
		source.SkillIDs = nil
		source.LearningObjectives = nil
		encoded, err = json.Marshal(source)
		if err != nil {
			return citation.Text
		}
	}
	if len(encoded) > 2400 && source.PublicProblem != nil {
		source.PublicProblem.Statement = clipUTF8(source.PublicProblem.Statement, 240)
		encoded, err = json.Marshal(source)
		if err != nil {
			return citation.Text
		}
	}
	if len(encoded) > 2400 {
		statement := ""
		if source.PublicProblem != nil {
			statement = source.PublicProblem.Statement
		}
		encoded, _ = json.Marshal(map[string]string{
			"title":                  clipUTF8(source.Title, 80),
			"publicProblemStatement": clipUTF8(statement, 120),
		})
	}
	return string(encoded)
}

var _ LearningAIProvider = (*configuredLearningAIProvider)(nil)
var _ learningAIProviderAvailability = (*configuredLearningAIProvider)(nil)
var _ learningAIBindableProvider = (*configuredLearningAIProvider)(nil)
var _ LearningAIProvider = (*boundLearningAIProvider)(nil)
