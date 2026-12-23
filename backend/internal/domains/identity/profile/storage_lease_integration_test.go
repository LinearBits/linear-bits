//go:build integration

package profile

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestStorageOperationLeaseClaimFinalizeAndConflict(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	poolOne, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer poolOne.Close()
	poolTwo, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer poolTwo.Close()
	if err := database.Migrate(ctx, poolOne); err != nil {
		t.Fatal(err)
	}
	repoOne := NewRepository(database.NewDB(poolOne), testPrivacyPlan(t))
	repoTwo := NewRepository(database.NewDB(poolTwo), testPrivacyPlan(t))
	guest, err := repoOne.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = poolOne.Exec(context.Background(), `delete from public.profiles where id = $1`, guest.ProfileID)
	}()
	if err := repoOne.SaveStorageIntegration(ctx, guest.ProfileID, storedStorageIntegration{
		Provider: "google_drive", AuthKind: "oauth", CredentialsEnc: []byte("old-ciphertext"),
	}, true); err != nil {
		t.Fatal(err)
	}

	type claimResult struct {
		repo  *Repository
		token string
		err   error
	}
	start := make(chan struct{})
	results := make(chan claimResult, 2)
	var wait sync.WaitGroup
	for _, repo := range []*Repository{repoOne, repoTwo} {
		wait.Add(1)
		go func(candidate *Repository) {
			defer wait.Done()
			<-start
			token, claimErr := candidate.claimStorageOperation(ctx, guest.ProfileID, "google_drive", "refresh")
			results <- claimResult{repo: candidate, token: token, err: claimErr}
		}(repo)
	}
	close(start)
	wait.Wait()
	close(results)
	var winner claimResult
	conflicts := 0
	for result := range results {
		if result.err == nil {
			if winner.token != "" {
				t.Fatal("more than one caller claimed the live lease")
			}
			winner = result
			continue
		}
		if !errors.Is(result.err, ErrStorageUploadConflict) {
			t.Fatalf("unexpected claim error: %v", result.err)
		}
		conflicts++
	}
	if winner.token == "" || conflicts != 1 {
		t.Fatalf("winner=%q conflicts=%d", winner.token, conflicts)
	}
	if _, err := poolOne.Exec(ctx, `
		update public.profile_storage_operations
		set expires_at = now() - interval '1 second'
		where profile_id = $1 and provider = 'google_drive'
	`, guest.ProfileID); err != nil {
		t.Fatal(err)
	}
	takeoverRepo := repoOne
	if winner.repo == repoOne {
		takeoverRepo = repoTwo
	}
	takeoverToken, err := takeoverRepo.claimStorageOperation(ctx, guest.ProfileID, "google_drive", "refresh")
	if err != nil {
		t.Fatal(err)
	}
	defer takeoverRepo.releaseStorageOperation(ctx, guest.ProfileID, "google_drive", takeoverToken)
	expiresAt := time.Now().UTC().Add(time.Hour)
	if err := winner.repo.updateStorageCredentialWithLease(ctx, guest.ProfileID, "google_drive", winner.token, []byte("old-ciphertext"), []byte("stale-ciphertext"), &expiresAt); !errors.Is(err, ErrStorageUploadConflict) {
		t.Fatalf("expired claimant finalize err=%v", err)
	}
	if err := takeoverRepo.updateStorageCredentialWithLease(ctx, guest.ProfileID, "google_drive", takeoverToken, []byte("old-ciphertext"), []byte("winner-ciphertext"), &expiresAt); err != nil {
		t.Fatal(err)
	}
	integration, configured, err := takeoverRepo.GetStorageIntegration(ctx, guest.ProfileID, "google_drive")
	if err != nil || !configured || string(integration.CredentialsEnc) != "winner-ciphertext" {
		t.Fatalf("configured=%v ciphertext=%q err=%v", configured, integration.CredentialsEnc, err)
	}
	if err := repoOne.DeleteStorageIntegrationSecure(ctx, guest.ProfileID, "google_drive"); !errors.Is(err, ErrStorageUploadConflict) {
		t.Fatalf("delete conflict err=%v", err)
	}
	if _, _, err := repoTwo.ReplaceStorageOAuthIntegration(ctx, guest.ProfileID, storedStorageIntegration{
		Provider: "google_drive", AuthKind: "oauth", CredentialsEnc: []byte("replacement"),
	}, false); !errors.Is(err, ErrStorageUploadConflict) {
		t.Fatalf("replace conflict err=%v", err)
	}
}

