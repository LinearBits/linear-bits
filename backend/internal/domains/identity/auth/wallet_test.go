package auth

import (
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"
	"github.com/decred/dcrd/dcrec/secp256k1/v4"
	"github.com/decred/dcrd/dcrec/secp256k1/v4/ecdsa"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func signEthMessage(key *secp256k1.PrivateKey, message string) []byte {
	compact := ecdsa.SignCompact(key, eip191Hash([]byte(message)), false)
	sig := make([]byte, 65)
	copy(sig[0:32], compact[1:33])
	copy(sig[32:64], compact[33:65])
	sig[64] = compact[0]
	return sig
}

func siweMessage(domain, address, nonce string) string {
	return strings.Join([]string{
		domain + siweAccountSuffix,
		address,
		"",
		"Sign in to Linear Pad.",
		"",
		"URI: https://" + domain,
		"Version: 1",
		"Chain ID: 1",
		"Nonce: " + nonce,
		"Issued At: 2026-07-24T12:00:00Z",
		"Expiration Time: 2099-01-01T00:00:00Z",
	}, "\n")
}

func TestParseSIWE_Valid(t *testing.T) {
	msg := siweMessage("app.linearbits.com", "0xabcdef0123456789abcdef0123456789abcdef01", "abc12345def67890")
	f, err := parseSIWE(msg)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if f.Domain != "app.linearbits.com" {
		t.Fatalf("domain = %q", f.Domain)
	}
	if f.Address != "0xabcdef0123456789abcdef0123456789abcdef01" {
		t.Fatalf("address = %q", f.Address)
	}
	if f.Nonce != "abc12345def67890" || f.ChainID != "1" {
		t.Fatalf("nonce/chain = %q/%q", f.Nonce, f.ChainID)
	}
	if f.ExpiresAt == nil {
		t.Fatal("expected expiration parsed")
	}
}

func TestParseSIWE_Rejects(t *testing.T) {
	valid := siweMessage("app.linearbits.com", "0xabcdef0123456789abcdef0123456789abcdef01", "abc12345def67890")
	cases := map[string]string{
		"bad preamble":   strings.Replace(valid, siweAccountSuffix, " signs in:", 1),
		"bad address":    strings.Replace(valid, "0xabcdef0123456789abcdef0123456789abcdef01", "0xnothex", 1),
		"short nonce":    strings.Replace(valid, "Nonce: abc12345def67890", "Nonce: abc", 1),
		"one line":       "app.linearbits.com" + siweAccountSuffix,
		"bad expiry":     strings.Replace(valid, "2099-01-01T00:00:00Z", "never", 1),
		"bad not-before": strings.Replace(valid, "Issued At:", "Not Before: soon\nIssued At:", 1),
	}
	for name, msg := range cases {
		if _, err := parseSIWE(msg); err == nil {
			t.Fatalf("%s: expected parse error", name)
		}
	}
}

// Full pipeline: a wallet signs a real SIWE message; parseSIWE + recoverEthAddress
// must agree on the address. This is the crux of the whole auth flow.
func TestSIWE_SignParseRecover(t *testing.T) {
	key, err := secp256k1.GeneratePrivateKey()
	if err != nil {
		t.Fatal(err)
	}
	address := addressForKey(t, key)
	msg := siweMessage("app.linearbits.com", address, "0011223344556677")

	f, err := parseSIWE(msg)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	sig := signEthMessage(key, msg)
	recovered, err := recoverEthAddress(msg, sig)
	if err != nil {
		t.Fatalf("recover: %v", err)
	}
	if recovered != f.Address {
		t.Fatalf("recovered %s != message address %s", recovered, f.Address)
	}
	// A signature over a different message must not recover this address.
	other := signEthMessage(key, siweMessage("evil.example", address, "0011223344556677"))
	if bad, _ := recoverEthAddress(msg, other); bad == f.Address {
		t.Fatal("signature bound to a different domain must not verify")
	}
}

func TestSIWENonceValid(t *testing.T) {
	if !siweNonceValid("abcdEF12") {
		t.Fatal("8-char alphanumeric should be valid")
	}
	for _, bad := range []string{"", "short", "has space", "has-dash01", strings.Repeat("a", 200)} {
		if siweNonceValid(bad) {
			t.Fatalf("expected %q invalid", bad)
		}
	}
}

type siweBindingStore struct {
	*providerTestStore
	boundProfileID string
	nonceHash      []byte
	bindingHash    []byte
	domain         string
	authCalls      int
}

func (s *siweBindingStore) ReserveSIWEChallenge(_ context.Context, profileID string, nonceHash, bindingHash []byte, domain string, _ time.Time) error {
	s.boundProfileID = profileID
	s.nonceHash = append([]byte(nil), nonceHash...)
	s.bindingHash = append([]byte(nil), bindingHash...)
	s.domain = domain
	return nil
}

func (s *siweBindingStore) ConsumeSIWEChallenge(_ context.Context, nonceHash, bindingHash []byte) (string, string, bool, error) {
	if !bytes.Equal(nonceHash, s.nonceHash) || !bytes.Equal(bindingHash, s.bindingHash) {
		return "", "", false, nil
	}
	return s.domain, s.boundProfileID, true, nil
}

func (s *siweBindingStore) AuthenticateExternalIdentity(context.Context, ExternalIdentity, string) (*identitykit.Profile, bool, error) {
	s.authCalls++
	return &identitykit.Profile{ID: "unexpected-standalone"}, true, nil
}

func TestWalletVerifyRejectsSessionProfileChangeSinceChallenge(t *testing.T) {
	t.Setenv("WALLET_AUTH_ENABLED", "true")
	t.Setenv("APP_URL", "https://app.linearbits.com")

	store := &siweBindingStore{providerTestStore: newProviderTestStore()}
	store.byID["member-1"] = &identitykit.Profile{ID: "member-1", Email: "member@example.com"}
	manager := scs.New()
	handler := &Handler{profiles: store, sessions: manager, origins: config.LoadOrigins()}

	// Sign in as member-1 at epoch 1 and issue SIWE challenge.
	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	manager.Put(ctx, sessionProfileKey, "member-1")
	manager.Put(ctx, sessionEpochKey, 1)
	sessionToken, _, err := manager.Commit(ctx)
	if err != nil {
		t.Fatal(err)
	}

	nonceReq := httptest.NewRequest(http.MethodPost, "/api/auth/wallet/nonce", nil)
	nonceReq.AddCookie(&http.Cookie{Name: manager.Cookie.Name, Value: sessionToken})
	nonceRec := httptest.NewRecorder()
	handler.SessionMiddleware(http.HandlerFunc(handler.handleWalletNonce)).ServeHTTP(nonceRec, nonceReq)
	if nonceRec.Code != http.StatusOK {
		t.Fatalf("nonce status = %d body=%s", nonceRec.Code, nonceRec.Body.String())
	}
	for _, c := range nonceRec.Result().Cookies() {
		if c.Name == manager.Cookie.Name {
			sessionToken = c.Value
		}
	}
	var nonceResp struct {
		Nonce  string `json:"nonce"`
		Domain string `json:"domain"`
	}
	if err := json.Unmarshal(nonceRec.Body.Bytes(), &nonceResp); err != nil {
		t.Fatal(err)
	}

	// Simulate force-logout / session epoch bump in another tab so currentAuthenticatedProfileID becomes ""
	// while walletBindingKey remains in the session cookie.
	store.epochs["member-1"] = 2

	key, err := secp256k1.GeneratePrivateKey()
	if err != nil {
		t.Fatal(err)
	}
	address := addressForKey(t, key)
	msg := siweMessage(nonceResp.Domain, address, nonceResp.Nonce)
	sig := "0x" + hex.EncodeToString(signEthMessage(key, msg))
	payload, _ := json.Marshal(map[string]string{"message": msg, "signature": sig})

	verifyReq := httptest.NewRequest(http.MethodPost, "/api/auth/wallet/verify", bytes.NewReader(payload))
	verifyReq.AddCookie(&http.Cookie{Name: manager.Cookie.Name, Value: sessionToken})
	verifyRec := httptest.NewRecorder()
	handler.SessionMiddleware(http.HandlerFunc(handler.handleWalletVerify)).ServeHTTP(verifyRec, verifyReq)
	if verifyRec.Code != http.StatusUnauthorized {
		t.Fatalf("verify status = %d, want 401: %s", verifyRec.Code, verifyRec.Body.String())
	}
	if store.authCalls != 0 {
		t.Fatalf("AuthenticateExternalIdentity called %d times after session profile changed", store.authCalls)
	}
}
