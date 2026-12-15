package credential

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"net/http"
	"strings"
	"testing"
	"time"
)

func newTestSigner(t *testing.T) *Signer {
	t.Helper()
	seed := make([]byte, ed25519.SeedSize)
	if _, err := rand.Read(seed); err != nil {
		t.Fatal(err)
	}
	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seed))
	t.Setenv("CREDENTIAL_SIGNING_KEY_PREVIOUS", "")
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", "")
	s, err := signerFromEnv()
	if err != nil {
		t.Fatalf("signerFromEnv: %v", err)
	}
	return s
}

func TestSignVerifyRoundTrip(t *testing.T) {
	s := newTestSigner(t)
	payload, err := canonicalJSON(map[string]any{"a": int64(1), "b": "x"})
	if err != nil {
		t.Fatal(err)
	}
	jws, err := s.SignCompactJWS(payload)
	if err != nil {
		t.Fatalf("sign: %v", err)
	}
	got, kid, err := s.VerifyCompactJWS(jws)
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	if string(got) != string(payload) {
		t.Fatalf("payload mismatch: %s vs %s", got, payload)
	}
	if kid != s.KID() {
		t.Fatalf("kid mismatch: %s vs %s", kid, s.KID())
	}
}

func TestVerifyRejectsTamper(t *testing.T) {
	s := newTestSigner(t)
	payload, _ := canonicalJSON(map[string]any{"a": int64(1)})
	jws, _ := s.SignCompactJWS(payload)
	// Flip the FIRST signature character — it carries 6 significant bits, so the
	// decoded signature bytes genuinely change. (Flipping the last char would only
	// touch padding bits, which Go's non-strict base64 decoder discards.)
	parts := strings.Split(jws, ".")
	sig := []byte(parts[2])
	if sig[0] == 'A' {
		sig[0] = 'B'
	} else {
		sig[0] = 'A'
	}
	tampered := parts[0] + "." + parts[1] + "." + string(sig)
	if _, _, err := s.VerifyCompactJWS(tampered); err == nil {
		t.Fatal("expected verification failure on tampered signature")
	}
}

func TestJWKSThumbprintStable(t *testing.T) {
	s := newTestSigner(t)
	jwks := s.JWKS()
	keys, ok := jwks["keys"].([]map[string]any)
	if !ok || len(keys) != 1 {
		t.Fatalf("unexpected JWKS shape: %#v", jwks)
	}
	if keys[0]["kid"] != s.KID() {
		t.Fatalf("JWKS kid mismatch: %v vs %s", keys[0]["kid"], s.KID())
	}
	x, err := base64.RawURLEncoding.DecodeString(keys[0]["x"].(string))
	if err != nil || len(x) != ed25519.PublicKeySize {
		t.Fatalf("bad x coordinate: len=%d err=%v", len(x), err)
	}
	// Thumbprint must be reproducible from the same public key.
	if got := ed25519Thumbprint(ed25519.PublicKey(x)); got != s.KID() {
		t.Fatalf("thumbprint not reproducible: %s vs %s", got, s.KID())
	}
}

func TestRotationVerifiesOldCredentials(t *testing.T) {
	seedA := make([]byte, ed25519.SeedSize)
	seedB := make([]byte, ed25519.SeedSize)
	if _, err := rand.Read(seedA); err != nil {
		t.Fatal(err)
	}
	if _, err := rand.Read(seedB); err != nil {
		t.Fatal(err)
	}

	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seedA))
	t.Setenv("CREDENTIAL_SIGNING_KEY_PREVIOUS", "")
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", "")
	signerA, err := signerFromEnv()
	if err != nil {
		t.Fatal(err)
	}
	oldJWS, historical := anchoredCredentialFixture(t, signerA, "credential-old", "slug-old")

	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seedB))
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", base64.StdEncoding.EncodeToString(signerA.publicKeys[0].pub))
	rotated, err := signerFromEnv()
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := rotated.VerifyCompactJWS(oldJWS); err == nil {
		t.Fatal("retired signature must not pass signature-only verification")
	}
	if err := rotated.VerifyPersistedCredential(historical); err != nil {
		t.Fatalf("persisted historical credential did not verify: %v", err)
	}
	standard := rotated.JWKS()["keys"].([]map[string]any)
	retired := rotated.JWKS()["retiredKeys"].([]map[string]any)
	if len(standard) != 1 || len(retired) != 1 {
		t.Fatalf("unexpected active/retired JWKS split: active=%d retired=%d", len(standard), len(retired))
	}
	if retired[0]["kid"] != signerA.KID() || retired[0]["linearbitsVerification"] != "persisted-record-required" {
		t.Fatalf("retired key policy missing: %#v", retired[0])
	}
	if _, hasPrivate := retired[0]["d"]; hasPrivate {
		t.Fatal("retired JWK exposed private material")
	}
}

