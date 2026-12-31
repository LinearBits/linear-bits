package httpport

import (
	"net/http"
	"testing"
)

func TestLearnTokenErrStatusMapping(t *testing.T) {
	cases := map[string]int{
		"insufficient_tokens":         http.StatusPaymentRequired,
		"token_action_unknown":        http.StatusNotFound,
		"token_action_not_unlock":     http.StatusBadRequest,
		"token_action_not_usage":      http.StatusBadRequest,
		"token_expected_cost_invalid": http.StatusBadRequest,
		"token_price_changed":         http.StatusConflict,
		"token_unlock_revoked":        http.StatusConflict,
		"unknown_future_tag":          http.StatusConflict,
	}
	for tag, want := range cases {
		if got := learnTokenErrStatus(tag); got != want {
			t.Errorf("learnTokenErrStatus(%q) = %d, want %d", tag, got, want)
		}
	}
}
