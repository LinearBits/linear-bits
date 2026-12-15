package credential

import (
	"crypto/sha256"
	"encoding/binary"
	"testing"
)

func testLeaves(n int) [][]byte {
	leaves := make([][]byte, n)
	for i := range leaves {
		var b [8]byte
		binary.BigEndian.PutUint64(b[:], uint64(i+1))
		sum := sha256.Sum256(b[:])
		leaves[i] = sum[:]
	}
	return leaves
}

func TestMerkle_EveryLeafVerifies(t *testing.T) {
	// Cover odd and even counts, including the single-leaf edge case.
	for _, n := range []int{1, 2, 3, 4, 5, 7, 8, 9, 16, 33} {
		leaves := testLeaves(n)
		root, proofs := buildMerkleTree(leaves)
		if len(root) != 32 {
			t.Fatalf("n=%d: bad root length %d", n, len(root))
		}
		for i, leaf := range leaves {
			if !verifyMerkleProof(leaf, proofs[i], root) {
				t.Fatalf("n=%d: leaf %d failed to verify against root", n, i)
			}
		}
	}
}

func TestMerkle_SingleLeafRootIsLeaf(t *testing.T) {
	leaves := testLeaves(1)
	root, proofs := buildMerkleTree(leaves)
	if string(root) != string(leaves[0]) {
		t.Fatal("single-leaf root must equal the leaf")
	}
	if len(proofs[0]) != 0 {
		t.Fatal("single-leaf proof must be empty")
	}
}

func TestMerkle_TamperedProofFails(t *testing.T) {
	leaves := testLeaves(8)
	root, proofs := buildMerkleTree(leaves)

	// Wrong leaf against a valid proof.
	if verifyMerkleProof(leaves[1], proofs[0], root) {
		t.Fatal("a different leaf must not verify with leaf 0's proof")
	}
	// Flip a byte in a proof sibling.
	bad := make([][]byte, len(proofs[3]))
	copy(bad, proofs[3])
	sib := append([]byte(nil), bad[0]...)
	sib[0] ^= 0xff
	bad[0] = sib
	if verifyMerkleProof(leaves[3], bad, root) {
		t.Fatal("a tampered proof must not verify")
	}
}

func TestMerkle_Deterministic(t *testing.T) {
	leaves := testLeaves(6)
	r1, _ := buildMerkleTree(leaves)
	r2, _ := buildMerkleTree(leaves)
	if string(r1) != string(r2) {
		t.Fatal("root must be deterministic for the same leaves")
	}
}

func TestCredentialLeaf_BindsIDAndHash(t *testing.T) {
	hashA := sha256.Sum256([]byte("evidence-a"))
	hashB := sha256.Sum256([]byte("evidence-b"))
	base := credentialLeaf("cred-1", hashA[:])
	if string(credentialLeaf("cred-1", hashA[:])) != string(base) {
		t.Fatal("leaf must be deterministic")
	}
	if string(credentialLeaf("cred-2", hashA[:])) == string(base) {
		t.Fatal("different credential id must change the leaf")
	}
	if string(credentialLeaf("cred-1", hashB[:])) == string(base) {
		t.Fatal("different evidence hash must change the leaf")
	}
}
