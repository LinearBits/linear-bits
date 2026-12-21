package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"sync"
	"unicode"
)

var scopedSecretMagic = []byte{'L', 'J', 'S', 1}

type cachedSecretsRing struct {
	raw        string
	prevRaw    string
	key        []byte
	keyFP      [8]byte
	prev       [][]byte
	prevFPs    [][8]byte
}

var (
	secretsCacheMu sync.RWMutex
	secretsCache   cachedSecretsRing
)

func loadSecretsKey() ([]byte, [][]byte, error) {
	ring, err := loadSecretsRing()
	if err != nil {
		return nil, nil, err
	}
	key := append([]byte(nil), ring.key...)
	var prev [][]byte
	if len(ring.prev) > 0 {
		prev = make([][]byte, len(ring.prev))
		for i, k := range ring.prev {
			prev[i] = append([]byte(nil), k...)
		}
	}
	return key, prev, nil
}

func loadSecretsRing() (cachedSecretsRing, error) {
	raw := strings.TrimSpace(os.Getenv("SECRETS_ENCRYPTION_KEY"))
	prevRaw := strings.TrimSpace(os.Getenv("SECRETS_ENCRYPTION_KEY_PREVIOUS"))

	secretsCacheMu.RLock()
	cached := secretsCache
	secretsCacheMu.RUnlock()
	if cached.key != nil && cached.raw == raw && cached.prevRaw == prevRaw {
		return cached, nil
	}
	return secretsKeysFromEnvironment(raw, prevRaw)
}

// SecretsEncryptionConfigured reports whether per-user secret storage is available.
func SecretsEncryptionConfigured() bool {
	_, err := loadSecretsRing()
	return err == nil
}

// SecretsKeyRotationConfigured reports whether the active key and at least one
// distinct previous key form a valid rotation key ring.
func SecretsKeyRotationConfigured() bool {
	ring, err := loadSecretsRing()
	if err != nil {
		return false
	}
	for _, candidate := range ring.prev {
		if !equalBytes(ring.key, candidate) {
			return true
		}
	}
	return false
}

func secretsKeysFromEnvironment(raw, previousRaw string) (cachedSecretsRing, error) {
	if raw == "" {
		return cachedSecretsRing{}, errors.New("SECRETS_ENCRYPTION_KEY not configured")
	}
	key, err := base64.StdEncoding.DecodeString(raw)
	if err != nil {
		return cachedSecretsRing{}, fmt.Errorf("SECRETS_ENCRYPTION_KEY: invalid base64: %w", err)
	}
	if len(key) != 32 {
		return cachedSecretsRing{}, fmt.Errorf("SECRETS_ENCRYPTION_KEY must decode to 32 bytes, got %d", len(key))
	}
	sum := sha256.Sum256(key)
	var fp [8]byte
	copy(fp[:], sum[:8])
	ring := cachedSecretsRing{
		raw:     raw,
		prevRaw: previousRaw,
		key:     key,
		keyFP:   fp,
	}
	if previousRaw != "" {
		previous := make([][]byte, 0, strings.Count(previousRaw, ",")+1)
		prevFPs := make([][8]byte, 0, strings.Count(previousRaw, ",")+1)
		for _, encoded := range strings.Split(previousRaw, ",") {
			candidate, decodeErr := base64.StdEncoding.DecodeString(strings.TrimSpace(encoded))
			if decodeErr != nil || len(candidate) != 32 {
				return cachedSecretsRing{}, errors.New("SECRETS_ENCRYPTION_KEY_PREVIOUS contains an invalid 32-byte base64 key")
			}
			psum := sha256.Sum256(candidate)
			var pfp [8]byte
			copy(pfp[:], psum[:8])
			previous = append(previous, candidate)
			prevFPs = append(prevFPs, pfp)
		}
		ring.prev = previous
		ring.prevFPs = prevFPs
	}
	secretsCacheMu.Lock()
	secretsCache = ring
	secretsCacheMu.Unlock()
	return ring, nil
}

// EncryptSecret encrypts plaintext with AES-256-GCM. Output is nonce || ciphertext+tag.
func EncryptSecret(plaintext string) ([]byte, error) {
	key, _, err := loadSecretsKey()
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	out := make([]byte, 0, len(nonce)+len(plaintext)+gcm.Overhead())
	out = append(out, nonce...)
	out = gcm.Seal(out, nonce, []byte(plaintext), nil)
	return out, nil
}

