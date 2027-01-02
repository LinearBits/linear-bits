package profile

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
)

var errStorageIntegrationNotConfigured = errors.New("storage provider is not configured")
var errStorageCredentialChanged = errors.New("storage credential changed concurrently")

type StorageProviderDefinition struct {
	ID          string `json:"id"`
	Label       string `json:"label"`
	AuthKind    string `json:"authKind"`
	Description string `json:"description"`
	Available   bool   `json:"available"`
}

var storageProviderDefinitions = []StorageProviderDefinition{
	{ID: "google_drive", Label: "Google Drive", AuthKind: "oauth", Description: "Save exports to files created by LinearBits in Google Drive."},
	{ID: "onedrive", Label: "Microsoft OneDrive", AuthKind: "oauth", Description: "Save exports to the OneDrive app folder when the preview scope is enabled."},
	{ID: "dropbox", Label: "Dropbox", AuthKind: "oauth", Description: "Save exports to an administrator-confirmed Dropbox app folder."},
	{ID: "s3", Label: "S3-compatible", AuthKind: "s3", Description: "Save exports to an HTTPS S3-compatible bucket using your credentials."},
}

func StorageProviderCatalog() []StorageProviderDefinition {
	out := make([]StorageProviderDefinition, len(storageProviderDefinitions))
	secretsAvailable := sharedcrypto.SecretsEncryptionConfigured()
	for index, definition := range storageProviderDefinitions {
		definition.Available = secretsAvailable && (definition.ID == "s3" || storageOAuthConfigAvailable(definition.ID))
		out[index] = definition
	}
	return out
}

func StorageProviderByID(id string) (StorageProviderDefinition, bool) {
	id = strings.ToLower(strings.TrimSpace(id))
	for _, definition := range StorageProviderCatalog() {
		if definition.ID == id {
			return definition, true
		}
	}
	return StorageProviderDefinition{}, false
}

type StorageIntegrationStatus struct {
	Provider       string          `json:"provider"`
	Configured     bool            `json:"configured"`
	AuthKind       string          `json:"authKind"`
	Hint           string          `json:"hint,omitempty"`
	AccountLabel   string          `json:"accountLabel,omitempty"`
	Config         json.RawMessage `json:"config,omitempty"`
	Scopes         []string        `json:"scopes,omitempty"`
	TokenExpiresAt *time.Time      `json:"tokenExpiresAt,omitempty"`
	Active         bool            `json:"active"`
	UpdatedAt      time.Time       `json:"updatedAt,omitempty"`
}

type storedStorageIntegration struct {
	Provider       string
	AuthKind       string
	CredentialsEnc []byte
	Hint           string
	AccountLabel   string
	Config         json.RawMessage
	Scopes         []string
	TokenExpiresAt *time.Time
	Active         bool
}

type storageOAuthState struct {
	ProfileID   string
	Provider    string
	VerifierEnc []byte
	Activate    bool
	ExpiresAt   time.Time
}

func storageDefinitionAuthKind(provider string) (string, error) {
	definition, ok := StorageProviderByID(provider)
	if !ok {
		return "", fmt.Errorf("unsupported storage provider")
	}
	return definition.AuthKind, nil
}

