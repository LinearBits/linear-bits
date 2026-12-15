package signing

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/url"
	"time"
)

const PrivateURIPrefix = "private://"

// MaxPrivateURLTTL bounds how far ahead a signed private URL may expire, the
// same seven days S3 allows a presigned URL. A link minted further out (a
// seconds/hours mix-up, a "permanent" share) is refused rather than staying
// valid until the signing secret rotates.
const MaxPrivateURLTTL = 7 * 24 * time.Hour

// SignPrivateURI computes the HMAC signature for a private object URI.
func SignPrivateURI(signingSecret, uri string, expiresAt int64) (string, error) {
	mac := hmac.New(sha256.New, []byte(signingSecret))
	if _, err := fmt.Fprintf(mac, "%s:%d", uri, expiresAt); err != nil {
		return "", err
	}
	return hex.EncodeToString(mac.Sum(nil)), nil
}

// VerifyPrivateURI accepts the active key until URL expiry and the secondary
// key only through its absolute cutoff. URL expiry is checked before either key.
func VerifyPrivateURI(activeSecret, previousSecret string, previousNotAfter int64, uri string, expiresAt, now int64, sig string) (bool, error) {
	if now > expiresAt || expiresAt-now > int64(MaxPrivateURLTTL/time.Second) {
		return false, nil
	}
	valid, err := verifyWithSecret(activeSecret, uri, expiresAt, sig)
	if err != nil {
		return false, err
	}
	if previousSecret == "" || now > previousNotAfter {
		return valid, nil
	}
	previousValid, err := verifyWithSecret(previousSecret, uri, expiresAt, sig)
	if err != nil {
		return false, err
	}
	return valid || previousValid, nil
}

func verifyWithSecret(secret, uri string, expiresAt int64, sig string) (bool, error) {
	if secret == "" {
		return false, nil
	}
	expected, err := SignPrivateURI(secret, uri, expiresAt)
	if err != nil {
		return false, err
	}
	return hmac.Equal([]byte(expected), []byte(sig)), nil
}

// BuildSignedPrivateURL returns the canonical /v1/signed URL for a private URI.
func BuildSignedPrivateURL(uri string, expiresAt int64, sig string) string {
	return fmt.Sprintf("/v1/signed?uri=%s&expires=%d&sig=%s", url.QueryEscape(uri), expiresAt, sig)
}
