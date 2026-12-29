package egress

import (
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/metrics"
)

func render(r *metrics.Registry) string {
	var out strings.Builder
	r.WriteText(&out)
	return out.String()
}

func TestClientPropagatesRequestIDAndRecordsMetrics(t *testing.T) {
	t.Parallel()
	var gotID, gotTrace string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotID = r.Header.Get(logging.RequestIDHeader)
		gotTrace = r.Header.Get("Traceparent")
		w.WriteHeader(http.StatusTeapot)
	}))
	defer srv.Close()

	registry := metrics.NewRegistry()
	client := NewClient(Options{Name: "demo", Registry: registry})
	ctx := logging.WithRequestID(t.Context(), "req-123")
	ctx = logging.WithTraceID(ctx, "4bf92f3577b34da6a3ce929d0e0e4736")
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL, nil)
	resp, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = io.Copy(io.Discard, resp.Body)
	_ = resp.Body.Close()

	if gotID != "req-123" {
		t.Errorf("X-Request-ID = %q, want req-123", gotID)
	}
	if !strings.HasPrefix(gotTrace, "00-4bf92f3577b34da6a3ce929d0e0e4736-") || !strings.HasSuffix(gotTrace, "-01") {
		t.Errorf("traceparent = %q", gotTrace)
	}
	if req.Header.Get(logging.RequestIDHeader) != "" {
		t.Error("the caller's request was modified")
	}
	out := render(registry)
	if !strings.Contains(out, `egress_requests_total{upstream="demo",method="GET",status_class="4xx"} 1`) ||
		!strings.Contains(out, `egress_request_duration_seconds_count{upstream="demo"} 1`) {
		t.Errorf("metrics missing:\n%s", out)
	}
}

func TestClientKeepsCallerHeaders(t *testing.T) {
	t.Parallel()
	var got string
	srv := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) { got = r.Header.Get(logging.RequestIDHeader) }))
	defer srv.Close()
	client := NewClient(Options{Registry: metrics.NewRegistry()})
	req, _ := http.NewRequestWithContext(logging.WithRequestID(t.Context(), "ctx-id"), http.MethodGet, srv.URL, nil)
	req.Header.Set(logging.RequestIDHeader, "caller-id")
	resp, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if got != "caller-id" {
		t.Fatalf("X-Request-ID = %q, want the caller's", got)
	}
}

func TestNoRedirectAndTimeoutMatchOptions(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/next" {
			t.Error("redirect was followed")
		}
		http.Redirect(w, r, "/next", http.StatusFound)
	}))
	defer srv.Close()
	client := NewClient(Options{Name: "r", NoRedirect: true, Timeout: 3_000_000_000, Registry: metrics.NewRegistry()})
	if client.Timeout != 3_000_000_000 {
		t.Fatalf("Timeout = %v", client.Timeout)
	}
	resp, err := client.Get(srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusFound {
		t.Fatalf("status = %d, want the 302 handed back", resp.StatusCode)
	}
}

func TestGuardRefusesBlockedDestinations(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("the blocked destination was reached")
	}))
	defer srv.Close()
	registry := metrics.NewRegistry()
	client := NewClient(Options{Name: "guarded", Registry: registry, Guard: func(addr netip.Addr) bool { return addr.IsLoopback() }})
	_, err := client.Get(srv.URL)
	if !errors.Is(err, ErrBlockedAddress) {
		t.Fatalf("err = %v, want ErrBlockedAddress", err)
	}
	if !strings.Contains(render(registry), `status_class="error"} 1`) {
		t.Errorf("a refused call was not counted as an error:\n%s", render(registry))
	}
}

func TestTransportOverrideIsUsed(t *testing.T) {
	t.Parallel()
	registry := metrics.NewRegistry()
	client := NewClient(Options{Name: "stub", Registry: registry, Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: http.StatusOK, Body: http.NoBody, Header: http.Header{}}, nil
	})})
	resp, err := client.Get("http://stub.invalid/")
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if !strings.Contains(render(registry), `upstream="stub",method="GET",status_class="2xx"} 1`) {
		t.Errorf("metrics missing:\n%s", render(registry))
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
