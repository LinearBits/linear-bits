package credential

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"testing"
)

// Mirrors the legacy anchor-inclusion contract exactly as production does it.
// This proves only that (credentialId, evidenceHash) belongs to the root; it does
// not bind the remaining signed claims or make a retired credential independently
// trustworthy after signing-key compromise.
func TestAnchorProofPipeline(t *testing.T) {
	type cred struct {
		id   string
		hash []byte
	}
	creds := make([]cred, 11)
	leaves := make([][]byte, len(creds))
	for i := range creds {
		h := sha256.Sum256([]byte(fmt.Sprintf("evidence-%d", i)))
		creds[i] = cred{id: fmt.Sprintf("cred-%d", i), hash: h[:]}
		leaves[i] = credentialLeaf(creds[i].id, creds[i].hash)
	}
	root, proofs := buildMerkleTree(leaves)

	for i, c := range creds {
		// Recompute the leaf the way an off-platform verifier would.
		recomputed := credentialLeaf(c.id, c.hash)
		if !verifyMerkleProof(recomputed, proofs[i], root) {
			t.Fatalf("cred %d: recomputed leaf did not verify against root", i)
		}
		// A wrong evidence hash must break the proof.
		wrong := sha256.Sum256([]byte("tampered"))
		if verifyMerkleProof(credentialLeaf(c.id, wrong[:]), proofs[i], root) {
			t.Fatalf("cred %d: tampered evidence hash must not verify", i)
		}
	}
}

// fakeChainAnchorer records the last root it was asked to submit.
type fakeChainAnchorer struct {
	submitted []byte
	tx        []byte
}

func (f *fakeChainAnchorer) Submit(_ context.Context, root []byte) ([]byte, error) {
	f.submitted = root
	return f.tx, nil
}

func TestChainAnchorerContract(t *testing.T) {
	// Not a DB test — just confirms the interface shape the worker relies on: the
	// submitted root is exactly the Merkle root, and the returned tx hash flows back.
	leaves := testLeaves(4)
	root, _ := buildMerkleTree(leaves)
	tx, _ := hex.DecodeString("11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff")
	chain := &fakeChainAnchorer{tx: tx}
	got, err := chain.Submit(context.Background(), root)
	if err != nil {
		t.Fatal(err)
	}
	if hex.EncodeToString(chain.submitted) != hex.EncodeToString(root) {
		t.Fatal("submitted root must equal the Merkle root")
	}
	if hex.EncodeToString(got) != hex.EncodeToString(tx) {
		t.Fatal("tx hash must flow back from Submit")
	}
}
