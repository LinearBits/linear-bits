//go:build integration

package secretrekey

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app/privacyplan"
	profilepkg "github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	appdatabase "github.com/LinearBits/linear-bits/internal/platform/database"
	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
	jobs "github.com/LinearBits/linear-bits/shared/jobcontract"
)

func TestMigratedPostgresProfileFirstLockOrder(t *testing.T) {
	ctx, pool := openMigratedRekeyDatabase(t)
	oldKey := deterministicTestKey(17)
	newKey := deterministicTestKey(173)
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))
	jobsPlan, err := profilepkg.JobsPrivacyPlan()
	if err != nil {
		t.Fatal(err)
	}
	plan, err := privacyplan.Registry(profilepkg.PrivacyPlan(), jobsPlan, profilepkg.ExtensionPrivacyPlans()...)
	if err != nil {
		t.Fatal(err)
	}
	repository := profilepkg.NewRepository(appdatabase.NewDB(pool), plan)
	store := NewPostgresStore(pool)

	t.Run("rekey versus provider save", func(t *testing.T) {
		profileID := "68000000-0000-4000-8000-000000000001"
		legacyPlaintext := "opaque-legacy-payload"
		providerPlaintext := "opaque-old-provider-payload"
		livePlaintext := "opaque-live-provider-payload"
		legacyOld := encryptUnscopedTestCiphertext(t, oldKey, legacyPlaintext)
		providerOld := encryptUnscopedTestCiphertext(t, oldKey, providerPlaintext)
		seedMigratedOpenAIProfile(t, ctx, pool, profileID, legacyOld, providerOld)

		rekeyTx, record, rekeyBackendPID := beginProfileRekey(t, ctx, pool, store, Cursor{}, profileID)
		liveResult := make(chan error, 1)
		go func() {
			liveResult <- repository.SaveAIProviderForProfile(
				ctx,
				profileID,
				"openai",
				livePlaintext,
				"model-live",
				true,
			)
		}()
		waitForOtherBackendLock(t, ctx, pool, rekeyBackendPID, "ai-integration-profile-lock")
		assertMigratedAIRecord(t, ctx, pool, profileID, providerOld, "old-hint")
		finishProfileRekey(t, ctx, store, rekeyTx, record)
		awaitMutation(t, "provider save", liveResult)

		profileKey, configured, err := repository.GetOpenAIKeyForProfile(ctx, profileID)
		if err != nil || !configured || profileKey != livePlaintext {
			t.Fatalf("profile value after provider save = %q, configured=%t, err=%v", profileKey, configured, err)
		}
		credential, configured, err := repository.GetAIProviderForProfile(ctx, profileID, "openai")
		if err != nil || !configured || credential.APIKey != livePlaintext || credential.Model != "model-live" {
			t.Fatalf("provider value after save = %#v, configured=%t, err=%v", credential, configured, err)
		}
		var hint string
		if err := pool.QueryRow(ctx, `
			select secret_hint
			from identity.profile_ai_integrations
			where profile_id = $1 and provider = 'openai'
		`, profileID).Scan(&hint); err != nil {
			t.Fatal(err)
		}
		if hint != sharedcrypto.SecretHint(livePlaintext) {
			t.Fatalf("provider hint after save = %q", hint)
		}
	})

	t.Run("rekey versus provider delete", func(t *testing.T) {
		profileID := "68000000-0000-4000-8000-000000000002"
		legacyOld := encryptUnscopedTestCiphertext(t, oldKey, "opaque-delete-legacy-payload")
		providerOld := encryptUnscopedTestCiphertext(t, oldKey, "opaque-delete-provider-payload")
		seedMigratedOpenAIProfile(t, ctx, pool, profileID, legacyOld, providerOld)

		rekeyTx, record, rekeyBackendPID := beginProfileRekey(t, ctx, pool, store, Cursor{
			ProfileID: "68000000-0000-4000-8000-000000000001",
			Valid:     true,
		}, profileID)
		liveResult := make(chan error, 1)
		go func() {
			liveResult <- repository.DeleteAIProviderForProfile(ctx, profileID, "openai")
		}()
		waitForOtherBackendLock(t, ctx, pool, rekeyBackendPID, "ai-integration-profile-lock")
		assertMigratedAIRecord(t, ctx, pool, profileID, providerOld, "old-hint")
		finishProfileRekey(t, ctx, store, rekeyTx, record)
		awaitMutation(t, "provider delete", liveResult)

		if _, configured, err := repository.GetOpenAIKeyForProfile(ctx, profileID); err != nil || configured {
			t.Fatalf("profile remained configured after delete: configured=%t err=%v", configured, err)
		}
		if _, configured, err := repository.GetAIProviderForProfile(ctx, profileID, "openai"); err != nil || configured {
			t.Fatalf("provider remained configured after delete: configured=%t err=%v", configured, err)
		}
	})

	t.Run("account closure uses the same order", func(t *testing.T) {
		profileID := "68000000-0000-4000-8000-000000000004"
		legacyOld := encryptUnscopedTestCiphertext(t, oldKey, "opaque-closure-legacy-payload")
		providerOld := encryptUnscopedTestCiphertext(t, oldKey, "opaque-closure-provider-payload")
		seedMigratedOpenAIProfile(t, ctx, pool, profileID, legacyOld, providerOld)

		rekeyTx, record, rekeyBackendPID := beginProfileRekey(t, ctx, pool, store, Cursor{
			ProfileID: "68000000-0000-4000-8000-000000000003",
			Valid:     true,
		}, profileID)
		type closureResult struct {
			closed bool
			err    error
		}
		liveResult := make(chan closureResult, 1)
		go func() {
			closed, err := repository.AnonymizeProfile(ctx, profileID)
			liveResult <- closureResult{closed: closed, err: err}
		}()
		waitForOtherBackendLock(t, ctx, pool, rekeyBackendPID, "")
		assertMigratedAIRecord(t, ctx, pool, profileID, providerOld, "old-hint")
		finishProfileRekey(t, ctx, store, rekeyTx, record)
		select {
		case result := <-liveResult:
			if postgresErrorCode(result.err) == "40P01" {
				t.Fatal("account closure deadlocked with profile re-encryption")
			}
			if result.err != nil || !result.closed {
				t.Fatalf("account closure: closed=%t err=%v", result.closed, result.err)
			}
		case <-time.After(10 * time.Second):
			t.Fatal("account closure did not finish after profile re-encryption")
		}

		if _, configured, err := repository.GetOpenAIKeyForProfile(ctx, profileID); err != nil || configured {
			t.Fatalf("closed profile remained configured: configured=%t err=%v", configured, err)
		}
		if _, configured, err := repository.GetAIProviderForProfile(ctx, profileID, "openai"); err != nil || configured {
			t.Fatalf("closed provider remained configured: configured=%t err=%v", configured, err)
		}
	})

	runner, err := NewRunner(store, 1)
	if err != nil {
		t.Fatal(err)
	}
	summaries, err := runner.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range summaries {
		if summary.Reencrypted != 0 {
			t.Fatalf("second pass unexpectedly changed %s", summary.Target)
		}
	}
}

