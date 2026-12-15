package auth

import (
	"encoding/hex"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/decred/dcrd/dcrec/secp256k1/v4/ecdsa"
	"golang.org/x/crypto/sha3"
)

// keccak256 is Ethereum's hash — the original Keccak, NOT finalized NIST SHA3.
// (sha3.NewLegacyKeccak256 is the Keccak variant; NewSha3_256 would be wrong and
// every recovered address would be garbage.)
func keccak256(parts ...[]byte) []byte {
	h := sha3.NewLegacyKeccak256()
	for _, p := range parts {
		h.Write(p)
	}
	return h.Sum(nil)
}

// eip191Hash computes the personal_sign digest:
// keccak256("\x19Ethereum Signed Message:\n" + len(message) + message).
func eip191Hash(message []byte) []byte {
	prefix := "\x19Ethereum Signed Message:\n" + strconv.Itoa(len(message))
	return keccak256([]byte(prefix), message)
}

// recoverEthAddress recovers the lowercased 0x-prefixed Ethereum address that
// produced an EIP-191 personal_sign signature over message. sig is the 65-byte
// [R(32) || S(32) || V(1)] form browser wallets return.
func recoverEthAddress(message string, sig []byte) (string, error) {
	if len(sig) != 65 {
		return "", fmt.Errorf("signature must be 65 bytes, got %d", len(sig))
	}
	// Ethereum places V last as 27/28 (or 0/1). Decred's RecoverCompact wants the
	// recovery byte FIRST as 27+recid, so translate the layout.
	v := sig[64]
	if v >= 27 {
		v -= 27
	}
	if v > 1 {
		return "", fmt.Errorf("invalid recovery id %d", sig[64])
	}
	compact := make([]byte, 65)
	compact[0] = 27 + v
	copy(compact[1:33], sig[0:32])
	copy(compact[33:65], sig[32:64])

	pub, _, err := ecdsa.RecoverCompact(compact, eip191Hash([]byte(message)))
	if err != nil {
		return "", fmt.Errorf("recover public key: %w", err)
	}
	// Address = last 20 bytes of keccak256 over the 64-byte uncompressed pubkey
	// (drop the 0x04 SEC1 prefix).
	uncompressed := pub.SerializeUncompressed()
	if len(uncompressed) != 65 {
		return "", errors.New("unexpected public key length")
	}
	digest := keccak256(uncompressed[1:])
	return "0x" + hex.EncodeToString(digest[12:]), nil
}

var walletAddressLen = len("0x") + 40

// normalizeEthAddress lowercases and validates a 0x-prefixed 20-byte hex address.
func normalizeEthAddress(addr string) (string, bool) {
	addr = strings.ToLower(strings.TrimSpace(addr))
	if len(addr) != walletAddressLen || !strings.HasPrefix(addr, "0x") {
		return "", false
	}
	if _, err := hex.DecodeString(addr[2:]); err != nil {
		return "", false
	}
	return addr, true
}
