package billing

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"strconv"
	"strings"
)

// refundIdempotencyKey is stable for the same operator intent (charge + amount)
// within a request, so retries collapse, while an intentional second partial
// refund of a different amount still goes through.
//
// A client-supplied Idempotency-Key is bound to the charge and amount rather
// than forwarded verbatim: Stripe rejects a key reused with different
// parameters, so a console that reuses one key for a second refund would
// otherwise surface a 502 instead of refunding.
func refundIdempotencyKey(r *http.Request, chargeID string, amount int64) string {
	if supplied := strings.TrimSpace(r.Header.Get("Idempotency-Key")); supplied != "" {
		digest := sha256.Sum256([]byte(supplied + "\x00" + chargeID + "\x00" + strconv.FormatInt(amount, 10)))
		return "refund:" + hex.EncodeToString(digest[:16])
	}
	return fmt.Sprintf("refund:%s:%d", chargeID, amount)
}

// trialExtensionRefKey is the subscription metadata key that records the last
// extension applied through this handler.
const trialExtensionRefKey = "trial_extension_ref"

// trialExtensionRef binds a client-supplied Idempotency-Key to the subscription
// and the number of days, as refundIdempotencyKey binds one to a charge and an
// amount. Empty without a supplied key: an unkeyed request names no intent, so
// it can be neither recognised as a retry nor deduplicated.
//
// The ref does two jobs. Sent as the Stripe idempotency key it collapses two
// requests that race each other. Written to the subscription's metadata it lets
// a later retry be recognised after the first one landed — Stripe's own replay
// cannot do that here, because the retry would compute a new trial end from the
// already-extended one and Stripe refuses a key reused with different parameters.
func trialExtensionRef(r *http.Request, subID string, days int) string {
	supplied := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if supplied == "" {
		return ""
	}
	digest := sha256.Sum256([]byte(supplied + "\x00" + subID + "\x00" + strconv.Itoa(days)))
	return "trial-extend:" + hex.EncodeToString(digest[:16])
}