func TestPostgresRunnerPreservesDivergentAIThroughMigratedTrigger(t *testing.T) {
	ctx, pool := openMigratedRekeyDatabase(t)
	profileID := "69000000-0000-4000-8000-000000000001"
	provider := "google_drive"
	oldKey := deterministicTestKey(17)
	newKey := deterministicTestKey(173)
	profilePlaintext := "opaque-profile-payload"
	aiPlaintext := "opaque-divergent-ai-payload"
	storagePlaintext := "opaque-storage-payload"
	scope := storageCredentialScope(profileID, provider)
	profileOld := encryptUnscopedTestCiphertext(t, oldKey, profilePlaintext)
	aiOld := encryptUnscopedTestCiphertext(t, oldKey, aiPlaintext)
	storageOld := encryptScopedTestCiphertext(t, oldKey, storagePlaintext, scope)
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))

	if _, err := pool.Exec(ctx, `
		insert into identity.users (
			id, display_name, avatar_seed, is_anonymous, openai_api_key_enc
		) values ($1, 'Rotation Test', 'rotation-test', true, $2)
	`, profileID, profileOld); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into identity.profile_ai_integrations (
			profile_id, provider, api_key_enc, secret_hint, model, active
		) values ($1, 'openai', $2, 'preserve-hint', 'model-test', true)
	`, profileID, aiOld); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into identity.profile_storage_integrations (
			profile_id, provider, auth_kind, credentials_enc, secret_hint, active
		) values ($1, $2, 'oauth', $3, 'storage-hint', true)
	`, profileID, provider, storageOld); err != nil {
		t.Fatal(err)
	}

	runner, err := NewRunner(NewPostgresStore(pool), 1)
	if err != nil {
		t.Fatal(err)
	}
	first, err := runner.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range first {
		if isAIApplyTarget(summary.Target) || summary.Target == TargetCalendarConnections || summary.Target == TargetMCPExternalServers {
			continue
		}
		if summary.Scanned != 1 || summary.Reencrypted != 1 || summary.Unchanged != 0 {
			t.Fatalf("first migrated pass summary for %s = %+v", summary.Target, summary)
		}
	}

	repository := profilepkg.NewRepository(appdatabase.NewDB(pool), nil)
	profileKey, configured, err := repository.GetOpenAIKeyForProfile(ctx, profileID)
	if err != nil || !configured || profileKey != profilePlaintext {
		t.Fatal("production profile reader failed after migrated rotation")
	}
	aiCredential, configured, err := repository.GetAIProviderForProfile(ctx, profileID, "openai")
	if err != nil || !configured || aiCredential.APIKey != aiPlaintext || aiCredential.Model != "model-test" {
		t.Fatal("divergent production AI reader value was not preserved")
	}
	storageIntegration, configured, err := repository.GetStorageIntegration(ctx, profileID, provider)
	if err != nil || !configured || storageIntegration.Hint != "storage-hint" {
		t.Fatal("production storage reader failed after migrated rotation")
	}
	if plaintext, err := sharedcrypto.DecryptSecretScoped(storageIntegration.CredentialsEnc, scope); err != nil || plaintext != storagePlaintext {
		t.Fatal("production storage scope failed after migrated rotation")
	}
	var hint, model string
	var active bool
	if err := pool.QueryRow(ctx, `
		select secret_hint, model, active
		from identity.profile_ai_integrations
		where profile_id = $1 and provider = 'openai'
	`, profileID).Scan(&hint, &model, &active); err != nil {
		t.Fatal(err)
	}
	if hint != "preserve-hint" || model != "model-test" || !active {
		t.Fatal("OpenAI integration metadata changed during profile rotation")
	}
	profileNew, aiNew, storageNew := loadPublicCiphertexts(t, ctx, pool, profileID, provider)

	second, err := runner.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range second {
		if isAIApplyTarget(summary.Target) || summary.Target == TargetCalendarConnections || summary.Target == TargetMCPExternalServers {
			continue
		}
		if summary.Scanned != 1 || summary.Reencrypted != 0 || summary.Unchanged != 1 {
			t.Fatalf("second migrated pass summary for %s = %+v", summary.Target, summary)
		}
	}
	profileAgain, aiAgain, storageAgain := loadPublicCiphertexts(t, ctx, pool, profileID, provider)
	if !bytes.Equal(profileAgain, profileNew) || !bytes.Equal(aiAgain, aiNew) || !bytes.Equal(storageAgain, storageNew) {
		t.Fatal("migrated zero-change pass modified active ciphertext")
	}
}