// A credential this deploy can no longer decrypt (a retired encryption key)
// used to fail every delete, so the integration could never be disconnected.
// Deleting is what the member asked for: the row goes, without the remote
// revocation that would need the secret.
func TestDeleteStorageIntegrationRemovesAnUndecryptableCredential(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool), testPrivacyPlan(t))
	guest, err := repo.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, guest.ProfileID)
	}()
	t.Setenv("SECRETS_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", "")
	sealed, err := encryptJSONSecret(oauthCredentialPayload{RefreshToken: "refresh"},
		storageCredentialScope(guest.ProfileID, "google_drive"))
	if err != nil {
		t.Fatal(err)
	}
	if err := repo.SaveStorageIntegration(ctx, guest.ProfileID, storedStorageIntegration{
		Provider: "google_drive", AuthKind: "oauth", CredentialsEnc: sealed,
	}, true); err != nil {
		t.Fatal(err)
	}

	// No key at all is a configuration outage, not a lost credential: the row
	// stays, so the grant can still be revoked once the key is back.
	t.Setenv("SECRETS_ENCRYPTION_KEY", "")
	if err := repo.DeleteStorageIntegrationSecure(ctx, guest.ProfileID, "google_drive"); !IsSecretsEncryptionUnavailable(err) {
		t.Fatalf("delete without a key err = %v, want secret encryption unavailable", err)
	}
	if _, configured, err := repo.GetStorageIntegration(ctx, guest.ProfileID, "google_drive"); err != nil || !configured {
		t.Fatalf("without a key configured=%v err=%v, want the row kept", configured, err)
	}

	// The key it was sealed under is retired (rotated away, not kept as previous).
	t.Setenv("SECRETS_ENCRYPTION_KEY", "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=")
	if err := repo.DeleteStorageIntegrationSecure(ctx, guest.ProfileID, "google_drive"); err != nil {
		t.Fatalf("delete err = %v, want the row deleted", err)
	}
	if _, configured, err := repo.GetStorageIntegration(ctx, guest.ProfileID, "google_drive"); err != nil || configured {
		t.Fatalf("after delete configured=%v err=%v, want the integration gone", configured, err)
	}
}

// One UPDATE that set active = (provider = $2) across the profile's rows hit
// profile_storage_integrations_one_active whenever it reached the new row
// before the old one, so switching back and forth failed one way.
func TestSaveActiveStorageIntegrationSwitchesBothWays(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool), testPrivacyPlan(t))
	guest, err := repo.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, guest.ProfileID)
	}()
	for _, provider := range []string{"google_drive", "dropbox"} {
		if err := repo.SaveStorageIntegration(ctx, guest.ProfileID, storedStorageIntegration{
			Provider: provider, AuthKind: "oauth", CredentialsEnc: []byte("ciphertext"),
		}, true); err != nil {
			t.Fatal(err)
		}
	}
	for _, provider := range []string{"google_drive", "dropbox", "google_drive", "dropbox"} {
		if err := repo.SaveActiveStorageIntegration(ctx, guest.ProfileID, provider); err != nil {
			t.Fatalf("switch to %s: %v", provider, err)
		}
		var active []string
		rows, err := pool.Query(ctx, `select provider from public.profile_storage_integrations where profile_id = $1 and active`, guest.ProfileID)
		if err != nil {
			t.Fatal(err)
		}
		for rows.Next() {
			var p string
			if err := rows.Scan(&p); err != nil {
				t.Fatal(err)
			}
			active = append(active, p)
		}
		rows.Close()
		if len(active) != 1 || active[0] != provider {
			t.Fatalf("after switching to %s active = %v", provider, active)
		}
	}
}

// Reconnecting replaces a credential sealed under a retired key. Refusing to
// read the old one failed every reconnect, and the callback then revoked the
// fresh grant.
func TestReplaceStorageOAuthIntegrationOverAnUndecryptableCredential(t *testing.T) {
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool), testPrivacyPlan(t))
	guest, err := repo.CreateGuest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, guest.ProfileID)
	}()
	scope := storageCredentialScope(guest.ProfileID, "google_drive")
	t.Setenv("SECRETS_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", "")
	old, err := encryptJSONSecret(oauthCredentialPayload{RefreshToken: "old-refresh"}, scope)
	if err != nil {
		t.Fatal(err)
	}
	if err := repo.SaveStorageIntegration(ctx, guest.ProfileID, storedStorageIntegration{
		Provider: "google_drive", AuthKind: "oauth", CredentialsEnc: old,
	}, true); err != nil {
		t.Fatal(err)
	}

	t.Setenv("SECRETS_ENCRYPTION_KEY", "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=")
	fresh, err := encryptJSONSecret(oauthCredentialPayload{RefreshToken: "new-refresh"}, scope)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.ReplaceStorageOAuthIntegration(ctx, guest.ProfileID, storedStorageIntegration{
		Provider: "google_drive", AuthKind: "oauth", CredentialsEnc: fresh,
	}, true); err != nil {
		t.Fatalf("reconnect err = %v, want the new credential saved", err)
	}
	stored, configured, err := repo.GetStorageIntegration(ctx, guest.ProfileID, "google_drive")
	if err != nil || !configured || string(stored.CredentialsEnc) != string(fresh) {
		t.Fatalf("configured=%v err=%v, want the reconnected credential stored", configured, err)
	}
}