func TestRetiredCredentialRejectsBackdatedAndEvidenceForgery(t *testing.T) {
	seedA := make([]byte, ed25519.SeedSize)
	seedB := make([]byte, ed25519.SeedSize)
	if _, err := rand.Read(seedA); err != nil {
		t.Fatal(err)
	}
	if _, err := rand.Read(seedB); err != nil {
		t.Fatal(err)
	}
	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seedA))
	t.Setenv("CREDENTIAL_SIGNING_KEY_PREVIOUS", "")
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", "")
	retiredSigner, err := signerFromEnv()
	if err != nil {
		t.Fatal(err)
	}
	historicalJWS, historical := anchoredCredentialFixture(t, retiredSigner, "credential-old", "slug-old")

	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seedB))
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", base64.StdEncoding.EncodeToString(retiredSigner.publicKeys[0].pub))
	rotated, err := signerFromEnv()
	if err != nil {
		t.Fatal(err)
	}
	historical.Anchor = nil
	if err := rotated.VerifyPersistedCredential(historical); err != nil {
		t.Fatalf("persisted retired credential should not require a Merkle anchor: %v", err)
	}

	backdated := historical.IssuedAt.Add(-24 * time.Hour)
	bundle := credentialFixtureEvidence()
	hash, err := evidenceHash(bundle)
	if err != nil {
		t.Fatal(err)
	}
	forgedClaims := signedClaims(
		historical.credentialID, "slug-old", "holder-old", historical.SubjectKind,
		historical.SubjectID, historical.ContentVersion, backdated, hex.EncodeToString(hash), bundle,
	)
	forgedPayload, err := canonicalJSON(forgedClaims)
	if err != nil {
		t.Fatal(err)
	}
	historical.JWS, err = retiredSigner.SignCompactJWS(forgedPayload)
	if err != nil {
		t.Fatal(err)
	}
	if err := rotated.VerifyPersistedCredential(historical); err == nil {
		t.Fatal("a compromised retired key minted a backdated accepted credential")
	}

	forgedClaims = signedClaims(
		historical.credentialID, "slug-old", "holder-old", historical.SubjectKind,
		historical.SubjectID, historical.ContentVersion, historical.IssuedAt,
		historical.EvidenceHashHex, map[string]any{"passed": false},
	)
	forgedPayload, err = canonicalJSON(forgedClaims)
	if err != nil {
		t.Fatal(err)
	}
	historical.JWS, err = retiredSigner.SignCompactJWS(forgedPayload)
	if err != nil {
		t.Fatal(err)
	}
	if err := rotated.VerifyPersistedCredential(historical); err == nil {
		t.Fatal("a compromised retired key changed persisted credential evidence")
	}
	historical.JWS = historicalJWS
	historical.Evidence = map[string]any{"passed": false, "attempts": int64(3)}
	if err := rotated.VerifyPersistedCredential(historical); err == nil {
		t.Fatal("returned persisted evidence was not bound to the signed evidence hash")
	}
}

func TestPublicEndpointAcceptsPersistedRetiredCredentialAfterSlugRotation(t *testing.T) {
	seedA := make([]byte, ed25519.SeedSize)
	seedB := make([]byte, ed25519.SeedSize)
	if _, err := rand.Read(seedA); err != nil {
		t.Fatal(err)
	}
	if _, err := rand.Read(seedB); err != nil {
		t.Fatal(err)
	}
	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seedA))
	t.Setenv("CREDENTIAL_SIGNING_KEY_PREVIOUS", "")
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", "")
	retiredSigner, err := signerFromEnv()
	if err != nil {
		t.Fatal(err)
	}
	_, historical := anchoredCredentialFixture(t, retiredSigner, "credential-old", "slug-old")
	historical.Anchor = nil

	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seedB))
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", base64.StdEncoding.EncodeToString(retiredSigner.publicKeys[0].pub))
	rotated, err := signerFromEnv()
	if err != nil {
		t.Fatal(err)
	}
	h := signedInHandler(t, &fakeStore{public: historical})
	h.signer = rotated
	if rec := do(h, http.MethodGet, "/api/credentials/public/rotated-slug", ""); rec.Code != http.StatusOK {
		t.Fatalf("rotated persisted historical credential status=%d want=%d", rec.Code, http.StatusOK)
	}
}