func (r *Repository) ListStorageIntegrations(ctx context.Context, profileID string) ([]StorageIntegrationStatus, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		select provider, auth_kind, secret_hint, account_label, config, scopes,
		       token_expires_at, active, updated_at
		from identity.profile_storage_integrations
		where profile_id = $1
		order by provider
	`, uid)
	if err != nil {
		return nil, fmt.Errorf("list storage integrations: %w", err)
	}
	defer rows.Close()
	var out []StorageIntegrationStatus
	for rows.Next() {
		var status StorageIntegrationStatus
		var config []byte
		var expires pgtype.Timestamptz
		if err := rows.Scan(
			&status.Provider,
			&status.AuthKind,
			&status.Hint,
			&status.AccountLabel,
			&config,
			&status.Scopes,
			&expires,
			&status.Active,
			&status.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan storage integration: %w", err)
		}
		status.Configured = true
		if len(config) > 0 && string(config) != "{}" {
			status.Config = append(json.RawMessage(nil), config...)
		}
		if expires.Valid {
			value := expires.Time
			status.TokenExpiresAt = &value
		}
		out = append(out, status)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list storage integrations: %w", err)
	}
	return out, nil
}

func (r *Repository) GetStorageIntegration(ctx context.Context, profileID, provider string) (storedStorageIntegration, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return storedStorageIntegration{}, false, err
	}
	provider = strings.ToLower(strings.TrimSpace(provider))
	if _, ok := StorageProviderByID(provider); !ok {
		return storedStorageIntegration{}, false, fmt.Errorf("unsupported storage provider")
	}
	var integration storedStorageIntegration
	var config []byte
	var expires pgtype.Timestamptz
	err = r.db.Pool().QueryRow(ctx, `
		select provider, auth_kind, credentials_enc, secret_hint, account_label,
		       config, scopes, token_expires_at, active
		from identity.profile_storage_integrations
		where profile_id = $1 and provider = $2
	`, uid, provider).Scan(
		&integration.Provider,
		&integration.AuthKind,
		&integration.CredentialsEnc,
		&integration.Hint,
		&integration.AccountLabel,
		&config,
		&integration.Scopes,
		&expires,
		&integration.Active,
	)
	if database.IsNoRows(err) {
		return storedStorageIntegration{}, false, nil
	}
	if err != nil {
		return storedStorageIntegration{}, false, fmt.Errorf("get storage integration: %w", err)
	}
	integration.Config = append(json.RawMessage(nil), config...)
	if expires.Valid {
		value := expires.Time
		integration.TokenExpiresAt = &value
	}
	return integration, true, nil
}

func (r *Repository) SaveStorageIntegration(ctx context.Context, profileID string, integration storedStorageIntegration, activate bool) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	integration.Provider = strings.ToLower(strings.TrimSpace(integration.Provider))
	authKind, err := storageDefinitionAuthKind(integration.Provider)
	if err != nil {
		return err
	}
	if integration.AuthKind != authKind || len(integration.CredentialsEnc) == 0 {
		return fmt.Errorf("invalid storage integration")
	}
	config := integration.Config
	if len(config) == 0 {
		config = json.RawMessage(`{}`)
	}
	scopes := integration.Scopes
	if scopes == nil {
		scopes = []string{}
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin storage integration update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var locked bool
	if err := tx.QueryRow(ctx, `select true from identity.users where id = $1 for update`, uid).Scan(&locked); err != nil {
		return fmt.Errorf("lock storage integration profile: %w", err)
	}
	var hasActive bool
	if err := tx.QueryRow(ctx, `
		select exists(select 1 from identity.profile_storage_integrations where profile_id = $1 and active)
	`, uid).Scan(&hasActive); err != nil {
		return fmt.Errorf("check active storage integration: %w", err)
	}
	activate = activate || !hasActive
	if activate {
		if _, err := tx.Exec(ctx, `
			update identity.profile_storage_integrations set active = false, updated_at = now()
			where profile_id = $1 and active
		`, uid); err != nil {
			return fmt.Errorf("clear active storage integration: %w", err)
		}
	}
	if _, err := tx.Exec(ctx, `
		insert into identity.profile_storage_integrations (
			profile_id, provider, auth_kind, credentials_enc, secret_hint, account_label,
			config, scopes, token_expires_at, active
		) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		on conflict (profile_id, provider) do update set
			auth_kind = excluded.auth_kind,
			credentials_enc = excluded.credentials_enc,
			secret_hint = excluded.secret_hint,
			account_label = excluded.account_label,
			config = excluded.config,
			scopes = excluded.scopes,
			token_expires_at = excluded.token_expires_at,
			active = case when excluded.active then true else identity.profile_storage_integrations.active end,
			updated_at = now()
	`, uid, integration.Provider, integration.AuthKind, integration.CredentialsEnc, integration.Hint,
		integration.AccountLabel, config, scopes, integration.TokenExpiresAt, activate); err != nil {
		return fmt.Errorf("save storage integration: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit storage integration update: %w", err)
	}
	return nil
}

func (r *Repository) SaveActiveStorageIntegration(ctx context.Context, profileID, provider string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	provider = strings.ToLower(strings.TrimSpace(provider))
	if _, ok := StorageProviderByID(provider); !ok {
		return fmt.Errorf("unsupported storage provider")
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin storage runtime update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var locked bool
	if err := tx.QueryRow(ctx, `select true from identity.users where id = $1 for update`, uid).Scan(&locked); err != nil {
		return fmt.Errorf("lock storage runtime profile: %w", err)
	}
	var exists bool
	if err := tx.QueryRow(ctx, `
		select exists(select 1 from identity.profile_storage_integrations where profile_id = $1 and provider = $2)
	`, uid, provider).Scan(&exists); err != nil {
		return fmt.Errorf("check storage integration: %w", err)
	}
	if !exists {
		return errStorageIntegrationNotConfigured
	}
	// Two statements: profile_storage_integrations_one_active is checked row
	// by row, so one UPDATE that turns the new row on before it reaches the old
	// one fails with a unique violation.
	if _, err := tx.Exec(ctx, `
		update identity.profile_storage_integrations
		set active = false
		where profile_id = $1 and active and provider <> $2
	`, uid, provider); err != nil {
		return fmt.Errorf("clear prior storage integration: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		update identity.profile_storage_integrations
		set active = true, updated_at = now()
		where profile_id = $1 and provider = $2
	`, uid, provider); err != nil {
		return fmt.Errorf("select active storage integration: %w", err)
	}
	return tx.Commit(ctx)
}

