package profile

import (
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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
	if err := repo.SetAIProviderForProfile(ctx, aiModelProfileID, "openai", firstKey, "gpt-4o", false); err != nil {
		t.Fatal(err)
	}
	if err := repo.UpdateAIProviderModelForProfile(ctx, aiModelProfileID, "openai", "gpt-4.1", firstKey); err != nil {
		t.Fatal(err)
	}
	if err := repo.SetAIProviderForProfile(ctx, aiModelProfileID, "openai", secondKey, "gpt-4o", false); err != nil {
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
}
