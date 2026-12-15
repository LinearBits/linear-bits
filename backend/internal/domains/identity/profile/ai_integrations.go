package profile

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func resolveStoredAIModel(provider, model string) string {
	if strings.TrimSpace(model) == "" {
		if definition, ok := aikit.AIProviderByID(provider); ok {
			return definition.DefaultModel
		}
	}
	return model
}

// errAIProviderNotConfigured reports a runtime/model change for a provider the
// profile has no stored key for. Its text is part of the API's error body.
var errAIProviderNotConfigured = errors.New("AI provider is not configured")

// errInvalidAIFeatureRoute marks a feature-route save the caller got wrong, as
// opposed to a store failure: only these are answered 400 with their text.
var errInvalidAIFeatureRoute = errors.New("invalid AI feature route")
var errAIProviderChanged = errors.New("AI provider key changed")

func normalizeAIModel(provider, model string) (string, error) {
	definition, ok := aikit.AIProviderByID(provider)
	if !ok {
		return "", fmt.Errorf("unsupported AI provider")
	}
	model = strings.TrimSpace(model)
	if model == "" {
		model = definition.DefaultModel
	}
	// Any control character, not just line breaks: a NUL reached the text
	// column and failed the save with a 500.
	if len(model) > 200 || strings.IndexFunc(model, unicode.IsControl) >= 0 {
		return "", fmt.Errorf("invalid AI model")
	}
	return model, nil
}

func lockProfileForAIIntegration(ctx context.Context, tx pgx.Tx, profileID pgtype.UUID) error {
	var locked bool
	err := tx.QueryRow(ctx, `
		/* ai-integration-profile-lock */
		select true
		from public.profiles
		where id = $1
		for update
	`, profileID).Scan(&locked)
	if database.IsNoRows(err) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("lock profile for AI integration: %w", err)
	}
	return nil
}

