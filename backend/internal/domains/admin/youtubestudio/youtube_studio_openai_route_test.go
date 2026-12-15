package youtubestudio

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
)

// routeOpenAIToStub sends this test's calls to api.openai.com to the stub. An
// admin's own key is pinned to the provider's fixed endpoint (it never rides
// the platform's OPENAI_BASE_URL), so the stub has to stand in for that host.
func routeOpenAIToStub(t *testing.T, stub *httptest.Server) {
	t.Helper()
	target, err := url.Parse(stub.URL)
	if err != nil {
		t.Fatal(err)
	}
	base := http.DefaultTransport
	http.DefaultTransport = roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Host == "api.openai.com" {
			r = r.Clone(r.Context())
			r.URL.Scheme = target.Scheme
			r.URL.Host = target.Host
			r.Host = target.Host
		}
		return base.RoundTrip(r)
	})
	t.Cleanup(func() { http.DefaultTransport = base })
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