// DecryptSecret decrypts a value produced by EncryptSecret.
func DecryptSecret(ciphertext []byte) (string, error) {
	key, previousKeys, err := loadSecretsKey()
	if err != nil {
		return "", err
	}
	keys := append([][]byte{key}, previousKeys...)
	var lastErr error
	for _, candidate := range keys {
		plaintext, decryptErr := decryptAESGCM(candidate, ciphertext, nil)
		if decryptErr == nil {
			return plaintext, nil
		}
		lastErr = decryptErr
	}
	return "", lastErr
}

// ReencryptSecret verifies ciphertext against the configured key ring and
// rewrites it only when a previous key was required. The boolean reports
// whether a new active-key ciphertext was produced.
func ReencryptSecret(ciphertext []byte) ([]byte, bool, error) {
	key, previousKeys, err := loadSecretsKey()
	if err != nil {
		return nil, false, err
	}
	if _, err := decryptAESGCM(key, ciphertext, nil); err == nil {
		return append([]byte(nil), ciphertext...), false, nil
	}
	var lastErr error
	for _, candidate := range previousKeys {
		plaintext, decryptErr := decryptAESGCM(candidate, ciphertext, nil)
		if decryptErr != nil {
			lastErr = decryptErr
			continue
		}
		reencrypted, encryptErr := EncryptSecret(plaintext)
		if encryptErr != nil {
			return nil, false, encryptErr
		}
		return reencrypted, true, nil
	}
	if lastErr == nil {
		lastErr = errors.New("secret encryption key unavailable")
	}
	return nil, false, lastErr
}