func TestSignerRejectsRetiredPrivateSeedConfiguration(t *testing.T) {
	seed := make([]byte, ed25519.SeedSize)
	if _, err := rand.Read(seed); err != nil {
		t.Fatal(err)
	}
	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString(seed))
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", "")
	t.Setenv("CREDENTIAL_SIGNING_KEY_PREVIOUS", base64.StdEncoding.EncodeToString(seed))
	if _, err := signerFromEnv(); err == nil {
		t.Fatal("legacy retired private seed configuration must fail closed")
	}
}

func TestDecodeCredentialEvidencePreservesCanonicalIntegerModel(t *testing.T) {
	decoded, err := decodeCredentialEvidence([]byte(`{"attempts":3,"passed":true,"steps":["open",2]}`))
	if err != nil {
		t.Fatal(err)
	}
	got, err := canonicalEvidenceValueHash(decoded)
	if err != nil {
		t.Fatal(err)
	}
	want, err := evidenceHash(credentialFixtureEvidence())
	if err != nil {
		t.Fatal(err)
	}
	if !strings.EqualFold(hex.EncodeToString(got), hex.EncodeToString(want)) {
		t.Fatal("persisted JSON evidence changed canonical hash")
	}
	if _, err := decodeCredentialEvidence([]byte(`{"score":1.5}`)); err == nil {
		t.Fatal("floating-point persisted evidence must fail closed")
	}
}

func anchoredCredentialFixture(t *testing.T, signer *Signer, credentialID, slug string) (string, *PublicCredential) {
	t.Helper()
	bundle := credentialFixtureEvidence()
	hash, err := evidenceHash(bundle)
	if err != nil {
		t.Fatal(err)
	}
	issuedAt := time.Date(2026, 8, 20, 12, 0, 0, 0, time.UTC)
	claims := signedClaims(
		credentialID, slug, "holder-old", SubjectProblem, "two-sum", "v1",
		issuedAt, hex.EncodeToString(hash), bundle,
	)
	payload, err := canonicalJSON(claims)
	if err != nil {
		t.Fatal(err)
	}
	token, err := signer.SignCompactJWS(payload)
	if err != nil {
		t.Fatal(err)
	}
	leaf := credentialLeaf(credentialID, hash)
	pc := &PublicCredential{
		credentialID: credentialID, holderProfileID: "holder-old",
		Status: StatusIssued, SubjectKind: SubjectProblem,
		SubjectID: "two-sum", ContentVersion: "v1", IssuedAt: issuedAt,
		SigningKeyID: signer.KID(), EvidenceHashHex: hex.EncodeToString(hash), JWS: token,
		Evidence: bundle,
		Anchor: &AnchorProof{
			Status: "pending", ChainID: 8453, MerkleRoot: hex.EncodeToString(leaf),
			LeafIndex: 0, LeafHex: hex.EncodeToString(leaf), Proof: []string{},
		},
	}
	return token, pc
}

func credentialFixtureEvidence() map[string]any {
	return map[string]any{
		"passed":   true,
		"attempts": int64(3),
		"steps":    []any{"open", int64(2)},
	}
}

func TestSignerRejectsBadKey(t *testing.T) {
	t.Setenv("CREDENTIAL_SIGNING_KEY", base64.StdEncoding.EncodeToString([]byte("too-short")))
	t.Setenv("CREDENTIAL_SIGNING_KEY_PREVIOUS", "")
	t.Setenv("CREDENTIAL_SIGNING_RETIRED_PUBLIC_KEYS", "")
	if _, err := signerFromEnv(); err == nil {
		t.Fatal("expected error for wrong-length seed")
	}
}
