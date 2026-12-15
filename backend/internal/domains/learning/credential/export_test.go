package credential

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// TestExportOfflineFixture writes a real signed credential (cred.jws) and the
// matching JWKS (jwks.json) so the standalone Node verifier can prove that the
// Go canonicalizer/signer and the JS reimplementation agree byte-for-byte.
// CRED_EXPORT_DIR keeps the artifacts when set; CI verifies them in a temporary directory.
func TestExportOfflineFixture(t *testing.T) {
	dir := os.Getenv("CRED_EXPORT_DIR")
	if dir == "" {
		dir = t.TempDir()
	} else if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	s := newTestSigner(t)

	in := fixedProblemInput()
	bundle := problemBundle(in)
	hash, err := evidenceHash(bundle)
	if err != nil {
		t.Fatal(err)
	}
	issuedAt := time.Date(2026, 7, 24, 12, 0, 0, 0, time.UTC)
	claims := signedClaims(
		"cred-fixture", "slug-fixture", "holder-fixture", SubjectProblem,
		in.ProblemID, in.ContentVersion, issuedAt, hex.EncodeToString(hash), bundle,
	)
	payload, err := canonicalJSON(claims)
	if err != nil {
		t.Fatal(err)
	}
	jws, err := s.SignCompactJWS(payload)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "cred.jws"), []byte(jws), 0o600); err != nil {
		t.Fatal(err)
	}
	jwksBytes, err := json.Marshal(s.JWKS())
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "jwks.json"), jwksBytes, 0o600); err != nil {
		t.Fatal(err)
	}

	// Anchor the fixture credential in a small batch and emit a public-credential
	// JSON (jws + anchor) so the Node verifier can check legacy tuple inclusion too.
	// That proof does not independently establish every signed credential claim.
	batch := []struct {
		id   string
		hash []byte
	}{
		{"cred-fixture", hash},
		{"cred-other-1", must32("other-1")},
		{"cred-other-2", must32("other-2")},
	}
	leaves := make([][]byte, len(batch))
	for i, c := range batch {
		leaves[i] = credentialLeaf(c.id, c.hash)
	}
	root, proofs := buildMerkleTree(leaves)
	proofHex := make([]string, len(proofs[0]))
	for i, sib := range proofs[0] {
		proofHex[i] = hex.EncodeToString(sib)
	}
	public := map[string]any{
		"jws": jws,
		"anchor": map[string]any{
			"status":        "pending",
			"chainId":       8453,
			"merkleRootHex": hex.EncodeToString(root),
			"leafIndex":     0,
			"leafHex":       hex.EncodeToString(leaves[0]),
			"proofHex":      proofHex,
		},
	}
	publicBytes, err := json.Marshal(public)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "public.json"), publicBytes, 0o600); err != nil {
		t.Fatal(err)
	}
	t.Logf("wrote fixture to %s (kid=%s)", dir, s.KID())
}

func must32(seed string) []byte {
	sum := sha256.Sum256([]byte(seed))
	return sum[:]
}
