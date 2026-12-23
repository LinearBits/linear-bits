package profile

import (
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/crypto"
)

const aiModelProfileID = "30000000-0000-4000-8000-000000000390"

func TestAIModelUpdateKeepsTheKeyThatWasVerified(t *testing.T) {
	t.Setenv("SECRETS_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
	ctx, pool := integrationPool(t)
	cleanup := func() { _, _ = pool.Exec(ctx, `delete from public.profiles where id = $1`, aiModelProfileID) }
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
		insert into public.profiles (id, email, display_name, is_anonymous)
		values ($1, 'ai-model-check@example.test', 'AI Model Check', false)
	`, aiModelProfileID); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool), testPrivacyPlan(t))
	firstKey := "sk-original-1234567890"
	secondKey := "sk-replaced-1234567890"
	if err := repo.SaveAIProviderForProfile(ctx, aiModelProfileID, "openai", firstKey, "gpt-4o", false); err != nil {
		t.Fatal(err)
	}
	if err := repo.UpdateAIProviderModelForProfile(ctx, aiModelProfileID, "openai", "gpt-4.1", firstKey); err != nil {
		t.Fatal(err)
	}
	if err := repo.SaveAIProviderForProfile(ctx, aiModelProfileID, "openai", secondKey, "gpt-4o", false); err != nil {
		t.Fatal(err)
	}
	if err := repo.UpdateAIProviderModelForProfile(ctx, aiModelProfileID, "openai", "gpt-4.2", firstKey); !errors.Is(err, errAIProviderChanged) {
		t.Fatalf("old key update error = %v, want key changed", err)
	}
	credential, configured, err := repo.GetAIProviderForProfile(ctx, aiModelProfileID, "openai")
	if err != nil || !configured || credential.APIKey != secondKey || credential.Model != "gpt-4o" {
		t.Fatalf("replacement credential changed by stale model request: configured=%t model=%q error=%v", configured, credential.Model, err)
	}
	if err := repo.UpdateAIProviderModelForProfile(ctx, aiModelProfileID, "openai", "gpt-4.2", secondKey); err != nil {
		t.Fatal(err)
	}
	credential, configured, err = repo.GetAIProviderForProfile(ctx, aiModelProfileID, "openai")
	if err != nil || !configured || credential.APIKey != secondKey || credential.Model != "gpt-4.2" {
		t.Fatalf("validated replacement key was not updated: configured=%t model=%q error=%v", configured, credential.Model, err)
	}
	var stored []byte
	if err := pool.QueryRow(ctx, `select api_key_enc from public.profile_ai_integrations where profile_id = $1 and provider = 'openai'`, aiModelProfileID).Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if _, err := crypto.DecryptSecretScoped(stored, aiCredentialScope("30000000-0000-4000-8000-000000000391", "openai")); err == nil {
		t.Fatal("stored AI credential accepted another profile's scope")
	}
	if _, err := crypto.DecryptSecretScoped(stored, aiCredentialScope(aiModelProfileID, "anthropic")); err == nil {
		t.Fatal("stored AI credential accepted another provider's scope")
	}
	if key, ok, err := repo.GetOpenAIKeyForProfile(ctx, aiModelProfileID); err != nil || !ok || key != secondKey {
		t.Fatalf("GetOpenAIKeyForProfile = (%q, %v, %v), want %q", key, ok, err, secondKey)
	}
	legacy, err := crypto.EncryptSecret("sk-legacy-1234567890")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `update public.profiles set openai_api_key_enc = $2 where id = $1`, aiModelProfileID, legacy); err != nil {
		t.Fatal(err)
	}
	if key, ok, err := repo.GetOpenAIKeyForProfile(ctx, aiModelProfileID); err != nil || !ok || key != "sk-legacy-1234567890" {
		t.Fatalf("legacy GetOpenAIKeyForProfile = (%q, %v, %v)", key, ok, err)
	}
}
