package crypto

import (
	"encoding/base64"
	"testing"
)

func TestEncryptDecryptSecretRoundTrip(t *testing.T) {
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i + 1)
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(key))

	plain := "sk-test-key-abcdefghijklmnopqrstuvwxyz"
	enc, err := EncryptSecret(plain)
	if err != nil {
		t.Fatalf("encrypt: %v", err)
	}
	got, err := DecryptSecret(enc)
	if err != nil {
		t.Fatalf("decrypt: %v", err)
	}
	if got != plain {
		t.Fatalf("round trip = %q, want %q", got, plain)
	}
}

func TestScopedSecretBindsScopeAndSupportsRotation(t *testing.T) {
	oldKey := make([]byte, 32)
	for index := range oldKey {
		oldKey[index] = byte(index + 1)
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(oldKey))
	encrypted, err := EncryptSecretScoped("refresh-token", "profile-1/storage/google_drive")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := DecryptSecretScoped(encrypted, "profile-2/storage/google_drive"); err == nil {
		t.Fatal("ciphertext replay across scopes was accepted")
	}

	newKey := make([]byte, 32)
	for index := range newKey {
		newKey[index] = byte(200 - index)
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))
	decrypted, err := DecryptSecretScoped(encrypted, "profile-1/storage/google_drive")
	if err != nil || decrypted != "refresh-token" {
		t.Fatalf("rotated decrypt=%q err=%v", decrypted, err)
	}
}

func TestReencryptSecretIsIdempotentAfterRotation(t *testing.T) {
	oldKey := make([]byte, 32)
	for index := range oldKey {
		oldKey[index] = byte(index + 11)
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(oldKey))
	original, err := EncryptSecret("opaque-test-payload")
	if err != nil {
		t.Fatal(err)
	}

	newKey := make([]byte, 32)
	for index := range newKey {
		newKey[index] = byte(240 - index)
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))
	reencrypted, changed, err := ReencryptSecret(original)
	if err != nil || !changed {
		t.Fatalf("first re-encryption changed=%v err=%v", changed, err)
	}
	plaintext, err := DecryptSecret(reencrypted)
	if err != nil || plaintext != "opaque-test-payload" {
		t.Fatalf("decrypt after re-encryption failed: %v", err)
	}
	again, changed, err := ReencryptSecret(reencrypted)
	if err != nil || changed {
		t.Fatalf("second re-encryption changed=%v err=%v", changed, err)
	}
	if string(again) != string(reencrypted) {
		t.Fatal("active ciphertext changed on idempotent pass")
	}
}

func TestSecretsKeyRotationConfiguredRequiresDistinctPreviousKey(t *testing.T) {
	key := make([]byte, 32)
	for index := range key {
		key[index] = byte(index + 1)
	}
	encoded := base64.StdEncoding.EncodeToString(key)
	t.Setenv("SECRETS_ENCRYPTION_KEY", encoded)
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", encoded)
	if SecretsKeyRotationConfigured() {
		t.Fatal("identical active and previous keys accepted as a rotation")
	}
	previous := append([]byte(nil), key...)
	previous[0]++
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(previous))
	if !SecretsKeyRotationConfigured() {
		t.Fatal("valid distinct previous key rejected")
	}
}

func TestReencryptSecretScopedUpgradesLegacyAndIsIdempotent(t *testing.T) {
	oldKey := make([]byte, 32)
	for index := range oldKey {
		oldKey[index] = byte(index + 31)
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(oldKey))
	legacy, err := EncryptSecret("opaque-test-payload")
	if err != nil {
		t.Fatal(err)
	}

	newKey := make([]byte, 32)
	for index := range newKey {
		newKey[index] = byte(180 - index)
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))
	scope := "profile/profile-id/storage/provider-id"
	reencrypted, changed, err := ReencryptSecretScoped(legacy, scope)
	if err != nil || !changed {
		t.Fatalf("legacy upgrade changed=%v err=%v", changed, err)
	}
	plaintext, err := DecryptSecretScoped(reencrypted, scope)
	if err != nil || plaintext != "opaque-test-payload" {
		t.Fatalf("scoped decrypt after upgrade failed: %v", err)
	}
	again, changed, err := ReencryptSecretScoped(reencrypted, scope)
	if err != nil || changed {
		t.Fatalf("second scoped re-encryption changed=%v err=%v", changed, err)
	}
	if string(again) != string(reencrypted) {
		t.Fatal("active scoped ciphertext changed on idempotent pass")
	}
}

