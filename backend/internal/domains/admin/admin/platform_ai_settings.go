package admin

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PlatformAISettingsStore reads and writes the singleton
// platform.platform_ai_settings row owned by admin/admin.
type PlatformAISettingsStore struct {
	db *database.DB
}

// NewPlatformAISettingsStore returns a store backed by db.
func NewPlatformAISettingsStore(db *database.DB) *PlatformAISettingsStore {
	return &PlatformAISettingsStore{db: db}
}

// GetPlatformAISettings returns the current platform AI fallback and kill-switch
// settings. When the singleton row has not been created yet, fallback defaults
// to disabled with no disabled providers.
func (s *PlatformAISettingsStore) GetPlatformAISettings(ctx context.Context) (aikit.PlatformAISettings, error) {
	var settings aikit.PlatformAISettings
	var updatedAt time.Time
	err := s.db.Pool().QueryRow(ctx, `
		select platform_fallback_enabled, disabled_providers, updated_at
		from platform.platform_ai_settings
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

// UpdatePlatformAISettings persists platform AI fallback and kill-switch
// settings after filtering disabled providers against the supported catalog.
func (s *PlatformAISettingsStore) UpdatePlatformAISettings(ctx context.Context, settings aikit.PlatformAISettings) error {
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
	_, err := s.db.Pool().Exec(ctx, `
		insert into platform.platform_ai_settings (id, platform_fallback_enabled, disabled_providers, updated_at)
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
