package credential

import (
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Signer holds the active Ed25519 signing key plus any retired public keys still
// published in the JWKS so historical credentials keep verifying after rotation.
//
// Env contract (mirrors linear-shared/crypto's SECRETS_ENCRYPTION_KEY pattern):
//
//	CREDENTIAL_SIGNING_KEY                 base64-std of a 32-byte Ed25519 seed (active)
//	CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS comma-separated base64-std 32-byte public keys
type Signer struct {
	priv       ed25519.PrivateKey
	kid        string
	publicKeys []publicKey // active first, then retired public-only keys
}

type publicKey struct {
	kid     string
	pub     ed25519.PublicKey
	retired bool
}

// SigningConfigured reports whether credential issuance is available.
func SigningConfigured() bool {
	_, err := signerFromEnv()
	return err == nil
}

func signerFromEnv() (*Signer, error) {
	return signerFrom(config.LoadCredentialSigning())
}

func signerFrom(cfg config.CredentialSigning) (*Signer, error) {
	if cfg.PreviousKey != "" {
		return nil, errors.New("CREDENTIAL_SIGNING_KEY_PREVIOUS is forbidden; convert retired seeds to CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS and destroy the seeds")
	}
	seed, err := decodeSeed(cfg.Key)
	if err != nil {
		return nil, err
	}
	priv := ed25519.NewKeyFromSeed(seed)
	pub := priv.Public().(ed25519.PublicKey)
	activeKID := ed25519Thumbprint(pub)

	keys := []publicKey{{kid: activeKID, pub: pub}}
	seen := map[string]struct{}{activeKID: {}}
	if retired := cfg.RetiredPublicKeys; retired != "" {
		for _, encoded := range strings.Split(retired, ",") {
			encoded = strings.TrimSpace(encoded)
			if encoded == "" {
				continue
			}
			p, decErr := decodePublicKey(encoded)
			if decErr != nil {
				return nil, fmt.Errorf("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS: %w", decErr)
			}
			kid := ed25519Thumbprint(p)
			if _, duplicate := seen[kid]; duplicate {
				return nil, fmt.Errorf("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS contains duplicate kid %s", kid)
			}
			seen[kid] = struct{}{}
			keys = append(keys, publicKey{kid: kid, pub: p, retired: true})
		}
	}
	return &Signer{priv: priv, kid: activeKID, publicKeys: keys}, nil
}

func decodePublicKey(raw string) (ed25519.PublicKey, error) {
	decoded, err := base64.StdEncoding.DecodeString(raw)
	if err != nil {
		return nil, fmt.Errorf("invalid base64: %w", err)
	}
	if len(decoded) != ed25519.PublicKeySize {
		return nil, fmt.Errorf("must decode to %d bytes, got %d", ed25519.PublicKeySize, len(decoded))
	}
	return ed25519.PublicKey(decoded), nil
}

func decodeSeed(raw string) (ed25519.PrivateKey, error) {
	if raw == "" {
		return nil, errors.New("CREDENTIAL_SIGNING_KEY not configured")
	}
	seed, err := base64.StdEncoding.DecodeString(raw)
	if err != nil {
		return nil, fmt.Errorf("CREDENTIAL_SIGNING_KEY invalid base64: %w", err)
	}
	if len(seed) != ed25519.SeedSize {
		return nil, fmt.Errorf("CREDENTIAL_SIGNING_KEY must decode to %d bytes, got %d", ed25519.SeedSize, len(seed))
	}
	return ed25519.PrivateKey(seed), nil
}

// KID returns the active key's JWK thumbprint (RFC 7638).
func (s *Signer) KID() string { return s.kid }

// SignCompactJWS produces a compact JWS (EdDSA) over the given canonical payload.
// The payload bytes are carried verbatim (base64url) so a verifier recovers the
// exact JCS document and can recompute its SHA-256 evidence hash.
func (s *Signer) SignCompactJWS(payload []byte) (string, error) {
	header := map[string]any{
		"alg": "EdDSA",
		"typ": "lb-cred+jws",
		"kid": s.kid,
	}
	headerJSON, err := canonicalJSON(header)
	if err != nil {
		return "", err
	}
	signingInput := b64url(headerJSON) + "." + b64url(payload)
	sig := ed25519.Sign(s.priv, []byte(signingInput))
	return signingInput + "." + b64url(sig), nil
}

// VerifyCompactJWS checks a compact JWS against the active published key and
// returns the recovered payload and matching kid. Retired keys deliberately
// require VerifyPersistedCredential instead of signature-only verification.
func (s *Signer) VerifyCompactJWS(token string) (payload []byte, kid string, err error) {
	payload, kid, retired, err := s.verifyCompactJWS(token)
	if err != nil {
		return nil, "", err
	}
	if retired {
		return nil, "", errors.New("retired credential key requires persisted record verification")
	}
	return payload, kid, nil
}

func (s *Signer) verifyCompactJWS(token string) (payload []byte, kid string, retired bool, err error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, "", false, errors.New("malformed compact JWS")
	}
	headerRaw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, "", false, fmt.Errorf("decode header: %w", err)
	}
	var header struct {
		Alg string `json:"alg"`
		Typ string `json:"typ"`
		KID string `json:"kid"`
	}
	if err := json.Unmarshal(headerRaw, &header); err != nil {
		return nil, "", false, fmt.Errorf("decode header JSON: %w", err)
	}
	if header.Alg != "EdDSA" || header.Typ != "lb-cred+jws" || header.KID == "" {
		return nil, "", false, errors.New("unsupported compact JWS header")
	}
	signingInput := parts[0] + "." + parts[1]
	payload, err = base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, "", false, fmt.Errorf("decode payload: %w", err)
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return nil, "", false, fmt.Errorf("decode signature: %w", err)
	}
	for _, k := range s.publicKeys {
		if k.kid == header.KID && ed25519.Verify(k.pub, []byte(signingInput), sig) {
			return payload, k.kid, k.retired, nil
		}
	}
	return nil, "", false, errors.New("signature does not verify against the declared published key")
}

