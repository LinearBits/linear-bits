package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"
)

// SecretBoxKeySize is the required length of the application encryption key and
// every HKDF-derived purpose key.
const SecretBoxKeySize = 32

// SecretBoxPrefix starts every sealed value so sealed text can be recognized
// (and scrubbed from logs) without decrypting it.
const SecretBoxPrefix = "enc:v1:"

// ErrSecretBoxOpen is returned when a sealed value is malformed or fails
// authentication (wrong key, wrong associated data, wrong purpose, or tampering).
var ErrSecretBoxOpen = errors.New("secretbox: value cannot be decrypted")

// DerivePurposeKey derives a SecretBoxKeySize-byte key for purpose from appKey
// using HKDF-SHA256 with info "linearbits/<purpose>". It panics if appKey has
// the wrong length or purpose is empty.
func DerivePurposeKey(appKey []byte, purpose string) []byte {
	if len(appKey) != SecretBoxKeySize {
		panic(fmt.Sprintf("secretbox: application key must be %d bytes, got %d", SecretBoxKeySize, len(appKey)))
	}
	if purpose == "" {
		panic("secretbox: purpose is required")
	}
	out, err := hkdf.Key(sha256.New, appKey, nil, "linearbits/"+purpose, SecretBoxKeySize)
	if err != nil {
		panic(fmt.Sprintf("secretbox: derive key: %v", err))
	}
	return out
}

// SecretBox seals and opens values with AES-256-GCM under a purpose-derived key
// and optional previous keys for zero-downtime key rotation.
type SecretBox struct {
	aead cipher.AEAD
	prev []cipher.AEAD
}

func newPurposeAEAD(appKey []byte, purpose string) cipher.AEAD {
	block, err := aes.NewCipher(DerivePurposeKey(appKey, purpose))
	if err != nil {
		panic(fmt.Sprintf("secretbox: %v", err))
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		panic(fmt.Sprintf("secretbox: %v", err))
	}
	return aead
}

// NewSecretBox returns a SecretBox derived from appKey for purpose.
func NewSecretBox(appKey []byte, purpose string) *SecretBox {
	return &SecretBox{aead: newPurposeAEAD(appKey, purpose)}
}

// NewSecretBoxWithRotation returns a SecretBox that seals with appKey and opens
// against appKey followed by previousKeys (each derived for the same purpose).
func NewSecretBoxWithRotation(appKey []byte, previousKeys [][]byte, purpose string) *SecretBox {
	var prev []cipher.AEAD
	if len(previousKeys) > 0 {
		prev = make([]cipher.AEAD, 0, len(previousKeys))
		for _, k := range previousKeys {
			prev = append(prev, newPurposeAEAD(k, purpose))
		}
	}
	return &SecretBox{
		aead: newPurposeAEAD(appKey, purpose),
		prev: prev,
	}
}

// Seal encrypts plaintext and binds it to aad (for example the owning company
// ID), which Open must be given again. Output is printable enc:v1: text.
func (b *SecretBox) Seal(plaintext, aad string) (string, error) {
	nonce := make([]byte, b.aead.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", fmt.Errorf("secretbox: nonce: %w", err)
	}
	sealed := b.aead.Seal(nonce, nonce, []byte(plaintext), []byte(aad))
	return SecretBoxPrefix + base64.StdEncoding.EncodeToString(sealed), nil
}

// Open decrypts a value produced by Seal with the same aad, trying the active
// key first and then any configured previous keys.
func (b *SecretBox) Open(sealed, aad string) (string, error) {
	rest, ok := strings.CutPrefix(sealed, SecretBoxPrefix)
	if !ok {
		return "", ErrSecretBoxOpen
	}
	raw, err := base64.StdEncoding.DecodeString(rest)
	if err != nil {
		return "", ErrSecretBoxOpen
	}
	if plain, ok := openWithAEAD(b.aead, raw, aad); ok {
		return plain, nil
	}
	for _, candidate := range b.prev {
		if plain, ok := openWithAEAD(candidate, raw, aad); ok {
			return plain, nil
		}
	}
	return "", ErrSecretBoxOpen
}

// Reencrypt verifies sealed against the active/previous keys and re-seals with
// the active key only when a previous key was needed.
func (b *SecretBox) Reencrypt(sealed, aad string) (string, bool, error) {
	rest, ok := strings.CutPrefix(sealed, SecretBoxPrefix)
	if !ok {
		return "", false, ErrSecretBoxOpen
	}
	raw, err := base64.StdEncoding.DecodeString(rest)
	if err != nil {
		return "", false, ErrSecretBoxOpen
	}
	if _, ok := openWithAEAD(b.aead, raw, aad); ok {
		return sealed, false, nil
	}
	for _, candidate := range b.prev {
		if plain, ok := openWithAEAD(candidate, raw, aad); ok {
			next, err := b.Seal(plain, aad)
			if err != nil {
				return "", false, err
			}
			return next, true, nil
		}
	}
	return "", false, ErrSecretBoxOpen
}

func openWithAEAD(aead cipher.AEAD, raw []byte, aad string) (string, bool) {
	ns := aead.NonceSize()
	if len(raw) < ns {
		return "", false
	}
	plain, err := aead.Open(nil, raw[:ns], raw[ns:], []byte(aad))
	if err != nil {
		return "", false
	}
	return string(plain), true
}

// IsSecretBoxSealed reports whether s has the form Seal produces.
func IsSecretBoxSealed(s string) bool { return strings.HasPrefix(s, SecretBoxPrefix) }