func TestReencryptSecretScopedRotatesPreviousScopedKey(t *testing.T) {
	oldKey := make([]byte, 32)
	for index := range oldKey {
		oldKey[index] = byte(index + 41)
	}
	scope := "profile/profile-id/storage/provider-id"
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(oldKey))
	original, err := EncryptSecretScoped("opaque-test-payload", scope)
	if err != nil {
		t.Fatal(err)
	}

	newKey := make([]byte, 32)
	for index := range newKey {
		newKey[index] = byte(160 - index)
	}
	t.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(newKey))
	t.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(oldKey))
	reencrypted, changed, err := ReencryptSecretScoped(original, scope)
	if err != nil || !changed {
		t.Fatalf("scoped rotation changed=%v err=%v", changed, err)
	}
	plaintext, err := DecryptSecretScoped(reencrypted, scope)
	if err != nil || plaintext != "opaque-test-payload" {
		t.Fatalf("scoped decrypt after rotation failed: %v", err)
	}
	if _, changed, err := ReencryptSecretScoped(reencrypted, scope); err != nil || changed {
		t.Fatalf("second scoped rotation changed=%v err=%v", changed, err)
	}
}

func TestValidateOpenAIAPIKey(t *testing.T) {
	if err := ValidateOpenAIAPIKey(""); err != nil {
		t.Fatalf("empty should be allowed: %v", err)
	}
	if err := ValidateOpenAIAPIKey("sk-" + string(make([]byte, 20))); err != nil {
		t.Fatalf("valid key rejected: %v", err)
	}
	if err := ValidateOpenAIAPIKey("bad-key"); err == nil {
		t.Fatal("expected prefix error")
	}
}

func TestOpenAIKeyHint(t *testing.T) {
	if OpenAIKeyHint("sk-abcdef1234") != "1234" {
		t.Fatalf("hint = %q", OpenAIKeyHint("sk-abcdef1234"))
	}
}

func TestSecretHintUsesRunes(t *testing.T) {
	if got := SecretHint("secret-🔐éxy"); got != "🔐éxy" {
		t.Fatalf("hint = %q", got)
	}
}

func TestValidateProviderAPIKey(t *testing.T) {
	if err := ValidateProviderAPIKey("gemini", "AIza-valid-provider-key-123456"); err != nil {
		t.Fatalf("valid provider key rejected: %v", err)
	}
	if err := ValidateProviderAPIKey("mistral", "short"); err == nil {
		t.Fatal("expected short key error")
	}
	if err := ValidateProviderAPIKey("groq", "provider key with whitespace"); err == nil {
		t.Fatal("expected whitespace error")
	}
}

func BenchmarkEncryptDecryptSecret(b *testing.B) {
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i + 1)
	}
	b.Setenv("SECRETS_ENCRYPTION_KEY", base64.StdEncoding.EncodeToString(key))
	b.Setenv("SECRETS_ENCRYPTION_KEY_PREVIOUS", "")
	plain := "sk-bench-key-0123456789abcdef0123456789abcdef"

	b.Run("EncryptSecret", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			if _, err := EncryptSecret(plain); err != nil {
				b.Fatal(err)
			}
		}
	})

	enc, err := EncryptSecret(plain)
	if err != nil {
		b.Fatal(err)
	}
	b.Run("DecryptSecret", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			if _, err := DecryptSecret(enc); err != nil {
				b.Fatal(err)
			}
		}
	})

	b.Run("EncryptSecretScoped", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			if _, err := EncryptSecretScoped(plain, "profile-1/storage/google_drive"); err != nil {
				b.Fatal(err)
			}
		}
	})
}
