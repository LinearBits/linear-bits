package auth

import (
	"encoding/hex"
	"testing"

	"github.com/decred/dcrd/dcrec/secp256k1/v4"
	"github.com/decred/dcrd/dcrec/secp256k1/v4/ecdsa"
)

// Locks that we hash with Keccak-256, not finalized NIST SHA3-256. The canonical
// empty-input Keccak digest is well-known; SHA3-256("") would be a7ffc6f8... If
// this ever flips, every recovered address silently becomes wrong.
func TestKeccak256_EmptyVector(t *testing.T) {
	got := hex.EncodeToString(keccak256([]byte("")))
	const want = "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
	if got != want {
		t.Fatalf("keccak256(\"\") = %s, want %s (are you using SHA3 instead of Keccak?)", got, want)
	}
}

func addressForKey(t *testing.T, key *secp256k1.PrivateKey) string {
	t.Helper()
	uncompressed := key.PubKey().SerializeUncompressed()
	digest := keccak256(uncompressed[1:])
	return "0x" + hex.EncodeToString(digest[12:])
}

func TestRecoverEthAddress_RoundTrip(t *testing.T) {
	key, err := secp256k1.GeneratePrivateKey()
	if err != nil {
		t.Fatal(err)
	}
	want := addressForKey(t, key)

	message := "app.linearbits.com wants you to sign in with your Ethereum account"
	// decred SignCompact returns [V(1) || R(32) || S(32)] with V = 27+recid;
	// convert to the [R || S || V] layout browser wallets send.
	compact := ecdsa.SignCompact(key, eip191Hash([]byte(message)), false)
	ethSig := make([]byte, 65)
	copy(ethSig[0:32], compact[1:33])
	copy(ethSig[32:64], compact[33:65])
	ethSig[64] = compact[0]

	got, err := recoverEthAddress(message, ethSig)
	if err != nil {
		t.Fatalf("recover: %v", err)
	}
	if got != want {
		t.Fatalf("recovered %s, want %s", got, want)
	}
}

func TestRecoverEthAddress_WrongMessageFails(t *testing.T) {
	key, _ := secp256k1.GeneratePrivateKey()
	want := addressForKey(t, key)
	compact := ecdsa.SignCompact(key, eip191Hash([]byte("original message")), false)
	ethSig := make([]byte, 65)
	copy(ethSig[0:32], compact[1:33])
	copy(ethSig[32:64], compact[33:65])
	ethSig[64] = compact[0]

	got, err := recoverEthAddress("tampered message", ethSig)
	if err == nil && got == want {
		t.Fatal("a different message must not recover the same address")
	}
}

func TestRecoverEthAddress_RejectsBadLength(t *testing.T) {
	if _, err := recoverEthAddress("m", make([]byte, 64)); err == nil {
		t.Fatal("expected error for non-65-byte signature")
	}
}

func TestNormalizeEthAddress(t *testing.T) {
	got, ok := normalizeEthAddress("0xABCDEF0123456789abcdef0123456789ABCDEF01")
	if !ok || got != "0xabcdef0123456789abcdef0123456789abcdef01" {
		t.Fatalf("normalize failed: %q ok=%v", got, ok)
	}
	for _, bad := range []string{"", "0x123", "abcdef0123456789abcdef0123456789abcdef0102", "0xZZ..."} {
		if _, ok := normalizeEthAddress(bad); ok {
			t.Fatalf("expected %q to be rejected", bad)
		}
	}
}
