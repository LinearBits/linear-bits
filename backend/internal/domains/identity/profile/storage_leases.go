package profile

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
)

func (r *Repository) GetActiveStorageIntegration(ctx context.Context, profileID string) (storedStorageIntegration, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return storedStorageIntegration{}, false, err
	}
	var integration storedStorageIntegration
	var config []byte
	var expires pgtype.Timestamptz
	err = r.db.Pool().QueryRow(ctx, `
		select provider, auth_kind, credentials_enc, secret_hint, account_label,
		       config, scopes, token_expires_at, active
		from identity.profile_storage_integrations
		where profile_id = $1 and active
	`, uid).Scan(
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
		return storedStorageIntegration{}, false, fmt.Errorf("get active storage integration: %w", err)
	}
	integration.Config = append(json.RawMessage(nil), config...)
	if expires.Valid {
		value := expires.Time
		integration.TokenExpiresAt = &value
	}
	return integration, true, nil
}

type storageCredentialOperation struct {
	token chan struct{}
	refs  int
}

var storageCredentialOperations = struct {
	sync.Mutex
	entries map[string]*storageCredentialOperation
}{entries: make(map[string]*storageCredentialOperation)}

func acquireStorageCredentialOperation(ctx context.Context, profileID, provider string) (func(), error) {
	key := profileID + "\x00" + strings.ToLower(strings.TrimSpace(provider))
	storageCredentialOperations.Lock()
	entry := storageCredentialOperations.entries[key]
	if entry == nil {
		entry = &storageCredentialOperation{token: make(chan struct{}, 1)}
		entry.token <- struct{}{}
		storageCredentialOperations.entries[key] = entry
	}
	entry.refs++
	storageCredentialOperations.Unlock()
	select {
	case <-entry.token:
		return func() {
			entry.token <- struct{}{}
			storageCredentialOperations.Lock()
			entry.refs--
			if entry.refs == 0 {
				delete(storageCredentialOperations.entries, key)
			}
			storageCredentialOperations.Unlock()
		}, nil
	case <-ctx.Done():
		storageCredentialOperations.Lock()
		entry.refs--
		if entry.refs == 0 {
			delete(storageCredentialOperations.entries, key)
		}
		storageCredentialOperations.Unlock()
		return nil, ctx.Err()
	}
}

func (r *Repository) claimStorageOperation(ctx context.Context, profileID, provider, kind string) (string, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", err
	}
	provider = strings.ToLower(strings.TrimSpace(provider))
	if _, supported := StorageProviderByID(provider); !supported {
		return "", ErrStorageProviderUnavailable
	}
	switch kind {
	case "refresh", "replace", "delete":
	default:
		return "", errors.New("invalid storage operation")
	}
	token, err := randomURLToken(18)
	if err != nil {
		return "", err
	}
	return claimStorageOperationWithQueryer(ctx, r.db.Pool(), uid, provider, kind, token)
}

type storageOperationQueryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

type storageOperationFinalizer interface {
	storageOperationQueryer
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

func claimStorageOperationWithQueryer(ctx context.Context, queryer storageOperationQueryer, uid pgtype.UUID, provider, kind, token string) (string, error) {
	var claimed string
	err := queryer.QueryRow(ctx, `
		insert into identity.profile_storage_operations as current_operation (
			profile_id, provider, lease_token, operation_kind, expires_at
		) values ($1, $2, $3, $4, now() + make_interval(secs => $5))
		on conflict (profile_id, provider) do update set
			lease_token = excluded.lease_token,
			operation_kind = excluded.operation_kind,
			expires_at = excluded.expires_at,
			updated_at = now()
		where current_operation.expires_at <= now()
		returning lease_token
	`, uid, provider, token, kind, int(storageOperationLeaseTTL/time.Second)).Scan(&claimed)
	if database.IsNoRows(err) {
		return "", ErrStorageUploadConflict
	}
	if err != nil {
		return "", fmt.Errorf("claim storage operation: %w", err)
	}
	if claimed != token {
		return "", ErrStorageUploadConflict
	}
	return token, nil
}

func (r *Repository) releaseStorageOperation(ctx context.Context, profileID, provider, token string) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return
	}
	releaseCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	_, _ = r.db.Pool().Exec(releaseCtx, `
		delete from identity.profile_storage_operations
		where profile_id = $1 and provider = $2 and lease_token = $3
	`, uid, strings.ToLower(strings.TrimSpace(provider)), token)
}