// VerifyPersistedCredential verifies a database-backed public credential under
// either the active or a retired key. A retired key is accepted only through
// this persisted-record path because an exposed private key can mint arbitrary
// claims that remain signature-valid.
func (s *Signer) VerifyPersistedCredential(pc *PublicCredential) error {
	if pc == nil {
		return errors.New("persisted credential is required")
	}
	payload, kid, _, err := s.verifyCompactJWS(pc.JWS)
	if err != nil {
		return err
	}
	if kid != pc.SigningKeyID {
		return errors.New("persisted signing key id does not match JWS")
	}
	var claims struct {
		SchemaVersion   string          `json:"schemaVersion"`
		Issuer          string          `json:"issuer"`
		CredentialID    string          `json:"credentialId"`
		PublicSlug      string          `json:"publicSlug"`
		IssuedAt        string          `json:"issuedAt"`
		EvidenceHashHex string          `json:"evidenceHashHex"`
		Evidence        json.RawMessage `json:"evidence"`
		Holder          struct {
			ProfileID string `json:"profileId"`
		} `json:"holder"`
		Subject struct {
			Kind           string `json:"kind"`
			ID             string `json:"id"`
			ContentVersion string `json:"contentVersion"`
		} `json:"subject"`
	}
	if err := json.Unmarshal(payload, &claims); err != nil {
		return fmt.Errorf("decode credential claims: %w", err)
	}
	// PublicSlug is an access locator rather than immutable evidence: RotateSlug
	// intentionally changes the database lookup without rewriting the historical
	// JWS. Re-issuance signs the current locked slug, but verification only requires
	// the signed locator to be present.
	if claims.SchemaVersion != schemaVersion || claims.Issuer != issuerID ||
		claims.CredentialID == "" || claims.CredentialID != pc.credentialID ||
		claims.PublicSlug == "" || claims.Subject.Kind != pc.SubjectKind ||
		claims.Subject.ID != pc.SubjectID || claims.Subject.ContentVersion != pc.ContentVersion ||
		claims.Holder.ProfileID == "" || claims.Holder.ProfileID != pc.holderProfileID ||
		claims.EvidenceHashHex != pc.EvidenceHashHex || claims.IssuedAt != isoSeconds(&pc.IssuedAt) {
		return errors.New("signed claims do not match persisted credential")
	}
	claimEvidenceHash, err := canonicalEvidenceHash(claims.Evidence)
	if err != nil {
		return errors.New("signed credential evidence is invalid")
	}
	storedEvidenceHash, err := canonicalEvidenceValueHash(pc.Evidence)
	if err != nil || !bytes.Equal(claimEvidenceHash, storedEvidenceHash) ||
		!strings.EqualFold(hex.EncodeToString(claimEvidenceHash), claims.EvidenceHashHex) {
		return errors.New("signed credential evidence does not match its hash")
	}
	return nil
}

