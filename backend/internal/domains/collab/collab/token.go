package collab

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

const tokenTTL = 30 * time.Minute

type claims struct {
	Sub string `json:"sub"`
	Doc string `json:"doc"`
	Exp int64  `json:"exp"`
	V   int    `json:"v"`
	// Gth is a short hash of the interview guest invite token. Empty for hosts
	// and freeform docs. Rotating the invite invalidates minted guest tokens.
	Gth string `json:"gth,omitempty"`
	// RO marks a read-only capability: the relay opens the connection with
	// Hocuspocus' readOnly set, so the holder syncs and shares awareness but
	// every document update it sends is refused. Minted for a spectator, or for
	// a non-host while the host has the room locked. It describes the room at
	// mint time: the relay holds a connection to it until the authz re-check
	// answers, and from then on follows that answer both ways (a lock makes a
	// writable connection read-only, an unlock or a claimed seat lifts it).
	// Omitted (false) for a writable token, so tokens minted before the claim
	// existed keep verifying unchanged.
	RO bool `json:"ro,omitempty"`
	// Deny names root types of the room document the holder may not write
	// (a guest without move rights may not write the canvas graph). The
	// relay holds a connection that writes one read-only until its next
	// re-check, whose answer then decides. Omitted when empty.
	Deny []string `json:"deny,omitempty"`
}

// Secret returns HOCUSPOCUS_AUTH_SECRET (empty when unset — auth optional in local dev).
func Secret() string {
	return config.LoadCollab().AuthSecret
}

// GuestTokenHash returns a short stable hash of the live guest invite token for
// embedding in collab JWTs so rotate-token can revoke already-minted write caps.
func GuestTokenHash(guestToken string) string {
	guestToken = strings.TrimSpace(guestToken)
	if guestToken == "" {
		return ""
	}
	sum := sha256.Sum256([]byte(guestToken))
	return hex.EncodeToString(sum[:8])
}

// Mint creates a signed document-scoped, writable collab token for profileID +
// documentName.
func Mint(secret, profileID, documentName string) (token string, expiresAt time.Time, err error) {
	return MintGuest(secret, profileID, documentName, "", false)
}

// MintGuest is Mint with an optional guest-token hash claim and the read-only
// claim (see claims.RO).
func MintGuest(secret, profileID, documentName, guestTokenHash string, readOnly bool) (token string, expiresAt time.Time, err error) {
	return MintScoped(secret, profileID, documentName, guestTokenHash, readOnly, nil)
}

// MintScoped is MintGuest with the root types the holder may not write (see
// claims.Deny).
func MintScoped(secret, profileID, documentName, guestTokenHash string, readOnly bool, deny []string) (token string, expiresAt time.Time, err error) {
	secret = strings.TrimSpace(secret)
	profileID = strings.TrimSpace(profileID)
	documentName = strings.TrimSpace(documentName)
	if secret == "" {
		return "", time.Time{}, errors.New("HOCUSPOCUS_AUTH_SECRET unset")
	}
	if profileID == "" || documentName == "" {
		return "", time.Time{}, errors.New("profile and document required")
	}
	exp := time.Now().UTC().Add(tokenTTL)
	c := claims{
		Sub: profileID, Doc: documentName, Exp: exp.Unix(), V: 1,
		Gth:  strings.TrimSpace(guestTokenHash),
		RO:   readOnly,
		Deny: deny,
	}
	payload, err := json.Marshal(c)
	if err != nil {
		return "", time.Time{}, err
	}
	body := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(body))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return body + "." + sig, exp, nil
}

// Verify checks a token and returns claims when valid for documentName.
func Verify(secret, token, documentName string) (*claims, error) {
	secret = strings.TrimSpace(secret)
	token = strings.TrimSpace(token)
	documentName = strings.TrimSpace(documentName)
	if secret == "" {
		return nil, errors.New("secret unset")
	}
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return nil, errors.New("malformed token")
	}
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(parts[0]))
	expected := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(expected), []byte(parts[1])) {
		return nil, errors.New("bad signature")
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, fmt.Errorf("payload: %w", err)
	}
	var c claims
	if err := json.Unmarshal(raw, &c); err != nil {
		return nil, err
	}
	if c.V != 1 || c.Sub == "" || c.Doc == "" {
		return nil, errors.New("invalid claims")
	}
	if time.Now().UTC().Unix() > c.Exp {
		return nil, errors.New("expired")
	}
	if c.Doc != documentName {
		return nil, errors.New("document mismatch")
	}
	return &c, nil
}
