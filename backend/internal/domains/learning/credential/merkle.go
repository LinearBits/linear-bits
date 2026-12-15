package credential

import (
	"bytes"
	"crypto/sha256"
)

// Merkle anchoring uses SHA-256 with OpenZeppelin-style sorted-pair hashing:
// parent = sha256(min(a,b) || max(a,b)). Commutative pairing means an inclusion
// proof is just an ordered list of sibling hashes — no left/right flags — so the
// same proof verifies identically in Go, JS, or on-chain. SHA-256 (not Keccak)
// keeps the whole credential pipeline on one hash; Keccak is only ever used for
// Ethereum address recovery, never here.

// hashPair hashes two nodes with their bytes sorted, so order within a pair does
// not affect the result.
func hashPair(a, b []byte) []byte {
	if bytes.Compare(a, b) > 0 {
		a, b = b, a
	}
	h := sha256.New()
	h.Write(a)
	h.Write(b)
	return h.Sum(nil)
}

// credentialLeaf is the domain-separated Merkle leaf for a credential: it binds
// the anchor to a specific credential id and its evidence hash.
func credentialLeaf(credentialID string, evidenceHash []byte) []byte {
	h := sha256.New()
	h.Write([]byte("lb-cred-leaf/1\x00"))
	h.Write([]byte(credentialID))
	h.Write([]byte{0})
	h.Write(evidenceHash)
	return h.Sum(nil)
}

// buildMerkleTree returns the root and a per-leaf inclusion proof (bottom-up
// sibling hashes). An odd node at any level is carried up unchanged. For a single
// leaf the root is the leaf and its proof is empty.
func buildMerkleTree(leaves [][]byte) (root []byte, proofs [][][]byte) {
	if len(leaves) == 0 {
		return nil, nil
	}
	layers := [][][]byte{append([][]byte(nil), leaves...)}
	for current := layers[0]; len(current) > 1; {
		next := make([][]byte, 0, (len(current)+1)/2)
		for i := 0; i < len(current); i += 2 {
			if i+1 < len(current) {
				next = append(next, hashPair(current[i], current[i+1]))
			} else {
				next = append(next, current[i]) // odd node carried up
			}
		}
		layers = append(layers, next)
		current = next
	}

	proofs = make([][][]byte, len(leaves))
	for leaf := range leaves {
		proof := [][]byte{}
		index := leaf
		for l := 0; l < len(layers)-1; l++ {
			layer := layers[l]
			sib := index + 1
			if index%2 == 1 {
				sib = index - 1
			}
			if sib < len(layer) {
				proof = append(proof, layer[sib])
			}
			index /= 2
		}
		proofs[leaf] = proof
	}
	return layers[len(layers)-1][0], proofs
}

// verifyMerkleProof folds a leaf up through its sibling hashes and checks the
// result equals root. Mirrors OpenZeppelin's single-proof verification.
func verifyMerkleProof(leaf []byte, proof [][]byte, root []byte) bool {
	computed := leaf
	for _, sib := range proof {
		computed = hashPair(computed, sib)
	}
	return bytes.Equal(computed, root)
}
