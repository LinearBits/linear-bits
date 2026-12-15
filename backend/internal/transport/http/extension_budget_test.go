package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Job Companion calls skip the Origin gate like a webhook, but they are a
// person's own traffic: on the webhook bucket every extension behind one
// address (an office, a campus) shared 120 calls a minute, and one AI Apply
// run's polling spent most of it. Each extension token gets the budget a
// session gets; the address ceiling still bounds a flood of made-up tokens.
func TestExtensionCallsSpendTheirTokensBudget(t *testing.T) {
	handler := corsAPI(
		[]string{"https://linearbits.com"},
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }),
		120,
		30,
	)
	post := func(token string) int {
		request := httptest.NewRequest(http.MethodPost, "/api/extension/v1/applications/status", strings.NewReader(`{}`))
		request.RemoteAddr = "203.0.113.7:4000"
		request.Header.Set("Origin", "chrome-extension://abcdefghijklmnop")
		request.Header.Set("Authorization", "Bearer "+token)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		return response.Code
	}
	for _, token := range []string{"ljx_first", "ljx_second"} {
		for i := 0; i < 100; i++ {
			if code := post(token); code != http.StatusNoContent {
				t.Fatalf("%s call %d from a shared address = %d, want its own budget", token, i+1, code)
			}
		}
	}
	limited := false
	for i := 0; i < 30 && !limited; i++ {
		limited = post("ljx_first") == http.StatusTooManyRequests
	}
	if !limited {
		t.Fatal("one token kept going past its own budget")
	}
}