// Runs the production store (identity + jobs) against the real migration
// 382 tables, encrypting with the writer's own scope builders.
func TestMigratedPostgresRotatesAIApplyPasswords(t *testing.T) {
	ctx, pool := openMigratedRekeyDatabase(t)
	oldKey := deterministicTestKey(29)
	newKey := deterministicTestKey(191)
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))
	profileID := "75000000-0000-4000-8000-000000000001"
	siteKeys := []string{"greenhouse:acme", "workday:acme.wd5.myworkdayjobs.com"}
	if _, err := pool.Exec(ctx, `
		insert into identity.users (id, display_name, avatar_seed, is_anonymous)
		values ($1, 'AI Apply Rekey Test', $2, true)
	`, profileID, profileID); err != nil {
		t.Fatal(err)
	}
	defaultOld := encryptScopedTestCiphertext(t, oldKey, "opaque-default-password", jobs.AIApplySitePasswordScope(profileID))
	if _, err := pool.Exec(ctx, `
		insert into jobs.jobtrace_ai_apply_settings (profile_id, site_password_enc, site_password_set_at)
		values ($1, $2, now() - interval '1 day')
	`, profileID, defaultOld); err != nil {
		t.Fatal(err)
	}
	for _, siteKey := range siteKeys {
		cipher := encryptScopedTestCiphertext(t, oldKey, "opaque-password-"+siteKey, jobs.AIApplySiteAccountScope(profileID, siteKey))
		if _, err := pool.Exec(ctx, `
			insert into jobs.jobtrace_site_accounts (profile_id, site_key, username, password_enc)
			values ($1, $2, 'candidate@apply.example', $3)
		`, profileID, siteKey, cipher); err != nil {
			t.Fatal(err)
		}
	}
	var setAtBefore time.Time
	if err := pool.QueryRow(ctx, `
		select site_password_set_at from jobs.jobtrace_ai_apply_settings where profile_id = $1
	`, profileID).Scan(&setAtBefore); err != nil {
		t.Fatal(err)
	}

	runner, err := NewRunner(NewPostgresStore(pool), 1)
	if err != nil {
		t.Fatal(err)
	}
	first, err := runner.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	byTarget := map[Target]Summary{}
	for _, summary := range first {
		byTarget[summary.Target] = summary
	}
	if got := byTarget[TargetAIApplyDefaultPassword]; got.Scanned != 1 || got.Reencrypted != 1 {
		t.Fatalf("default password summary = %+v", got)
	}
	if got := byTarget[TargetAIApplySiteAccounts]; got.Scanned != 2 || got.Reencrypted != 2 || got.Batches != 2 {
		t.Fatalf("site account summary = %+v", got)
	}

	var defaultNew []byte
	var setAtAfter time.Time
	if err := pool.QueryRow(ctx, `
		select site_password_enc, site_password_set_at
		from jobs.jobtrace_ai_apply_settings where profile_id = $1
	`, profileID).Scan(&defaultNew, &setAtAfter); err != nil {
		t.Fatal(err)
	}
	if !setAtAfter.Equal(setAtBefore) {
		t.Fatal("rotation changed when the candidate's password was set")
	}
	siteNew := map[string][]byte{}
	for _, siteKey := range siteKeys {
		var cipher []byte
		if err := pool.QueryRow(ctx, `
			select password_enc from jobs.jobtrace_site_accounts
			where profile_id = $1 and site_key = $2
		`, profileID, siteKey).Scan(&cipher); err != nil {
			t.Fatal(err)
		}
		siteNew[siteKey] = cipher
	}

	// The rotated rows must decrypt with the new key alone, under the writer's scopes.
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", "")
	if plaintext, err := sharedcrypto.DecryptSecretScoped(defaultNew, jobs.AIApplySitePasswordScope(profileID)); err != nil || plaintext != "opaque-default-password" {
		t.Fatal("default password does not decrypt under the new key after rotation")
	}
	for _, siteKey := range siteKeys {
		plaintext, err := sharedcrypto.DecryptSecretScoped(siteNew[siteKey], jobs.AIApplySiteAccountScope(profileID, siteKey))
		if err != nil || plaintext != "opaque-password-"+siteKey {
			t.Fatalf("site account %q does not decrypt under the new key after rotation", siteKey)
		}
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))

	second, err := runner.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range second {
		if summary.Reencrypted != 0 {
			t.Fatalf("second pass changed %s: %+v", summary.Target, summary)
		}
	}
}