func canonicalEvidenceHash(raw json.RawMessage) ([]byte, error) {
	value, err := decodeCredentialJSON(raw)
	if err != nil {
		return nil, err
	}
	return canonicalEvidenceValueHash(value)
}

func decodeCredentialEvidence(raw []byte) (map[string]any, error) {
	value, err := decodeCredentialJSON(raw)
	if err != nil {
		return nil, err
	}
	evidence, ok := value.(map[string]any)
	if !ok {
		return nil, errors.New("credential evidence must be an object")
	}
	return evidence, nil
}

func decodeCredentialJSON(raw []byte) (any, error) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var value any
	if err := decoder.Decode(&value); err != nil {
		return nil, err
	}
	var trailing any
	if err := decoder.Decode(&trailing); !errors.Is(err, io.EOF) {
		return nil, errors.New("credential evidence must contain one JSON value")
	}
	return normalizeCredentialJSON(value)
}

func canonicalEvidenceValueHash(value any) ([]byte, error) {
	normalized, err := normalizeCredentialJSON(value)
	if err != nil {
		return nil, err
	}
	canonical, err := canonicalJSON(normalized)
	if err != nil {
		return nil, err
	}
	sum := sha256.Sum256(canonical)
	return sum[:], nil
}

func normalizeCredentialJSON(value any) (any, error) {
	switch v := value.(type) {
	case nil, string, bool, int64:
		return v, nil
	case json.Number:
		integer, err := v.Int64()
		if err != nil {
			return nil, errors.New("credential evidence numbers must be integers")
		}
		return integer, nil
	case []any:
		out := make([]any, len(v))
		for i := range v {
			normalized, err := normalizeCredentialJSON(v[i])
			if err != nil {
				return nil, err
			}
			out[i] = normalized
		}
		return out, nil
	case map[string]any:
		out := make(map[string]any, len(v))
		for key, item := range v {
			normalized, err := normalizeCredentialJSON(item)
			if err != nil {
				return nil, err
			}
			out[key] = normalized
		}
		return out, nil
	default:
		return nil, fmt.Errorf("unsupported credential evidence value %T", value)
	}
}

// JWKS publishes only the active key in the standard keys array. Retired public
// keys remain available in retiredKeys for persisted-record historical
// verification; generic signature-only JWKS clients cannot accidentally trust a
// compromised retired key.
func (s *Signer) JWKS() map[string]any {
	keys := make([]map[string]any, 0, 1)
	retiredKeys := make([]map[string]any, 0, len(s.publicKeys)-1)
	for _, k := range s.publicKeys {
		jwk := map[string]any{
			"kty": "OKP",
			"crv": "Ed25519",
			"x":   b64url(k.pub),
			"kid": k.kid,
			"use": "sig",
			"alg": "EdDSA",
		}
		if k.retired {
			jwk["linearbitsVerification"] = "persisted-record-required"
			retiredKeys = append(retiredKeys, jwk)
		} else {
			keys = append(keys, jwk)
		}
	}
	out := map[string]any{"keys": keys}
	if len(retiredKeys) > 0 {
		out["retiredKeys"] = retiredKeys
	}
	return out
}

// ed25519Thumbprint is the RFC 7638 JWK thumbprint for an OKP/Ed25519 key: the
// SHA-256 of the canonical JWK with members {crv, kty, x}, base64url-encoded.
func ed25519Thumbprint(pub ed25519.PublicKey) string {
	jwk := map[string]any{
		"crv": "Ed25519",
		"kty": "OKP",
		"x":   b64url(pub),
	}
	canonical, err := canonicalJSON(jwk)
	if err != nil {
		// The input is a fixed ASCII-keyed map; canonicalization cannot fail.
		panic(err)
	}
	sum := sha256.Sum256(canonical)
	return b64url(sum[:])
}

func b64url(b []byte) string {
	return base64.RawURLEncoding.EncodeToString(b)
}
