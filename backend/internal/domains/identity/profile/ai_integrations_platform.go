package profile

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func (r *Repository) GetAIFeatureRoutesForProfile(ctx context.Context, profileID string) (map[string]aikit.AIFeatureRoute, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		select feature, provider, model, updated_at
		from public.profile_ai_feature_routes
		where profile_id = $1
	`, uid)
	if err != nil {
		return nil, fmt.Errorf("query AI feature routes: %w", err)
	}
	defer rows.Close()
	routes := make(map[string]aikit.AIFeatureRoute)
	for rows.Next() {
		var route aikit.AIFeatureRoute
		var updatedAt time.Time
		if err := rows.Scan(&route.Feature, &route.Provider, &route.Model, &updatedAt); err != nil {
			return nil, fmt.Errorf("scan AI feature route: %w", err)
		}
		route.UpdatedAt = &updatedAt
		routes[route.Feature] = route
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read AI feature routes: %w", err)
	}
	return routes, nil
}

func (r *Repository) SaveAIFeatureRoutesForProfile(ctx context.Context, profileID string, routes map[string]aikit.AIFeatureRoute) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin AI routes update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := lockProfileForAIIntegration(ctx, tx, uid); err != nil {
		return err
	}
	for feature, route := range routes {
		feature = strings.ToLower(strings.TrimSpace(feature))
		if !isValidAIFeature(feature) {
			return fmt.Errorf("%w: invalid AI feature %q", errInvalidAIFeatureRoute, feature)
		}
		provider := strings.ToLower(strings.TrimSpace(route.Provider))
		if provider == "" || provider == "default" {
			// Clear override for this feature so it follows the profile's active default
			if _, err := tx.Exec(ctx, `
				delete from public.profile_ai_feature_routes
				where profile_id = $1 and feature = $2
			`, uid, feature); err != nil {
				return fmt.Errorf("delete AI route: %w", err)
			}
			continue
		}
		if _, ok := aikit.AIProviderByID(provider); !ok {
			return fmt.Errorf("%w: unsupported AI provider %q", errInvalidAIFeatureRoute, provider)
		}
		// Verify that this provider has a configured key for this profile
		var exists bool
		if err := tx.QueryRow(ctx, `
			select exists(
				select 1 from public.profile_ai_integrations
				where profile_id = $1 and provider = $2
			)
		`, uid, provider).Scan(&exists); err != nil {
			return fmt.Errorf("check AI provider: %w", err)
		}
		if !exists {
			return fmt.Errorf("%w: AI provider %q is not configured for this account", errInvalidAIFeatureRoute, provider)
		}
		model, err := normalizeAIModel(provider, route.Model)
		if err != nil {
			return fmt.Errorf("%w: %w", errInvalidAIFeatureRoute, err)
		}
		if _, err := tx.Exec(ctx, `
			insert into public.profile_ai_feature_routes (profile_id, feature, provider, model, updated_at)
			values ($1, $2, $3, $4, now())
			on conflict (profile_id, feature) do update set
				provider = excluded.provider,
				model = excluded.model,
				updated_at = now()
		`, uid, feature, provider, model); err != nil {
			return fmt.Errorf("upsert AI feature route: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit AI feature routes: %w", err)
	}
	return nil
}

func (r *Repository) GetPlatformAISettings(ctx context.Context) (aikit.PlatformAISettings, error) {
	var settings aikit.PlatformAISettings
	var updatedAt time.Time
	err := r.db.Pool().QueryRow(ctx, `
		select platform_fallback_enabled, disabled_providers, updated_at
		from public.platform_ai_settings
		where id = true
	`).Scan(&settings.PlatformFallbackEnabled, &settings.DisabledProviders, &updatedAt)
	if err != nil {
		if database.IsNoRows(err) {
			return aikit.PlatformAISettings{PlatformFallbackEnabled: false, DisabledProviders: []string{}}, nil
		}
		return settings, fmt.Errorf("query platform AI settings: %w", err)
	}
	if settings.DisabledProviders == nil {
		settings.DisabledProviders = []string{}
	}
	settings.UpdatedAt = &updatedAt
	return settings, nil
}

// IsAIPlatformEligible reports whether profileID may spend the platform AI key
// (the Railway env credentials): the owner and admins, by the same rule as
// Profile.HasStaffEntitlements. Loading through ProfileByID keeps the staff
// email-domain and owner-email checks, so a stale admin_role on a non-staff
// address does not unlock the key. Everyone else brings their own key. An id
// that is not a profile is not staff.
func (r *Repository) IsAIPlatformEligible(ctx context.Context, profileID string) (bool, error) {
	if _, err := database.ParseUUID(profileID); err != nil {
		return false, nil
	}
	p, err := r.ProfileByID(ctx, profileID)
	if err != nil {
		return false, fmt.Errorf("load profile for AI platform eligibility: %w", err)
	}
	return p.HasStaffEntitlements(), nil
}

func (r *Repository) UpdatePlatformAISettings(ctx context.Context, settings aikit.PlatformAISettings) error {
	var validated []string
	for _, p := range settings.DisabledProviders {
		p = strings.ToLower(strings.TrimSpace(p))
		if _, ok := aikit.AIProviderByID(p); ok {
			if !slices.Contains(validated, p) {
				validated = append(validated, p)
			}
		}
	}
	if validated == nil {
		validated = []string{}
	}
	_, err := r.db.Pool().Exec(ctx, `
		insert into public.platform_ai_settings (id, platform_fallback_enabled, disabled_providers, updated_at)
		values (true, $1, $2, now())
		on conflict (id) do update set
			platform_fallback_enabled = excluded.platform_fallback_enabled,
			disabled_providers = excluded.disabled_providers,
			updated_at = now()
	`, settings.PlatformFallbackEnabled, validated)
	if err != nil {
		return fmt.Errorf("update platform AI settings: %w", err)
	}
	return nil
}

func (r *Repository) RecordAIUsageEvent(ctx context.Context, event aikit.AIUsageEvent) error {
	uid, err := database.ParseUUID(event.ProfileID)
	if err != nil {
		return err
	}
	status := strings.ToLower(strings.TrimSpace(event.Status))
	if status != "ok" && status != "error" && status != "rejected" {
		status = "ok"
	}
	_, err = r.db.Pool().Exec(ctx, `
		insert into public.profile_ai_usage_events (
			profile_id, feature, provider, model, status,
			prompt_tokens, completion_tokens, latency_ms, error_message, created_at
		) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
	`, uid, event.Feature, event.Provider, event.Model, status,
		event.PromptTokens, event.CompletionTokens, event.LatencyMs, event.ErrorMessage)
	if err != nil {
		return fmt.Errorf("record AI usage event: %w", err)
	}
	return nil
}

func (r *Repository) GetAIUsageStats(ctx context.Context) (aikit.AIProviderStats, error) {
	var stats aikit.AIProviderStats
	stats.ByProvider = make(map[string]int)
	stats.Usage24h.ByProvider = make(map[string]aikit.AIUsageCount)

	var totalProfiles int
	err := r.db.Pool().QueryRow(ctx, `
		select count(distinct profile_id)
		from public.profile_ai_integrations
	`).Scan(&totalProfiles)
	if err != nil {
		return stats, fmt.Errorf("count profiles with AI keys: %w", err)
	}
	stats.TotalProfilesWithKeys = totalProfiles

	rows, err := r.db.Pool().Query(ctx, `
		select provider, count(*)
		from public.profile_ai_integrations
		group by provider
	`)
	if err != nil {
		return stats, fmt.Errorf("count keys by provider: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var provider string
		var count int
		if err := rows.Scan(&provider, &count); err != nil {
			return stats, fmt.Errorf("scan keys by provider: %w", err)
		}
		stats.ByProvider[provider] = count
	}
	if err := rows.Err(); err != nil {
		return stats, fmt.Errorf("count keys by provider: %w", err)
	}

	usageRows, err := r.db.Pool().Query(ctx, `
		select provider,
			count(*) as total_calls,
			count(*) filter (where status = 'error') as error_calls
		from public.profile_ai_usage_events
		where created_at >= now() - interval '24 hours'
		group by provider
	`)
	if err != nil {
		return stats, fmt.Errorf("query 24h AI usage: %w", err)
	}
	defer usageRows.Close()
	for usageRows.Next() {
		var provider string
		var calls, errorsCount int
		if err := usageRows.Scan(&provider, &calls, &errorsCount); err != nil {
			return stats, fmt.Errorf("scan 24h AI usage: %w", err)
		}
		stats.Usage24h.TotalCalls += calls
		stats.Usage24h.TotalErrors += errorsCount
		stats.Usage24h.ByProvider[provider] = aikit.AIUsageCount{Calls: calls, Errors: errorsCount}
	}
	if err := usageRows.Err(); err != nil {
		return stats, fmt.Errorf("query 24h AI usage: %w", err)
	}

	return stats, nil
}
