package llm

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

// A large embedding batch came back over the cap, was cut, and failed as
// invalid JSON on every call, with nothing naming the cause.
func TestEmbedReportsAnOversizedResponse(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		_, _ = w.Write([]byte(`{"data":[],"pad":"` + strings.Repeat("x", maxUpstreamResponse) + `"}`))
	}))
	t.Cleanup(srv.Close)
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	t.Setenv("OPENAI_API_KEY", "sk-test")

	_, err := NewClient().Embed(context.Background(), []string{"a", "b"})
	if !errors.Is(err, ErrResponseTooLarge) {
		t.Fatalf("err = %v, want ErrResponseTooLarge", err)
	}
	if calls.Load() != 1 {
		t.Fatalf("an oversized answer was fetched %d times", calls.Load())
	}
}