func verifyStorageOperationLease(ctx context.Context, tx storageOperationQueryer, uid pgtype.UUID, provider, token string) error {
	var valid bool
	err := tx.QueryRow(ctx, `
		select lease_token = $3 and expires_at > now()
		from identity.profile_storage_operations
		where profile_id = $1 and provider = $2
		for update
	`, uid, provider, token).Scan(&valid)
	if database.IsNoRows(err) || (err == nil && !valid) {
		return ErrStorageUploadConflict
	}
	if err != nil {
		return fmt.Errorf("verify storage operation lease: %w", err)
	}
	return nil
}

func (r *Repository) setStorageIntegrationWithLease(ctx context.Context, profileID string, integration storedStorageIntegration, activate bool, leaseToken string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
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
		return fmt.Errorf("begin leased storage replacement: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var locked bool
	if err := tx.QueryRow(ctx, `select true from identity.users where id = $1 for update`, uid).Scan(&locked); err != nil {
		return fmt.Errorf("lock leased storage profile: %w", err)
	}
	if err := verifyStorageOperationLease(ctx, tx, uid, integration.Provider, leaseToken); err != nil {
		return err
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
		return fmt.Errorf("replace storage integration: %w", err)
	}
	return tx.Commit(ctx)
}

func (r *Repository) updateStorageCredentialWithLease(ctx context.Context, profileID, provider, leaseToken string, expectedEncrypted, encrypted []byte, expiresAt *time.Time) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin leased storage refresh: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := finalizeStorageCredentialLease(ctx, tx, uid, provider, leaseToken, expectedEncrypted, encrypted, expiresAt); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func finalizeStorageCredentialLease(ctx context.Context, tx storageOperationFinalizer, uid pgtype.UUID, provider, leaseToken string, expectedEncrypted, encrypted []byte, expiresAt *time.Time) error {
	if err := verifyStorageOperationLease(ctx, tx, uid, provider, leaseToken); err != nil {
		return err
	}
	command, err := tx.Exec(ctx, `
		update identity.profile_storage_integrations
		set credentials_enc = $4, token_expires_at = $5, updated_at = now()
		where profile_id = $1 and provider = $2 and credentials_enc = $3
	`, uid, provider, expectedEncrypted, encrypted, expiresAt)
	if err != nil {
		return fmt.Errorf("persist refreshed storage credential: %w", err)
	}
	if command.RowsAffected() == 0 {
		return errStorageCredentialChanged
	}
	return nil
}

func (r *Repository) deleteStorageIntegrationWithLease(ctx context.Context, profileID, provider, leaseToken string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin leased storage delete: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := verifyStorageOperationLease(ctx, tx, uid, provider, leaseToken); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		delete from identity.profile_storage_integrations
		where profile_id = $1 and provider = $2
	`, uid, provider); err != nil {
		return fmt.Errorf("delete storage integration: %w", err)
	}
	return tx.Commit(ctx)
}

// ReplaceStorageOAuthIntegration serializes reconnect with refresh and delete,
// but never holds a database connection during provider I/O.
func (r *Repository) ReplaceStorageOAuthIntegration(ctx context.Context, profileID string, integration storedStorageIntegration, activate bool) (oauthCredentialPayload, bool, error) {
	integration.Provider = strings.ToLower(strings.TrimSpace(integration.Provider))
	definition, supported := StorageProviderByID(integration.Provider)
	if !supported || definition.AuthKind != "oauth" || integration.AuthKind != "oauth" || len(integration.CredentialsEnc) == 0 {
		return oauthCredentialPayload{}, false, errors.New("invalid storage integration")
	}
	release, err := acquireStorageCredentialOperation(ctx, profileID, integration.Provider)
	if err != nil {
		return oauthCredentialPayload{}, false, err
	}
	defer release()
	leaseToken, err := r.claimStorageOperation(ctx, profileID, integration.Provider, "replace")
	if err != nil {
		return oauthCredentialPayload{}, false, err
	}
	defer r.releaseStorageOperation(ctx, profileID, integration.Provider, leaseToken)
	var replacement oauthCredentialPayload
	if decryptJSONSecret(integration.CredentialsEnc, storageCredentialScope(profileID, integration.Provider), &replacement) != nil {
		return oauthCredentialPayload{}, false, errors.New("stored storage credential invalid")
	}
	previousIntegration, hadPrevious, err := r.GetStorageIntegration(ctx, profileID, integration.Provider)
	if err != nil {
		return oauthCredentialPayload{}, false, err
	}
	// The previous credential is only read to revoke its grant. One sealed
	// under a retired key is what reconnecting replaces; refusing it left the
	// account unable to reconnect.
	var previous oauthCredentialPayload
	if hadPrevious && decryptJSONSecret(previousIntegration.CredentialsEnc, storageCredentialScope(profileID, integration.Provider), &previous) != nil {
		hadPrevious = false
	}
	if err := r.setStorageIntegrationWithLease(ctx, profileID, integration, activate, leaseToken); err != nil {
		return oauthCredentialPayload{}, false, err
	}
	// Dropbox revokes an individual prior token grant. Google reconnect only
	// replaces local ciphertext because revoking the old token can invalidate
	// the newly saved grant for the same app/user; Microsoft has no per-token API.
	if integration.Provider == "dropbox" && hadPrevious && !sameStorageOAuthGrant(previous, replacement) {
		_ = revokeStorageOAuthToken(ctx, integration.Provider, previous)
	}
	return oauthCredentialPayload{}, false, nil
}

func (r *Repository) ReplaceStorageIntegrationSecure(ctx context.Context, profileID string, integration storedStorageIntegration, activate bool) error {
	integration.Provider = strings.ToLower(strings.TrimSpace(integration.Provider))
	definition, supported := StorageProviderByID(integration.Provider)
	if !supported || definition.AuthKind != integration.AuthKind || integration.AuthKind != "s3" || len(integration.CredentialsEnc) == 0 {
		return errors.New("invalid storage integration")
	}
	release, err := acquireStorageCredentialOperation(ctx, profileID, integration.Provider)
	if err != nil {
		return err
	}
	defer release()
	leaseToken, err := r.claimStorageOperation(ctx, profileID, integration.Provider, "replace")
	if err != nil {
		return err
	}
	defer r.releaseStorageOperation(ctx, profileID, integration.Provider, leaseToken)
	return r.setStorageIntegrationWithLease(ctx, profileID, integration, activate, leaseToken)
}

// RefreshStorageOAuthCredential reloads under a DB-visible lease and performs
// provider I/O without holding a database connection, then persists through CAS.
func (r *Repository) RefreshStorageOAuthCredential(ctx context.Context, profileID, provider string, force bool) (storedStorageIntegration, oauthCredentialPayload, error) {
	provider = strings.ToLower(strings.TrimSpace(provider))
	definition, supported := StorageProviderByID(provider)
	if !supported || definition.AuthKind != "oauth" {
		return storedStorageIntegration{}, oauthCredentialPayload{}, ErrStorageProviderUnavailable
	}
	config, available := storageOAuthConfig(provider)
	if !available {
		return storedStorageIntegration{}, oauthCredentialPayload{}, ErrStorageProviderUnavailable
	}
	release, err := acquireStorageCredentialOperation(ctx, profileID, provider)
	if err != nil {
		return storedStorageIntegration{}, oauthCredentialPayload{}, err
	}
	defer release()
	leaseToken, err := r.claimStorageOperation(ctx, profileID, provider, "refresh")
	if err != nil {
		return storedStorageIntegration{}, oauthCredentialPayload{}, err
	}
	defer r.releaseStorageOperation(ctx, profileID, provider, leaseToken)
	integration, configured, err := r.GetStorageIntegration(ctx, profileID, provider)
	if err != nil {
		return storedStorageIntegration{}, oauthCredentialPayload{}, err
	}
	if !configured {
		return storedStorageIntegration{}, oauthCredentialPayload{}, ErrStorageNotConfigured
	}
	var credential oauthCredentialPayload
	if integration.AuthKind != "oauth" || decryptJSONSecret(integration.CredentialsEnc, storageCredentialScope(profileID, provider), &credential) != nil {
		return storedStorageIntegration{}, oauthCredentialPayload{}, errors.New("stored storage credential invalid")
	}
	expiresAt := credential.ExpiresAt
	if expiresAt.IsZero() && integration.TokenExpiresAt != nil {
		expiresAt = *integration.TokenExpiresAt
	}
	if !force && (expiresAt.IsZero() || !expiresAt.Before(time.Now().UTC().Add(time.Minute))) {
		return integration, credential, nil
	}
	refreshed, err := refreshStorageOAuthToken(ctx, config, credential)
	if err != nil {
		switch {
		case errors.Is(err, context.Canceled), errors.Is(err, context.DeadlineExceeded):
			return storedStorageIntegration{}, oauthCredentialPayload{}, err
		case errors.Is(err, ErrStorageAuthorizationRequired):
			return storedStorageIntegration{}, oauthCredentialPayload{}, ErrStorageAuthorizationRequired
		default:
			return storedStorageIntegration{}, oauthCredentialPayload{}, ErrStorageProviderUnavailable
		}
	}
	encrypted, err := encryptJSONSecret(refreshed, storageCredentialScope(profileID, provider))
	if err != nil {
		return storedStorageIntegration{}, oauthCredentialPayload{}, err
	}
	if err := r.updateStorageCredentialWithLease(ctx, profileID, provider, leaseToken, integration.CredentialsEnc, encrypted, &refreshed.ExpiresAt); err != nil {
		return storedStorageIntegration{}, oauthCredentialPayload{}, err
	}
	integration.CredentialsEnc = encrypted
	integration.TokenExpiresAt = &refreshed.ExpiresAt
	return integration, refreshed, nil
}

// DeleteStorageIntegrationSecure prevents delete from racing a refresh. OAuth
// rows are retained when revocation fails so a live grant is never orphaned.
// A credential that no longer decrypts (sealed under a retired encryption key)
// cannot be revoked by anyone, so its row is deleted without that step:
// otherwise the integration could never be disconnected. With no key
// configured at all nothing is decided: the delete fails until the key is back.
func (r *Repository) DeleteStorageIntegrationSecure(ctx context.Context, profileID, provider string) error {
	provider = strings.ToLower(strings.TrimSpace(provider))
	release, err := acquireStorageCredentialOperation(ctx, profileID, provider)
	if err != nil {
		return err
	}
	defer release()
	leaseToken, err := r.claimStorageOperation(ctx, profileID, provider, "delete")
	if err != nil {
		return err
	}
	defer r.releaseStorageOperation(ctx, profileID, provider, leaseToken)
	integration, configured, err := r.GetStorageIntegration(ctx, profileID, provider)
	if err != nil {
		return err
	}
	if configured && integration.AuthKind == "oauth" {
		if !sharedcrypto.SecretsEncryptionConfigured() {
			return errSecretsEncryptionUnavailable
		}
		var credential oauthCredentialPayload
		if err := decryptJSONSecret(integration.CredentialsEnc, storageCredentialScope(profileID, provider), &credential); err != nil {
			slog.WarnContext(ctx, "profile: storage credential no longer decrypts; deleting without remote revocation",
				"profile", profileID, "provider", provider, "error", err)
		} else if err := revokeStorageOAuthToken(ctx, provider, credential); err != nil {
			return fmt.Errorf("%w: remote authorization could not be revoked", ErrStorageProviderUnavailable)
		}
	}
	return r.deleteStorageIntegrationWithLease(ctx, profileID, provider, leaseToken)
}