func (r *Repository) ListAIProviderIntegrations(ctx context.Context, profileID string) ([]aikit.AIProviderIntegrationStatus, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		select provider, secret_hint, model, active, updated_at
		from public.profile_ai_integrations
		where profile_id = $1
		order by provider
	`, uid)
	if err != nil {
		return nil, fmt.Errorf("list AI integrations: %w", err)
	}
	defer rows.Close()
	var out []aikit.AIProviderIntegrationStatus
	for rows.Next() {
		var status aikit.AIProviderIntegrationStatus
		var updatedAt time.Time
		if err := rows.Scan(&status.Provider, &status.Hint, &status.Model, &status.Active, &updatedAt); err != nil {
			return nil, fmt.Errorf("scan AI integration: %w", err)
		}
		status.Configured = true
		status.Model = resolveStoredAIModel(status.Provider, status.Model)
		status.UpdatedAt = &updatedAt
		out = append(out, status)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list AI integrations: %w", err)
	}
	return out, nil
}

func (r *Repository) GetActiveAIProviderForProfile(ctx context.Context, profileID string) (aikit.AIProviderCredential, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return aikit.AIProviderCredential{}, false, err
	}
	var provider, model string
	var encrypted []byte
	err = r.db.Pool().QueryRow(ctx, `
		select provider, api_key_enc, model
		from public.profile_ai_integrations
		where profile_id = $1 and active
		limit 1
	`, uid).Scan(&provider, &encrypted, &model)
	if database.IsNoRows(err) {
		return aikit.AIProviderCredential{}, false, nil
	}
	if err != nil {
		return aikit.AIProviderCredential{}, false, fmt.Errorf("get active AI integration: %w", err)
	}
	key, err := crypto.DecryptSecret(encrypted)
	if err != nil {
		return aikit.AIProviderCredential{}, false, err
	}
	return aikit.AIProviderCredential{Provider: provider, APIKey: key, Model: resolveStoredAIModel(provider, model)}, true, nil
}

func (r *Repository) GetAIProviderForProfile(ctx context.Context, profileID, provider string) (aikit.AIProviderCredential, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return aikit.AIProviderCredential{}, false, err
	}
	provider = strings.ToLower(strings.TrimSpace(provider))
	if _, ok := aikit.AIProviderByID(provider); !ok {
		return aikit.AIProviderCredential{}, false, fmt.Errorf("unsupported AI provider")
	}
	var model string
	var encrypted []byte
	err = r.db.Pool().QueryRow(ctx, `
		select api_key_enc, model
		from public.profile_ai_integrations
		where profile_id = $1 and provider = $2
	`, uid, provider).Scan(&encrypted, &model)
	if database.IsNoRows(err) {
		return aikit.AIProviderCredential{}, false, nil
	}
	if err != nil {
		return aikit.AIProviderCredential{}, false, fmt.Errorf("get AI integration: %w", err)
	}
	key, err := crypto.DecryptSecret(encrypted)
	if err != nil {
		return aikit.AIProviderCredential{}, false, err
	}
	return aikit.AIProviderCredential{Provider: provider, APIKey: key, Model: resolveStoredAIModel(provider, model)}, true, nil
}

func (r *Repository) SetAIProviderForProfile(ctx context.Context, profileID, provider, apiKey, model string, activate bool) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	provider = strings.ToLower(strings.TrimSpace(provider))
	if _, ok := aikit.AIProviderByID(provider); !ok {
		return fmt.Errorf("unsupported AI provider")
	}
	apiKey = strings.TrimSpace(apiKey)
	if err := crypto.ValidateProviderAPIKey(provider, apiKey); err != nil {
		return err
	}
	model, err = normalizeAIModel(provider, model)
	if err != nil {
		return err
	}
	if !crypto.SecretsEncryptionConfigured() {
		return errSecretsEncryptionUnavailable
	}
	encrypted, err := crypto.EncryptSecret(apiKey)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin AI integration update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := lockProfileForAIIntegration(ctx, tx, uid); err != nil {
		return err
	}
	if activate {
		if _, err := tx.Exec(ctx, `
			update public.profile_ai_integrations set active = false, updated_at = now()
			where profile_id = $1 and active
		`, uid); err != nil {
			return fmt.Errorf("clear active AI integration: %w", err)
		}
	}
	var selectedAfterSave bool
	if err := tx.QueryRow(ctx, `
		insert into public.profile_ai_integrations (
			profile_id, provider, api_key_enc, secret_hint, model, active
		) values ($1, $2, $3, $4, $5, $6)
		on conflict (profile_id, provider) do update set
			api_key_enc = excluded.api_key_enc,
			secret_hint = excluded.secret_hint,
			model = excluded.model,
			active = case when excluded.active then true else public.profile_ai_integrations.active end,
			updated_at = now()
		returning active
	`, uid, provider, encrypted, crypto.SecretHint(apiKey), model, activate).Scan(&selectedAfterSave); err != nil {
		return fmt.Errorf("save AI integration: %w", err)
	}
	if provider == "openai" {
		if _, err := tx.Exec(ctx, `
			update public.profiles set openai_api_key_enc = $2 where id = $1
		`, uid, encrypted); err != nil {
			return fmt.Errorf("sync legacy OpenAI integration: %w", err)
		}
		// The rolling-deploy legacy trigger may select OpenAI when no key is
		// active. Preserve the platform choice made before this key update.
		if !selectedAfterSave {
			if _, err := tx.Exec(ctx, `
				update public.profile_ai_integrations set active = false
				where profile_id = $1 and provider = 'openai' and active
			`, uid); err != nil {
				return fmt.Errorf("preserve platform AI runtime: %w", err)
			}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit AI integration update: %w", err)
	}
	return nil
}

func (r *Repository) SetActiveAIProviderForProfile(ctx context.Context, profileID, provider string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	provider = strings.ToLower(strings.TrimSpace(provider))
	if provider != "platform" {
		if _, ok := aikit.AIProviderByID(provider); !ok {
			return fmt.Errorf("unsupported AI provider")
		}
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin AI runtime update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := lockProfileForAIIntegration(ctx, tx, uid); err != nil {
		return err
	}
	if provider != "platform" {
		var exists bool
		if err := tx.QueryRow(ctx, `
		select exists(
			select 1 from public.profile_ai_integrations where profile_id = $1 and provider = $2
		)
		`, uid, provider).Scan(&exists); err != nil {
			return fmt.Errorf("check AI integration: %w", err)
		}
		if !exists {
			return errAIProviderNotConfigured
		}
	}
	if _, err := tx.Exec(ctx, `
		update public.profile_ai_integrations
		set active = false, updated_at = now()
		where profile_id = $1 and active and provider <> $2
	`, uid, provider); err != nil {
		return fmt.Errorf("clear prior AI integration: %w", err)
	}
	if provider != "platform" {
		if _, err := tx.Exec(ctx, `
			update public.profile_ai_integrations
			set active = true, updated_at = now()
			where profile_id = $1 and provider = $2 and not active
		`, uid, provider); err != nil {
			return fmt.Errorf("select active AI integration: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit AI runtime update: %w", err)
	}
	return nil
}

func (r *Repository) UpdateAIProviderModelForProfile(ctx context.Context, profileID, provider, model, checkedAPIKey string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	provider = strings.ToLower(strings.TrimSpace(provider))
	model, err = normalizeAIModel(provider, model)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin AI model update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := lockProfileForAIIntegration(ctx, tx, uid); err != nil {
		return err
	}
	var encrypted []byte
	err = tx.QueryRow(ctx, `
		select api_key_enc from public.profile_ai_integrations
		where profile_id = $1 and provider = $2
		for update
	`, uid, provider).Scan(&encrypted)
	if database.IsNoRows(err) {
		return errAIProviderNotConfigured
	}
	if err != nil {
		return fmt.Errorf("read AI integration before model update: %w", err)
	}
	currentKey, err := crypto.DecryptSecret(encrypted)
	if err != nil {
		return err
	}
	if subtle.ConstantTimeCompare([]byte(currentKey), []byte(checkedAPIKey)) != 1 {
		return errAIProviderChanged
	}
	_, err = tx.Exec(ctx, `
		update public.profile_ai_integrations
		set model = $3, updated_at = now()
		where profile_id = $1 and provider = $2
	`, uid, provider, model)
	if err != nil {
		return fmt.Errorf("update AI model: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit AI model update: %w", err)
	}
	return nil
}

func (r *Repository) DeleteAIProviderForProfile(ctx context.Context, profileID, provider string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	provider = strings.ToLower(strings.TrimSpace(provider))
	if _, ok := aikit.AIProviderByID(provider); !ok {
		return fmt.Errorf("unsupported AI provider")
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin AI integration delete: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := lockProfileForAIIntegration(ctx, tx, uid); err != nil {
		return err
	}
	var deletedActive bool
	err = tx.QueryRow(ctx, `
		delete from public.profile_ai_integrations
		where profile_id = $1 and provider = $2
		returning active
	`, uid, provider).Scan(&deletedActive)
	if err != nil && !database.IsNoRows(err) {
		return fmt.Errorf("delete AI integration: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		delete from public.profile_ai_feature_routes
		where profile_id = $1 and provider = $2
	`, uid, provider); err != nil {
		return fmt.Errorf("delete AI feature routes: %w", err)
	}
	if provider == "openai" {
		if _, err := tx.Exec(ctx, `
			update public.profiles set openai_api_key_enc = null where id = $1
		`, uid); err != nil {
			return fmt.Errorf("clear legacy OpenAI integration: %w", err)
		}
	}
	if deletedActive {
		if _, err := tx.Exec(ctx, `
			update public.profile_ai_integrations
			set active = true, updated_at = now()
			where profile_id = $1 and provider = (
				select provider from public.profile_ai_integrations
				where profile_id = $1
				order by updated_at desc, provider
				limit 1
			)
		`, uid); err != nil {
			return fmt.Errorf("promote remaining AI integration: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit AI integration delete: %w", err)
	}
	return nil
}

func isValidAIFeature(feature string) bool {
	switch strings.ToLower(strings.TrimSpace(feature)) {
	case "resume", "writing", "apply":
		return true
	default:
		return false
	}
}