func TestPostgresRunnerRotatesProductionCiphertextShapes(t *testing.T) {
	ctx, pool, schema := openRekeyIntegrationSchema(t)
	profileID := "70000000-0000-4000-8000-000000000001"
	provider := "google_drive"
	oldKey := deterministicTestKey(17)
	newKey := deterministicTestKey(173)
	profilePlaintext := "opaque-profile-payload"
	aiPlaintext := "opaque-ai-payload"
	storagePlaintext := "opaque-storage-payload"
	defaultPasswordPlaintext := "opaque-default-site-password"
	sitePasswordPlaintext := "opaque-site-account-password"
	siteKey := "workday:acme.wd5.myworkdayjobs.com"
	scope := storageCredentialScope(profileID, provider)
	defaultPasswordScope := aiApplyDefaultPasswordScope(profileID)
	siteScope := aiApplySiteAccountScope(profileID, siteKey)
	profileOld := encryptUnscopedTestCiphertext(t, oldKey, profilePlaintext)
	aiOld := encryptUnscopedTestCiphertext(t, oldKey, aiPlaintext)
	storageOld := encryptScopedTestCiphertext(t, oldKey, storagePlaintext, scope)
	defaultPasswordOld := encryptScopedTestCiphertext(t, oldKey, defaultPasswordPlaintext, defaultPasswordScope)
	siteOld := encryptScopedTestCiphertext(t, oldKey, sitePasswordPlaintext, siteScope)
	googlePlaintext := `{"accessToken":"opaque","refreshToken":"opaque"}`
	googleScope := calendarCredentialScope(profileID, "google")
	googleOld := encryptScopedTestCiphertext(t, oldKey, googlePlaintext, googleScope)

	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))
	if !sharedcrypto.SecretsKeyRotationConfigured() {
		t.Fatal("test rotation key ring was rejected")
	}
	insertProfiles(t, ctx, pool, schema, profileID)
	profilesTable := pgx.Identifier{schema, "profiles"}.Sanitize()
	if _, err := pool.Exec(ctx, "update "+profilesTable+" set openai_api_key_enc = $2 where id = $1", profileID, profileOld); err != nil {
		t.Fatal(err)
	}
	insertAIRecords(t, ctx, pool, schema, []Record{
		{ProfileID: profileID, Provider: "openai", Encrypted: aiOld},
	})
	insertStorageRecords(t, ctx, pool, schema, []Record{
		{ProfileID: profileID, Provider: provider, Encrypted: storageOld},
	})
	insertAIApplyDefaultPasswords(t, ctx, pool, schema, []Record{
		{ProfileID: profileID, Encrypted: defaultPasswordOld},
	})
	insertSiteAccounts(t, ctx, pool, schema, []Record{
		{ProfileID: profileID, Provider: siteKey, Encrypted: siteOld},
	})
	googleTable := pgx.Identifier{schema, "calendly_calendar_connections"}.Sanitize()
	if _, err := pool.Exec(ctx, "insert into "+googleTable+" (profile_id, provider, credentials_enc) values ($1, 'google', $2)", profileID, googleOld); err != nil {
		t.Fatal(err)
	}
	mcpTable := pgx.Identifier{schema, "mcp_external_servers"}.Sanitize()
	mcpScope := mcpExternalServerSecretScope(profileID)
	mcpOld := encryptScopedTestCiphertext(t, oldKey, "opaque-server-secret", mcpScope)
	if _, err := pool.Exec(ctx, "insert into "+mcpTable+" (profile_id, secret_enc) values ($1, $2)", profileID, mcpOld); err != nil {
		t.Fatal(err)
	}

	runner, err := NewRunner(newPostgresStoreInSchema(pool, schema), 1)
	if err != nil {
		t.Fatal(err)
	}
	first, err := runner.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range first {
		if summary.Scanned != 1 || summary.Reencrypted != 1 || summary.Unchanged != 0 {
			t.Fatalf("first pass summary for %s = %+v", summary.Target, summary)
		}
	}

	profileNew, aiNew, storageNew := loadRotatedCiphertexts(t, ctx, pool, schema, profileID, provider)
	if plaintext, err := sharedcrypto.DecryptSecretScoped(profileNew, aiCredentialScope(profileID, "openai")); err != nil || plaintext != profilePlaintext {
		t.Fatal("production profile decrypt failed after rotation")
	}
	if _, err := sharedcrypto.DecryptSecretScoped(profileNew, aiCredentialScope("00000000-0000-0000-0000-000000000000", "openai")); err == nil {
		t.Fatal("rotated profile ciphertext accepted another profile's scope")
	}
	if plaintext, err := sharedcrypto.DecryptSecretScoped(aiNew, aiCredentialScope(profileID, "openai")); err != nil || plaintext != aiPlaintext {
		t.Fatal("production AI decrypt failed after rotation")
	}
	if _, err := sharedcrypto.DecryptSecretScoped(aiNew, aiCredentialScope(profileID, "anthropic")); err == nil {
		t.Fatal("rotated AI ciphertext accepted another provider's scope")
	}
	if plaintext, err := sharedcrypto.DecryptSecretScoped(storageNew, scope); err != nil || plaintext != storagePlaintext {
		t.Fatal("production storage decrypt failed after rotation")
	}
	if _, err := sharedcrypto.DecryptSecretScoped(storageNew, storageCredentialScope(profileID, "s3")); err == nil {
		t.Fatal("rotated storage ciphertext accepted the wrong production scope")
	}
	defaultPasswordNew, siteNew := loadAIApplyCiphertexts(t, ctx, pool, schema, profileID, siteKey)
	if bytes.Equal(defaultPasswordNew, defaultPasswordOld) || bytes.Equal(siteNew, siteOld) {
		t.Fatal("AI Apply passwords were not rewritten")
	}
	if plaintext, err := sharedcrypto.DecryptSecretScoped(defaultPasswordNew, defaultPasswordScope); err != nil || plaintext != defaultPasswordPlaintext {
		t.Fatal("AI Apply default password decrypt failed after rotation")
	}
	if plaintext, err := sharedcrypto.DecryptSecretScoped(siteNew, siteScope); err != nil || plaintext != sitePasswordPlaintext {
		t.Fatal("AI Apply site account decrypt failed after rotation")
	}
	if _, err := sharedcrypto.DecryptSecretScoped(siteNew, aiApplySiteAccountScope(profileID, "workday:other")); err == nil {
		t.Fatal("rotated site account ciphertext accepted another site's scope")
	}
	var googleNew []byte
	if err := pool.QueryRow(ctx, "select credentials_enc from "+googleTable+" where profile_id = $1", profileID).Scan(&googleNew); err != nil {
		t.Fatal(err)
	}
	if bytes.Equal(googleNew, googleOld) {
		t.Fatal("Google Calendar credential was not rewritten")
	}
	if plaintext, err := sharedcrypto.DecryptSecretScoped(googleNew, googleScope); err != nil || plaintext != googlePlaintext {
		t.Fatal("Google Calendar credential decrypt failed after rotation")
	}
	var mcpNew []byte
	if err := pool.QueryRow(ctx, "select secret_enc from "+mcpTable+" where profile_id = $1", profileID).Scan(&mcpNew); err != nil {
		t.Fatal(err)
	}
	if plaintext, err := sharedcrypto.DecryptSecretScoped(mcpNew, mcpScope); err != nil || plaintext != "opaque-server-secret" || bytes.Equal(mcpNew, mcpOld) {
		t.Fatal("MCP server secret was not rotated under its original scope")
	}

	secondRunner, err := NewRunner(newPostgresStoreInSchema(pool, schema), 1)
	if err != nil {
		t.Fatal(err)
	}
	second, err := secondRunner.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range second {
		if summary.Scanned != 1 || summary.Reencrypted != 0 || summary.Unchanged != 1 {
			t.Fatalf("second pass summary for %s = %+v", summary.Target, summary)
		}
	}
	profileAgain, aiAgain, storageAgain := loadRotatedCiphertexts(t, ctx, pool, schema, profileID, provider)
	if !bytes.Equal(profileAgain, profileNew) || !bytes.Equal(aiAgain, aiNew) || !bytes.Equal(storageAgain, storageNew) {
		t.Fatal("zero-change pass modified active ciphertext")
	}
	defaultPasswordAgain, siteAgain := loadAIApplyCiphertexts(t, ctx, pool, schema, profileID, siteKey)
	if !bytes.Equal(defaultPasswordAgain, defaultPasswordNew) || !bytes.Equal(siteAgain, siteNew) {
		t.Fatal("zero-change pass modified active AI Apply ciphertext")
	}
}

