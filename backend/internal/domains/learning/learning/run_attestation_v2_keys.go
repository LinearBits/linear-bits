package learning

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
)

// certifiedRunnerLanguages is the set the trusted judge actually signs results
// for. The source of truth is linear-learn's judge bundle
// (server/judge/generated/judge-bundle.json, mirrored to the client as
// src/lib/run/judgeSupport.generated.ts); every problem in it certifies some
// subset of these three.
//
// This list used to also name javascript, typescript, cpp and rust. Nothing
// could ever sign a result in one of them, so a challenge minted for one was a
// row the learner could never redeem — a 409 several seconds later instead of
// the 400 the request deserved. Widen this only together with the bundle:
// TestCertifiedRunnerLanguages pins the pair.
var certifiedRunnerLanguages = map[string]bool{
	"go":     true,
	"java":   true,
	"python": true,
}

func validRunnerLanguage(language string) bool {
	return certifiedRunnerLanguages[language]
}

func validSHA256Hex(value string) bool {
	if len(value) != sha256.Size*2 || strings.ToLower(value) != value {
		return false
	}
	decoded, err := hex.DecodeString(value)
	return err == nil && len(decoded) == sha256.Size
}

func decodeRunKey(raw string, size int) ([]byte, error) {
	decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(raw))
	if err != nil {
		decoded, err = base64.RawStdEncoding.DecodeString(strings.TrimSpace(raw))
	}
	if err != nil {
		return nil, errors.New("invalid base64")
	}
	if len(decoded) != size {
		return nil, fmt.Errorf("must decode to %d bytes", size)
	}
	return decoded, nil
}

func parseRunPublicKeys(raw string) (map[string]ed25519.PublicKey, error) {
	keys := make(map[string]ed25519.PublicKey)
	for _, entry := range strings.Split(raw, ",") {
		entry = strings.TrimSpace(entry)
		if entry == "" {
			continue
		}
		separator := strings.IndexByte(entry, ':')
		if separator < 0 {
			separator = strings.IndexByte(entry, '=')
		}
		if separator <= 0 || separator == len(entry)-1 {
			return nil, errors.New("expected kid:base64-public-key")
		}
		kid := strings.TrimSpace(entry[:separator])
		if err := validateRunKID(kid); err != nil {
			return nil, err
		}
		if _, exists := keys[kid]; exists {
			return nil, fmt.Errorf("duplicate kid %q", kid)
		}
		if len(keys) >= 8 {
			return nil, errors.New("at most 8 public keys supported")
		}
		decoded, err := decodeRunKey(strings.TrimSpace(entry[separator+1:]), ed25519.PublicKeySize)
		if err != nil {
			return nil, fmt.Errorf("kid %q: %w", kid, err)
		}
		keys[kid] = ed25519.PublicKey(decoded)
	}
	if len(keys) == 0 {
		return nil, errors.New("at least one public key required")
	}
	return keys, nil
}

func validateRunKID(kid string) error {
	if kid == "" || len(kid) > 64 {
		return errors.New("kid must be 1-64 URL-safe characters")
	}
	for _, r := range kid {
		if !((r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') ||
			(r >= '0' && r <= '9') || r == '.' || r == '_' || r == '-') {
			return errors.New("kid must be 1-64 URL-safe characters")
		}
	}
	return nil
}