func (r *Repository) SaveStorageOAuthState(ctx context.Context, stateHash []byte, state storageOAuthState) error {
	uid, err := database.ParseUUID(state.ProfileID)
	if err != nil {
		return err
	}
	if len(stateHash) != 32 || len(state.VerifierEnc) == 0 {
		return fmt.Errorf("invalid OAuth state")
	}
	if _, err := r.db.Pool().Exec(ctx, `delete from identity.profile_storage_oauth_states where expires_at <= now()`); err != nil {
		return fmt.Errorf("prune storage OAuth state: %w", err)
	}
	_, err = r.db.Pool().Exec(ctx, `
		insert into identity.profile_storage_oauth_states (
			state_hash, profile_id, provider, verifier_enc, activate, expires_at
		) values ($1, $2, $3, $4, $5, $6)
	`, stateHash, uid, state.Provider, state.VerifierEnc, state.Activate, state.ExpiresAt)
	if err != nil {
		return fmt.Errorf("save storage OAuth state: %w", err)
	}
	return nil
}

func (r *Repository) ConsumeStorageOAuthState(ctx context.Context, stateHash []byte, provider, profileID string) (storageOAuthState, bool, error) {
	profileUID, err := database.ParseUUID(profileID)
	if err != nil {
		return storageOAuthState{}, false, err
	}
	var state storageOAuthState
	var uid pgtype.UUID
	err = r.db.Pool().QueryRow(ctx, `
		delete from identity.profile_storage_oauth_states
		where state_hash = $1 and provider = $2 and profile_id = $3 and expires_at > now()
		returning profile_id, provider, verifier_enc, activate, expires_at
	`, stateHash, provider, profileUID).Scan(&uid, &state.Provider, &state.VerifierEnc, &state.Activate, &state.ExpiresAt)
	if database.IsNoRows(err) {
		return storageOAuthState{}, false, nil
	}
	if err != nil {
		return storageOAuthState{}, false, fmt.Errorf("consume storage OAuth state: %w", err)
	}
	state.ProfileID = uid.String()
	return state, true, nil
}