func TestPostgresCompositeKeysetPagination(t *testing.T) {
	ctx, pool, schema := openRekeyIntegrationSchema(t)
	insertProfiles(t, ctx, pool, schema,
		"71000000-0000-4000-8000-000000000001",
		"71000000-0000-4000-8000-000000000002",
	)
	insertAIRecords(t, ctx, pool, schema, []Record{
		{ProfileID: "71000000-0000-4000-8000-000000000001", Provider: "anthropic", Encrypted: []byte{1}},
		{ProfileID: "71000000-0000-4000-8000-000000000001", Provider: "openai", Encrypted: []byte{1}},
		{ProfileID: "71000000-0000-4000-8000-000000000002", Provider: "gemini", Encrypted: []byte{1}},
	})
	insertStorageRecords(t, ctx, pool, schema, []Record{
		{ProfileID: "71000000-0000-4000-8000-000000000001", Provider: "google_drive", Encrypted: []byte{1}},
		{ProfileID: "71000000-0000-4000-8000-000000000001", Provider: "s3", Encrypted: []byte{1}},
		{ProfileID: "71000000-0000-4000-8000-000000000002", Provider: "dropbox", Encrypted: []byte{1}},
	})
	store := newPostgresStoreInSchema(pool, schema)

	first, err := store.RewriteBatch(ctx, TargetAI, Cursor{}, 2, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if first.Done || first.Scanned != 2 || first.Reencrypted != 2 ||
		first.Next.ProfileID != "71000000-0000-4000-8000-000000000001" || first.Next.Provider != "openai" {
		t.Fatalf("first batch = %+v", first)
	}
	second, err := store.RewriteBatch(ctx, TargetAI, first.Next, 2, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if !second.Done || second.Scanned != 1 || second.Reencrypted != 1 {
		t.Fatalf("second batch = %+v", second)
	}
	if got := countAIWithCipher(t, ctx, pool, schema, []byte{2}); got != 3 {
		t.Fatalf("active ciphertext rows = %d, want 3", got)
	}
	storageFirst, err := store.RewriteBatch(ctx, TargetStorage, Cursor{}, 2, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if storageFirst.Done || storageFirst.Scanned != 2 || storageFirst.Reencrypted != 2 ||
		storageFirst.Next.ProfileID != "71000000-0000-4000-8000-000000000001" || storageFirst.Next.Provider != "s3" {
		t.Fatalf("first storage batch = %+v", storageFirst)
	}
	storageSecond, err := store.RewriteBatch(ctx, TargetStorage, storageFirst.Next, 2, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if !storageSecond.Done || storageSecond.Scanned != 1 || storageSecond.Reencrypted != 1 {
		t.Fatalf("second storage batch = %+v", storageSecond)
	}
	if got := countStorageWithCipher(t, ctx, pool, schema, []byte{2}); got != 3 {
		t.Fatalf("active storage ciphertext rows = %d, want 3", got)
	}

	insertSiteAccounts(t, ctx, pool, schema, []Record{
		{ProfileID: "71000000-0000-4000-8000-000000000001", Provider: "greenhouse:acme", Encrypted: []byte{1}},
		{ProfileID: "71000000-0000-4000-8000-000000000001", Provider: "workday:acme", Encrypted: []byte{1}},
		{ProfileID: "71000000-0000-4000-8000-000000000002", Provider: "icims:globex", Encrypted: []byte{1}},
	})
	siteFirst, err := store.RewriteBatch(ctx, TargetAIApplySiteAccounts, Cursor{}, 2, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if siteFirst.Done || siteFirst.Scanned != 2 || siteFirst.Reencrypted != 2 ||
		siteFirst.Next.ProfileID != "71000000-0000-4000-8000-000000000001" || siteFirst.Next.Provider != "workday:acme" {
		t.Fatalf("first site account batch = %+v", siteFirst)
	}
	siteSecond, err := store.RewriteBatch(ctx, TargetAIApplySiteAccounts, siteFirst.Next, 2, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if !siteSecond.Done || siteSecond.Scanned != 1 || siteSecond.Reencrypted != 1 {
		t.Fatalf("second site account batch = %+v", siteSecond)
	}

	// A candidate who never revealed the default password has a null column.
	insertAIApplyDefaultPasswords(t, ctx, pool, schema, []Record{
		{ProfileID: "71000000-0000-4000-8000-000000000001", Encrypted: []byte{1}},
		{ProfileID: "71000000-0000-4000-8000-000000000002"},
	})
	defaultFirst, err := store.RewriteBatch(ctx, TargetAIApplyDefaultPassword, Cursor{}, 1, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if defaultFirst.Done || defaultFirst.Scanned != 1 || defaultFirst.Reencrypted != 1 {
		t.Fatalf("first default password batch = %+v", defaultFirst)
	}
	defaultSecond, err := store.RewriteBatch(ctx, TargetAIApplyDefaultPassword, defaultFirst.Next, 1, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if !defaultSecond.Done || defaultSecond.Scanned != 0 {
		t.Fatalf("null default password was scanned: %+v", defaultSecond)
	}
}

func TestPostgresConcurrentRewriteAndStaleCAS(t *testing.T) {
	ctx, pool, schema := openRekeyIntegrationSchema(t)
	profileID := "72000000-0000-4000-8000-000000000001"
	insertProfiles(t, ctx, pool, schema, profileID)
	insertAIRecords(t, ctx, pool, schema, []Record{
		{ProfileID: profileID, Provider: "openai", Encrypted: []byte{1}},
	})
	store := newPostgresStoreInSchema(pool, schema)

	start := make(chan struct{})
	results := make(chan BatchResult, 2)
	errorsFound := make(chan error, 2)
	var wait sync.WaitGroup
	for range 2 {
		wait.Add(1)
		go func() {
			defer wait.Done()
			<-start
			result, err := store.RewriteBatch(ctx, TargetAI, Cursor{}, 1, rewriteRecordMarker)
			if err != nil {
				errorsFound <- err
				return
			}
			results <- result
		}()
	}
	close(start)
	wait.Wait()
	close(results)
	close(errorsFound)
	for err := range errorsFound {
		t.Fatal(err)
	}
	var reencrypted, unchanged int64
	for result := range results {
		reencrypted += result.Reencrypted
		unchanged += result.Unchanged
	}
	if reencrypted != 1 || unchanged != 1 {
		t.Fatalf("concurrent totals reencrypted=%d unchanged=%d", reencrypted, unchanged)
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(context.Background()) }()
	err = store.updateRecord(ctx, tx, TargetAI, Record{
		ProfileID: profileID, Provider: "openai", Encrypted: []byte{1},
	}, []byte{3})
	if err == nil || !strings.Contains(err.Error(), "changed during update") {
		t.Fatalf("stale CAS error = %v", err)
	}
}

func TestPostgresBatchRollsBackOnDecryptFailure(t *testing.T) {
	ctx, pool, schema := openRekeyIntegrationSchema(t)
	profileID := "73000000-0000-4000-8000-000000000001"
	insertProfiles(t, ctx, pool, schema, profileID)
	insertAIRecords(t, ctx, pool, schema, []Record{
		{ProfileID: profileID, Provider: "anthropic", Encrypted: []byte{1}},
		{ProfileID: profileID, Provider: "openai", Encrypted: []byte{1}},
	})
	store := newPostgresStoreInSchema(pool, schema)
	calls := 0
	_, err := store.RewriteBatch(ctx, TargetAI, Cursor{}, 2, func(record Record) ([]byte, bool, error) {
		calls++
		if calls == 2 {
			return nil, false, errors.New("injected decrypt failure")
		}
		return rewriteMarker(record.Encrypted)
	})
	if err == nil {
		t.Fatal("decrypt failure was accepted")
	}
	if got := countAIWithCipher(t, ctx, pool, schema, []byte{1}); got != 2 {
		t.Fatalf("rows preserved after rollback = %d, want 2", got)
	}
}

func TestPostgresRestartAfterCommittedPartialBatch(t *testing.T) {
	ctx, pool, schema := openRekeyIntegrationSchema(t)
	profileID := "74000000-0000-4000-8000-000000000001"
	insertProfiles(t, ctx, pool, schema, profileID)
	if _, err := pool.Exec(ctx, "update "+pgx.Identifier{schema, "profiles"}.Sanitize()+" set openai_api_key_enc = $2 where id = $1", profileID, []byte{1}); err != nil {
		t.Fatal(err)
	}
	insertAIRecords(t, ctx, pool, schema, []Record{
		{ProfileID: profileID, Provider: "anthropic", Encrypted: []byte{1}},
		{ProfileID: profileID, Provider: "gemini", Encrypted: []byte{1}},
		{ProfileID: profileID, Provider: "openai", Encrypted: []byte{1}},
	})
	firstStore := newPostgresStoreInSchema(pool, schema)
	first, err := firstStore.RewriteBatch(ctx, TargetAI, Cursor{}, 2, rewriteRecordMarker)
	if err != nil {
		t.Fatal(err)
	}
	if first.Done || first.Reencrypted != 2 {
		t.Fatalf("partial batch = %+v", first)
	}

	restarted, err := NewRunner(newPostgresStoreInSchema(pool, schema), 2)
	if err != nil {
		t.Fatal(err)
	}
	restarted.reencryptScoped = func(encrypted []byte, _ string) ([]byte, bool, error) {
		return rewriteMarker(encrypted)
	}
	summaries, err := restarted.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var ai Summary
	for _, summary := range summaries {
		if summary.Target == TargetAI {
			ai = summary
		}
	}
	if ai.Scanned != 3 || ai.Reencrypted != 1 || ai.Unchanged != 2 || ai.Batches != 2 {
		t.Fatalf("restart summary = %+v", ai)
	}
	if got := countAIWithCipher(t, ctx, pool, schema, []byte{2}); got != 3 {
		t.Fatalf("active ciphertext rows after restart = %d, want 3", got)
	}
	var profileCipher []byte
	if err := pool.QueryRow(ctx, "select openai_api_key_enc from "+pgx.Identifier{schema, "profiles"}.Sanitize()+" where id = $1", profileID).Scan(&profileCipher); err != nil {
		t.Fatal(err)
	}
	if string(profileCipher) != string([]byte{2}) {
		t.Fatal("profile ciphertext was not rewritten after restart")
	}
}

func openRekeyIntegrationSchema(t *testing.T) (context.Context, *pgxpool.Pool, string) {
	t.Helper()
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	t.Cleanup(cancel)
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := pool.Ping(ctx); err != nil {
		t.Fatal(err)
	}
	randomSuffix := make([]byte, 8)
	if _, err := rand.Read(randomSuffix); err != nil {
		t.Fatal(err)
	}
	schema := "secretrekey_" + hex.EncodeToString(randomSuffix)
	if _, err := pool.Exec(ctx, "create schema "+pgx.Identifier{schema}.Sanitize()); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupContext, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupContext, "drop schema if exists "+pgx.Identifier{schema}.Sanitize()+" cascade")
	})
	profiles := pgx.Identifier{schema, "profiles"}.Sanitize()
	ai := pgx.Identifier{schema, "profile_ai_integrations"}.Sanitize()
	storage := pgx.Identifier{schema, "profile_storage_integrations"}.Sanitize()
	aiApplySettings := pgx.Identifier{schema, "jobtrace_ai_apply_settings"}.Sanitize()
	siteAccounts := pgx.Identifier{schema, "jobtrace_site_accounts"}.Sanitize()
	googleCalendar := pgx.Identifier{schema, "calendly_calendar_connections"}.Sanitize()
	mcpServers := pgx.Identifier{schema, "mcp_external_servers"}.Sanitize()
	if _, err := pool.Exec(ctx, fmt.Sprintf(`
		create table %s (
			id uuid primary key,
			openai_api_key_enc bytea
		);
		create table %s (
			profile_id uuid not null,
			provider text not null,
			api_key_enc bytea not null,
			secret_hint text not null default '',
			active boolean not null default false,
			updated_at timestamptz not null default now(),
			primary key (profile_id, provider)
		);
		create table %s (
			profile_id uuid not null,
			provider text not null,
			credentials_enc bytea not null,
			primary key (profile_id, provider)
		);
		create table %s (
			profile_id uuid primary key,
			site_password_enc bytea
		);
		create table %s (
			id uuid primary key default gen_random_uuid(),
			profile_id uuid not null,
			site_key text not null,
			password_enc bytea not null,
			unique (profile_id, site_key)
		);
		create table %s (
			profile_id uuid not null,
			provider text not null,
			credentials_enc bytea not null,
			primary key (profile_id, provider)
		);
		create table %s (
			id uuid primary key default gen_random_uuid(),
			profile_id uuid not null,
			secret_enc bytea
		)
	`, profiles, ai, storage, aiApplySettings, siteAccounts, googleCalendar, mcpServers)); err != nil {
		t.Fatal(err)
	}
	return ctx, pool, schema
}

func openMigratedRekeyDatabase(t *testing.T) (context.Context, *pgxpool.Pool) {
	t.Helper()
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	t.Cleanup(cancel)
	adminConfig, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	adminPool, err := pgxpool.NewWithConfig(ctx, adminConfig)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(adminPool.Close)
	if err := adminPool.Ping(ctx); err != nil {
		t.Fatal(err)
	}
	randomSuffix := make([]byte, 8)
	if _, err := rand.Read(randomSuffix); err != nil {
		t.Fatal(err)
	}
	databaseName := "secretrekey_migrated_" + hex.EncodeToString(randomSuffix)
	if _, err := adminPool.Exec(ctx, "create database "+pgx.Identifier{databaseName}.Sanitize()); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupContext, cleanupCancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cleanupCancel()
		_, _ = adminPool.Exec(cleanupContext, `
			select pg_terminate_backend(pid)
			from pg_stat_activity
			where datname = $1 and pid <> pg_backend_pid()
		`, databaseName)
		_, _ = adminPool.Exec(cleanupContext, "drop database if exists "+pgx.Identifier{databaseName}.Sanitize())
	})
	targetConfig, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	targetConfig.ConnConfig.Database = databaseName
	targetPool, err := pgxpool.NewWithConfig(ctx, targetConfig)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(targetPool.Close)
	if err := targetPool.Ping(ctx); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PLATFORM_ADMIN_EMAIL", "admin@linearbits.com")
	if err := appdatabase.Migrate(ctx, targetPool); err != nil {
		t.Fatal(err)
	}
	return ctx, targetPool
}

func insertProfiles(t *testing.T, ctx context.Context, pool *pgxpool.Pool, schema string, profileIDs ...string) {
	t.Helper()
	table := pgx.Identifier{schema, "profiles"}.Sanitize()
	for _, profileID := range profileIDs {
		if _, err := pool.Exec(ctx, "insert into "+table+" (id) values ($1)", profileID); err != nil {
			t.Fatal(err)
		}
	}
}

func insertAIRecords(t *testing.T, ctx context.Context, pool *pgxpool.Pool, schema string, records []Record) {
	t.Helper()
	table := pgx.Identifier{schema, "profile_ai_integrations"}.Sanitize()
	for _, record := range records {
		if _, err := pool.Exec(ctx, "insert into "+table+" (profile_id, provider, api_key_enc) values ($1, $2, $3)",
			record.ProfileID, record.Provider, record.Encrypted); err != nil {
			t.Fatal(err)
		}
	}
}

func insertStorageRecords(t *testing.T, ctx context.Context, pool *pgxpool.Pool, schema string, records []Record) {
	t.Helper()
	table := pgx.Identifier{schema, "profile_storage_integrations"}.Sanitize()
	for _, record := range records {
		if _, err := pool.Exec(ctx, "insert into "+table+" (profile_id, provider, credentials_enc) values ($1, $2, $3)",
			record.ProfileID, record.Provider, record.Encrypted); err != nil {
			t.Fatal(err)
		}
	}
}

func isAIApplyTarget(target Target) bool {
	return target == TargetAIApplyDefaultPassword || target == TargetAIApplySiteAccounts
}

func insertAIApplyDefaultPasswords(t *testing.T, ctx context.Context, pool *pgxpool.Pool, schema string, records []Record) {
	t.Helper()
	table := pgx.Identifier{schema, "jobtrace_ai_apply_settings"}.Sanitize()
	for _, record := range records {
		if _, err := pool.Exec(ctx, "insert into "+table+" (profile_id, site_password_enc) values ($1, $2)",
			record.ProfileID, record.Encrypted); err != nil {
			t.Fatal(err)
		}
	}
}

func insertSiteAccounts(t *testing.T, ctx context.Context, pool *pgxpool.Pool, schema string, records []Record) {
	t.Helper()
	table := pgx.Identifier{schema, "jobtrace_site_accounts"}.Sanitize()
	for _, record := range records {
		if _, err := pool.Exec(ctx, "insert into "+table+" (profile_id, site_key, password_enc) values ($1, $2, $3)",
			record.ProfileID, record.Provider, record.Encrypted); err != nil {
			t.Fatal(err)
		}
	}
}

func loadAIApplyCiphertexts(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	schema, profileID, siteKey string,
) ([]byte, []byte) {
	t.Helper()
	var defaultPassword, sitePassword []byte
	if err := pool.QueryRow(ctx, "select site_password_enc from "+pgx.Identifier{schema, "jobtrace_ai_apply_settings"}.Sanitize()+" where profile_id = $1", profileID).Scan(&defaultPassword); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, "select password_enc from "+pgx.Identifier{schema, "jobtrace_site_accounts"}.Sanitize()+" where profile_id = $1 and site_key = $2", profileID, siteKey).Scan(&sitePassword); err != nil {
		t.Fatal(err)
	}
	return defaultPassword, sitePassword
}

func countAIWithCipher(t *testing.T, ctx context.Context, pool *pgxpool.Pool, schema string, encrypted []byte) int {
	t.Helper()
	table := pgx.Identifier{schema, "profile_ai_integrations"}.Sanitize()
	var count int
	if err := pool.QueryRow(ctx, "select count(*) from "+table+" where api_key_enc = $1", encrypted).Scan(&count); err != nil {
		t.Fatal(err)
	}
	return count
}

func countStorageWithCipher(t *testing.T, ctx context.Context, pool *pgxpool.Pool, schema string, encrypted []byte) int {
	t.Helper()
	table := pgx.Identifier{schema, "profile_storage_integrations"}.Sanitize()
	var count int
	if err := pool.QueryRow(ctx, "select count(*) from "+table+" where credentials_enc = $1", encrypted).Scan(&count); err != nil {
		t.Fatal(err)
	}
	return count
}

func rewriteRecordMarker(record Record) ([]byte, bool, error) {
	return rewriteMarker(record.Encrypted)
}

func deterministicTestKey(seed byte) []byte {
	key := make([]byte, 32)
	for index := range key {
		key[index] = seed + byte(index)
	}
	return key
}

func encryptUnscopedTestCiphertext(t *testing.T, key []byte, plaintext string) []byte {
	t.Helper()
	block, err := aes.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		t.Fatal(err)
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		t.Fatal(err)
	}
	return gcm.Seal(nonce, nonce, []byte(plaintext), nil)
}

func encryptScopedTestCiphertext(t *testing.T, key []byte, plaintext, scope string) []byte {
	t.Helper()
	block, err := aes.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		t.Fatal(err)
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		t.Fatal(err)
	}
	fingerprint := sha256.Sum256(key)
	out := append([]byte{'L', 'J', 'S', 1}, fingerprint[:8]...)
	out = append(out, nonce...)
	return gcm.Seal(out, nonce, []byte(plaintext), []byte(scope))
}