func decryptAESGCM(key, ciphertext, additionalData []byte) (string, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonceSize := gcm.NonceSize()
	if len(ciphertext) < nonceSize {
		return "", errors.New("ciphertext too short")
	}
	nonce, enc := ciphertext[:nonceSize], ciphertext[nonceSize:]
	plain, err := gcm.Open(nil, nonce, enc, additionalData)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

// EncryptSecretScoped emits a versioned envelope bound to a tenant/provider
// scope. The embedded key fingerprint permits safe key rotation without
// exposing key material.
func EncryptSecretScoped(plaintext, scope string) ([]byte, error) {
	if strings.TrimSpace(scope) == "" || len(scope) > 512 {
		return nil, errors.New("secret scope invalid")
	}
	ring, err := loadSecretsRing()
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(ring.key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	out := make([]byte, 0, len(scopedSecretMagic)+8+len(nonce)+len(plaintext)+gcm.Overhead())
	out = append(out, scopedSecretMagic...)
	out = append(out, ring.keyFP[:]...)
	out = append(out, nonce...)
	out = gcm.Seal(out, nonce, []byte(plaintext), []byte(scope))
	return out, nil
}

// DecryptSecretScoped opens a scoped envelope. Legacy unversioned ciphertext is
// accepted during migration and is tried against the active and previous keys.
func DecryptSecretScoped(ciphertext []byte, scope string) (string, error) {
	if strings.TrimSpace(scope) == "" || len(scope) > 512 {
		return "", errors.New("secret scope invalid")
	}
	ring, err := loadSecretsRing()
	if err != nil {
		return "", err
	}
	if len(ciphertext) < len(scopedSecretMagic)+8 || !equalBytes(ciphertext[:len(scopedSecretMagic)], scopedSecretMagic) {
		return DecryptSecret(ciphertext)
	}
	fingerprint := ciphertext[len(scopedSecretMagic) : len(scopedSecretMagic)+8]
	payload := ciphertext[len(scopedSecretMagic)+8:]
	if equalBytes(fingerprint, ring.keyFP[:]) {
		return decryptAESGCM(ring.key, payload, []byte(scope))
	}
	for i, candidate := range ring.prev {
		if !equalBytes(fingerprint, ring.prevFPs[i][:]) {
			continue
		}
		return decryptAESGCM(candidate, payload, []byte(scope))
	}
	return "", errors.New("secret encryption key unavailable")
}

// ReencryptSecretScoped verifies a scoped envelope against the configured key
// ring and rewrites previous-key or legacy unscoped ciphertext with the active
// key and scope. Active scoped envelopes are returned unchanged.
func ReencryptSecretScoped(ciphertext []byte, scope string) ([]byte, bool, error) {
	if strings.TrimSpace(scope) == "" || len(scope) > 512 {
		return nil, false, errors.New("secret scope invalid")
	}
	ring, err := loadSecretsRing()
	if err != nil {
		return nil, false, err
	}
	key, previousKeys := ring.key, ring.prev
	if len(ciphertext) < len(scopedSecretMagic)+8 || !equalBytes(ciphertext[:len(scopedSecretMagic)], scopedSecretMagic) {
		plaintext, decryptErr := decryptAESGCM(key, ciphertext, nil)
		if decryptErr == nil {
			reencrypted, encryptErr := EncryptSecretScoped(plaintext, scope)
			return reencrypted, encryptErr == nil, encryptErr
		}
		var lastErr = decryptErr
		for _, candidate := range previousKeys {
			plaintext, decryptErr = decryptAESGCM(candidate, ciphertext, nil)
			if decryptErr != nil {
				lastErr = decryptErr
				continue
			}
			reencrypted, encryptErr := EncryptSecretScoped(plaintext, scope)
			return reencrypted, encryptErr == nil, encryptErr
		}
		return nil, false, lastErr
	}

	fingerprint := ciphertext[len(scopedSecretMagic) : len(scopedSecretMagic)+8]
	payload := ciphertext[len(scopedSecretMagic)+8:]
	if equalBytes(fingerprint, ring.keyFP[:]) {
		if _, err := decryptAESGCM(key, payload, []byte(scope)); err != nil {
			return nil, false, err
		}
		return append([]byte(nil), ciphertext...), false, nil
	}
	for i, candidate := range previousKeys {
		if !equalBytes(fingerprint, ring.prevFPs[i][:]) {
			continue
		}
		plaintext, decryptErr := decryptAESGCM(candidate, payload, []byte(scope))
		if decryptErr != nil {
			return nil, false, decryptErr
		}
		reencrypted, encryptErr := EncryptSecretScoped(plaintext, scope)
		if encryptErr != nil {
			return nil, false, encryptErr
		}
		return reencrypted, true, nil
	}
	return nil, false, errors.New("secret encryption key unavailable")
}

func equalBytes(left, right []byte) bool {
	if len(left) != len(right) {
		return false
	}
	var difference byte
	for index := range left {
		difference |= left[index] ^ right[index]
	}
	return difference == 0
}

// SecretHint returns a safe suffix for display without exposing a provider key.
func SecretHint(key string) string {
	key = strings.TrimSpace(key)
	runes := []rune(key)
	if len(runes) == 0 {
		return ""
	}
	if len(runes) <= 4 {
		return "••••"
	}
	return string(runes[len(runes)-4:])
}

// OpenAIKeyHint is retained for the legacy OpenAI-only integration response.
func OpenAIKeyHint(key string) string { return SecretHint(key) }

// ValidateProviderAPIKey performs provider-neutral safety checks before a
// credential is encrypted. Provider keys are opaque and their prefixes can
// change, so validation deliberately avoids brittle vendor-specific formats.
// Local/custom OpenAI-compatible providers may omit the key or use short tokens.
func ValidateProviderAPIKey(provider string, key string) error {
	key = strings.TrimSpace(key)
	provider = strings.ToLower(strings.TrimSpace(provider))
	optionalKey := provider == "ollama" || provider == "lmstudio" || provider == "custom"
	if key == "" {
		if optionalKey {
			return nil
		}
		return errors.New("API key length invalid")
	}
	minLen := 16
	if optionalKey {
		minLen = 1
	}
	if len(key) < minLen || len(key) > 512 {
		return errors.New("API key length invalid")
	}
	if strings.IndexFunc(key, func(r rune) bool { return unicode.IsSpace(r) || unicode.IsControl(r) }) >= 0 {
		return errors.New("API key must not contain whitespace")
	}
	return nil
}

// ValidateOpenAIAPIKey performs basic format checks before storage.
func ValidateOpenAIAPIKey(key string) error {
	key = strings.TrimSpace(key)
	if key == "" {
		return nil
	}
	if !strings.HasPrefix(key, "sk-") {
		return errors.New("OpenAI API key must start with sk-")
	}
	if len(key) < 20 || len(key) > 200 {
		return errors.New("OpenAI API key length invalid")
	}
	return nil
}
