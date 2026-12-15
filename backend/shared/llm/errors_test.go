package llm

import (
	"errors"
	"fmt"
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/shared/aispend"
)

func TestErrorResponse(t *testing.T) {
	cases := []struct {
		err    error
		status int
	}{
		{fmt.Errorf("%w: openai upstream request failed with status 429", ErrCreditExhausted), http.StatusPaymentRequired},
		{fmt.Errorf("guard: %w", aispend.ErrAccountDailyCeiling), http.StatusTooManyRequests},
		{aispend.ErrSpendCeiling, http.StatusTooManyRequests},
		{aispend.ErrKillSwitch, http.StatusServiceUnavailable},
		{fmt.Errorf("guard: %w", aispend.ErrSpendUnavailable), http.StatusServiceUnavailable},
		{errors.New("boom"), http.StatusBadGateway},
	}
	for _, tc := range cases {
		status, msg := ErrorResponse(tc.err, "ai rewrite failed")
		if status != tc.status {
			t.Fatalf("%v: status %d want %d", tc.err, status, tc.status)
		}
		if (tc.status == http.StatusBadGateway) != (msg == "ai rewrite failed") {
			t.Fatalf("%v: message %q", tc.err, msg)
		}
	}
}

func TestCreditExhaustedAcrossProviders(t *testing.T) {
	cases := []struct {
		status int
		body   string
		want   bool
	}{
		{http.StatusPaymentRequired, `{}`, true},
		{http.StatusTooManyRequests, `{"error":{"type":"insufficient_quota"}}`, true},
		{http.StatusTooManyRequests, `{"error":{"type":"rate_limit_error","code":"rate_limit_exceeded"}}`, false},
		{http.StatusBadRequest, `{"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}`, true},
		{http.StatusForbidden, `{"error":"Your newly created team doesn't have any credits or licenses yet."}`, true},
		{http.StatusForbidden, `{"error":"Your account lacks permission for this model."}`, false},
		{http.StatusBadRequest, `{"error":{"message":"max_tokens too large"}}`, false},
		{http.StatusInternalServerError, `{"error":{"type":"insufficient_quota"}}`, false},
	}
	for _, tc := range cases {
		if got := creditExhausted(tc.status, []byte(tc.body)); got != tc.want {
			t.Fatalf("creditExhausted(%d, %s)=%v want %v", tc.status, tc.body, got, tc.want)
		}
	}
}