func loadRotatedCiphertexts(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	schema, profileID, storageProvider string,
) ([]byte, []byte, []byte) {
	t.Helper()
	var profileCipher, aiCipher, storageCipher []byte
	if err := pool.QueryRow(ctx, "select openai_api_key_enc from "+pgx.Identifier{schema, "profiles"}.Sanitize()+" where id = $1", profileID).Scan(&profileCipher); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, "select api_key_enc from "+pgx.Identifier{schema, "profile_ai_integrations"}.Sanitize()+" where profile_id = $1 and provider = 'openai'", profileID).Scan(&aiCipher); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, "select credentials_enc from "+pgx.Identifier{schema, "profile_storage_integrations"}.Sanitize()+" where profile_id = $1 and provider = $2", profileID, storageProvider).Scan(&storageCipher); err != nil {
		t.Fatal(err)
	}
	return profileCipher, aiCipher, storageCipher
}

func loadPublicCiphertexts(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	profileID, storageProvider string,
) ([]byte, []byte, []byte) {
	t.Helper()
	var profileCipher, aiCipher, storageCipher []byte
	if err := pool.QueryRow(ctx, `
		select openai_api_key_enc from identity.users where id = $1
	`, profileID).Scan(&profileCipher); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
		select api_key_enc
		from identity.profile_ai_integrations
		where profile_id = $1 and provider = 'openai'
	`, profileID).Scan(&aiCipher); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
		select credentials_enc
		from identity.profile_storage_integrations
		where profile_id = $1 and provider = $2
	`, profileID, storageProvider).Scan(&storageCipher); err != nil {
		t.Fatal(err)
	}
	return profileCipher, aiCipher, storageCipher
}

