package feedback

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

func TestFeedbackFlagGatesOnlyNewSubmission(t *testing.T) {
	h := NewHandler(nil, nil, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Feedback: false})
	mux := http.NewServeMux()
	h.Register(mux)
	submit := httptest.NewRecorder()
	mux.ServeHTTP(submit, httptest.NewRequest(http.MethodPost, "/api/feedback", nil))
	if submit.Code != http.StatusServiceUnavailable {
		t.Fatalf("submit status=%d body=%s", submit.Code, submit.Body.String())
	}
	mine := httptest.NewRecorder()
	mux.ServeHTTP(mine, httptest.NewRequest(http.MethodGet, "/api/feedback/mine", nil))
	if mine.Code == http.StatusServiceUnavailable && mine.Header().Get("Retry-After") == "60" {
		t.Fatal("feedback flag blocked history reads")
	}
}
