package collab

import (
	"encoding/base64"
	"strings"
	"testing"
)

func TestMintAndVerify(t *testing.T) {
	secret := "test-secret-for-collab-hmac"
	token, exp, err := Mint(secret, "profile-1", "room-ABC")
	if err != nil {
		t.Fatal(err)
	}
	if token == "" || exp.IsZero() {
		t.Fatalf("empty token or expiry")
	}
	claims, err := Verify(secret, token, "room-ABC")
	if err != nil {
		t.Fatal(err)
	}
	if claims.Sub != "profile-1" || claims.Doc != "room-ABC" {
		t.Fatalf("claims = %+v", claims)
	}
	if _, err := Verify(secret, token, "other-room"); err == nil {
		t.Fatal("expected document mismatch")
	}
}

// The read-only claim is what the relay turns into a read-only connection, so
// it has to survive the round trip, and a writable token must not carry it.
func TestMintGuestCarriesTheReadOnlyClaim(t *testing.T) {
	secret := "test-secret-for-collab-hmac"
	for _, readOnly := range []bool{true, false} {
		token, _, err := MintGuest(secret, "profile-1", "room-ABC", "gth-1", readOnly)
		if err != nil {
			t.Fatal(err)
		}
		claims, err := Verify(secret, token, "room-ABC")
		if err != nil {
			t.Fatal(err)
		}
		if claims.RO != readOnly || claims.Gth != "gth-1" {
			t.Fatalf("readOnly=%v: claims = %+v", readOnly, claims)
		}
		payload, _ := base64.RawURLEncoding.DecodeString(strings.Split(token, ".")[0])
		if got := strings.Contains(string(payload), `"ro":`); got != readOnly {
			t.Fatalf("readOnly=%v: payload %s", readOnly, payload)
		}
	}
}