func seedMigratedOpenAIProfile(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	profileID string,
	legacyCipher, providerCipher []byte,
) {
	t.Helper()
	if _, err := pool.Exec(ctx, `
		insert into identity.users (
			id, display_name, avatar_seed, is_anonymous, openai_api_key_enc
		) values ($1, 'Lock Order Test', $2, true, $3)
	`, profileID, profileID, legacyCipher); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		insert into identity.profile_ai_integrations (
			profile_id, provider, api_key_enc, secret_hint, model, active
		) values ($1, 'openai', $2, 'old-hint', 'model-old', true)
	`, profileID, providerCipher); err != nil {
		t.Fatal(err)
	}
}

func beginProfileRekey(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	store *PostgresStore,
	cursor Cursor,
	expectedProfileID string,
) (pgx.Tx, Record, int32) {
	t.Helper()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tx.Rollback(context.Background()) })
	// This helper drives updateProfileRecord directly, bypassing RewriteBatch,
	// so it must mark the rekey session itself the same way RewriteBatch does.
	if _, err := tx.Exec(ctx, `select set_config('application_name', $1, true)`, rekeySessionApplicationName); err != nil {
		t.Fatal(err)
	}
	var backendPID int32
	if err := tx.QueryRow(ctx, `select pg_backend_pid()`).Scan(&backendPID); err != nil {
		t.Fatal(err)
	}
	records, err := store.selectRecords(ctx, tx, TargetProfiles, cursor, 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(records) != 1 || records[0].ProfileID != expectedProfileID {
		t.Fatalf("selected profile records = %#v", records)
	}
	return tx, records[0], backendPID
}

func finishProfileRekey(t *testing.T, ctx context.Context, store *PostgresStore, tx pgx.Tx, record Record) {
	t.Helper()
	reencrypted, changed, err := sharedcrypto.ReencryptSecretScoped(record.Encrypted, aiCredentialScope(record.ProfileID, "openai"))
	if err != nil {
		t.Fatal(err)
	}
	if !changed {
		t.Fatal("old profile ciphertext was not selected for re-encryption")
	}
	if err := store.updateRecord(ctx, tx, TargetProfiles, record, reencrypted); err != nil {
		if postgresErrorCode(err) == "40P01" {
			t.Fatal("profile re-encryption deadlocked with live mutation")
		}
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		if postgresErrorCode(err) == "40P01" {
			t.Fatal("profile re-encryption commit deadlocked with live mutation")
		}
		t.Fatal(err)
	}
}

func assertMigratedAIRecord(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	profileID string,
	wantCipher []byte,
	wantHint string,
) {
	t.Helper()
	var cipher []byte
	var hint string
	if err := pool.QueryRow(ctx, `
		select api_key_enc, secret_hint
		from identity.profile_ai_integrations
		where profile_id = $1 and provider = 'openai'
	`, profileID).Scan(&cipher, &hint); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(cipher, wantCipher) || hint != wantHint {
		t.Fatal("live mutation touched the AI row before acquiring the profile lock")
	}
}

func awaitMutation(t *testing.T, label string, result <-chan error) {
	t.Helper()
	select {
	case err := <-result:
		if postgresErrorCode(err) == "40P01" {
			t.Fatalf("%s deadlocked with profile re-encryption", label)
		}
		if err != nil {
			t.Fatalf("%s: %v", label, err)
		}
	case <-time.After(10 * time.Second):
		t.Fatalf("%s did not finish after profile re-encryption", label)
	}
}

func waitForOtherBackendLock(
	t *testing.T,
	ctx context.Context,
	pool *pgxpool.Pool,
	lockOwnerPID int32,
	queryMarker string,
) {
	t.Helper()
	ticker := time.NewTicker(10 * time.Millisecond)
	defer ticker.Stop()
	deadline := time.NewTimer(5 * time.Second)
	defer deadline.Stop()
	for {
		var waiting int
		err := pool.QueryRow(ctx, `
			select count(*)
			from pg_stat_activity
			where datname = current_database()
			  and pid <> $1
			  and wait_event_type = 'Lock'
			  and ($2 = '' or position($2 in query) > 0)
		`, lockOwnerPID, queryMarker).Scan(&waiting)
		if err != nil {
			t.Fatal(err)
		}
		if waiting > 0 {
			return
		}
		select {
		case <-ticker.C:
		case <-deadline.C:
			t.Fatal("live mutation did not wait on the profile row")
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		}
	}
}

func postgresErrorCode(err error) string {
	var postgresError *pgconn.PgError
	if errors.As(err, &postgresError) {
		return postgresError.Code
	}
	return ""
}

func TestMigratedPostgresRotatesMCPExternalServerSecrets(t *testing.T) {
	ctx, pool := openMigratedRekeyDatabase(t)
	oldKey := deterministicTestKey(43)
	newKey := deterministicTestKey(211)
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))
	profileID := "79000000-0000-4000-8000-000000000001"
	serverID := "89000000-0000-4000-8000-000000000001"
	if _, err := pool.Exec(ctx, `
		insert into identity.users (id, display_name, avatar_seed, is_anonymous)
		values ($1, 'MCP Rekey Test', $2, true)
	`, profileID, profileID); err != nil {
		t.Fatal(err)
	}
	scope := mcpExternalServerSecretScope(profileID)
	oldCipher := encryptScopedTestCiphertext(t, oldKey, "sk-mcp-test-secret", scope)
	if _, err := pool.Exec(ctx, `
		insert into platform.mcp_external_servers (id, profile_id, name, endpoint_url, auth_type, secret_enc)
		values ($1, $2, 'Test Server', 'https://mcp.example.com/v1', 'bearer', $3)
	`, serverID, profileID, oldCipher); err != nil {
		t.Fatal(err)
	}
	runner, err := NewRunner(NewPostgresStore(pool), 10)
	if err != nil {
		t.Fatal(err)
	}
	first, err := runner.Run(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var got Summary
	for _, s := range first {
		if s.Target == TargetMCPExternalServers {
			got = s
		}
	}
	if got.Scanned != 1 || got.Reencrypted != 1 {
		t.Fatalf("mcp rekey summary = %+v, want scanned=1 reencrypted=1", got)
	}
	var rotated []byte
	if err := pool.QueryRow(ctx, `select secret_enc from platform.mcp_external_servers where id = $1`, serverID).Scan(&rotated); err != nil {
		t.Fatal(err)
	}
	if bytes.Equal(rotated, oldCipher) {
		t.Fatal("mcp_external_servers.secret_enc was not rotated")
	}
	plain, err := sharedcrypto.DecryptSecretScoped(rotated, scope)
	if err != nil || plain != "sk-mcp-test-secret" {
		t.Fatalf("decrypt after rotation: plain=%q err=%v", plain, err)
	}
}

// newPostgresStoreInSchema reads every target from one schema (integration tests).
func newPostgresStoreInSchema(db transactionBeginner, schema string) *PostgresStore {
	return &PostgresStore{
		db:             db,
		schema:         schema,
		usersTable:     "profiles",
		jobSchema:      schema,
		crmOpsSchema:   schema,
		platformSchema: schema,
	}
}
