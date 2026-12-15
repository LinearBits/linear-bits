package llm

import (
	"errors"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/aispend"
)

// CreditExhaustedMessage is shown when the provider rejects a request because
// the account behind the key has no credit left.
const CreditExhaustedMessage = "The AI provider account is out of credit. Add billing credit to that account, or connect a different provider in AI Apply Setup."

// CreditExhaustedKeyMessage is shown when a connected key has no account access.
const CreditExhaustedKeyMessage = "That AI provider account has no credit or license. Add access in the provider console, then try again."

// ErrorResponse maps an AI call failure to the HTTP status and user-facing
// message a handler should return. Known causes use 4xx (or 503 for the
// platform kill switch) so the client shows the message; the client masks
// other 5xx bodies behind the outage notice.
func ErrorResponse(err error, fallback string) (int, string) {
	switch {
	case errors.Is(err, ErrCreditExhausted):
		return http.StatusPaymentRequired, CreditExhaustedMessage
	case errors.Is(err, aispend.ErrAccountDailyCeiling):
		return http.StatusTooManyRequests, "You have used today's AI budget; it resets at 00:00 UTC."
	case errors.Is(err, aispend.ErrSpendCeiling):
		return http.StatusTooManyRequests, "AI usage limit reached; try again later."
	case errors.Is(err, aispend.ErrKillSwitch), errors.Is(err, aispend.ErrSpendUnavailable):
		return http.StatusServiceUnavailable, "AI features are temporarily unavailable."
	}
	return http.StatusBadGateway, fallback
}
