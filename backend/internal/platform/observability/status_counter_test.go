package observability

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

func TestStatusCounterCountsOnlyServerErrorsAndResetsOnSwap(t *testing.T) {
	c := &StatusCounter{}
	h := c.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ok":
			w.WriteHeader(http.StatusOK)
		case "/bad":
			w.WriteHeader(http.StatusBadRequest)
		case "/boom":
			w.WriteHeader(http.StatusBadGateway)
		default:
			// Implicit 200 via Write.
			_, _ = w.Write([]byte("hi"))
		}
	}))
	for _, path := range []string{"/ok", "/bad", "/boom", "/boom", "/implicit"} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	}
	fiveXX, total := c.Swap()
	if fiveXX != 2 || total != 5 {
		t.Fatalf("Swap() = (%d, %d), want (2, 5)", fiveXX, total)
	}
	if fiveXX, total := c.Swap(); fiveXX != 0 || total != 0 {
		t.Fatalf("second Swap() = (%d, %d), want zeros", fiveXX, total)
	}
}

func TestStatusCounterLeavesWebSocketUpgradesUnwrapped(t *testing.T) {
	c := &StatusCounter{}
	var sawRecorder bool
	h := c.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, sawRecorder = w.(*statusRecorder)
		w.WriteHeader(http.StatusInternalServerError)
	}))
	req := httptest.NewRequest(http.MethodGet, "/ws", nil)
	req.Header.Set("Upgrade", "websocket")
	h.ServeHTTP(httptest.NewRecorder(), req)
	if sawRecorder {
		t.Fatal("a WebSocket upgrade must receive the raw ResponseWriter (Hijack)")
	}
	if fiveXX, _ := c.Swap(); fiveXX != 0 {
		t.Fatalf("websocket 5xx counted: %d", fiveXX)
	}

	// Spoofed Upgrade header on an ordinary API path must still be counted.
	spoofed := httptest.NewRequest(http.MethodGet, "/api/boom", nil)
	spoofed.Header.Set("Upgrade", "websocket")
	spoofed.Header.Set("Connection", "Upgrade")
	h.ServeHTTP(httptest.NewRecorder(), spoofed)
	if !sawRecorder {
		t.Fatal("spoofed Upgrade header on /api/boom bypassed statusRecorder")
	}
	if fiveXX, total := c.Swap(); fiveXX != 1 || total != 1 {
		t.Fatalf("spoofed Upgrade Swap() = (%d, %d), want (1, 1)", fiveXX, total)
	}
}

func TestStatusCounterNilIsSafe(t *testing.T) {
	var c *StatusCounter
	c.Record(500)
	if a, b := c.Swap(); a != 0 || b != 0 {
		t.Fatal("nil counter must read as zero")
	}
}

func TestStatusCounterCountsAPanicAsAServerError(t *testing.T) {
	c := &StatusCounter{}
	h := c.Middleware(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic("boom")
	}))
	func() {
		defer func() {
			if recover() == nil {
				t.Fatal("the panic must still reach the recovering middleware")
			}
		}()
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/panic", nil))
	}()
	abort := c.Middleware(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic(http.ErrAbortHandler)
	}))
	func() {
		defer func() { _ = recover() }()
		abort.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/abort", nil))
	}()
	if fiveXX, total := c.Swap(); fiveXX != 1 || total != 2 {
		t.Fatalf("Swap() = (%d, %d), want (1, 2)", fiveXX, total)
	}
}

// A kill switch that is off answers 503 on purpose. Counting those paged the
// 5xx-rate alert whenever an operator drained a feature; a 503 with no closed
// flag behind it, or another 5xx beside a closed flag, still counts.
func TestStatusCounterSkipsKillSwitchDrains(t *testing.T) {
	c := &StatusCounter{}
	gate := featureflags.StaticGate{featureflags.Key("test_drained"): false, featureflags.Key("test_live"): true}
	h := c.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/drained":
			if !featureflags.Enabled(r.Context(), gate, featureflags.Key("test_drained")) {
				w.WriteHeader(http.StatusServiceUnavailable)
				return
			}
		case "/live-but-down":
			if featureflags.Enabled(r.Context(), gate, featureflags.Key("test_live")) {
				w.WriteHeader(http.StatusServiceUnavailable)
				return
			}
		case "/closed-then-crash":
			_ = featureflags.Enabled(r.Context(), gate, featureflags.Key("test_drained"))
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))
	for _, path := range []string{"/drained", "/drained", "/live-but-down", "/closed-then-crash"} {
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, path, nil))
	}
	if fiveXX, total := c.Swap(); fiveXX != 2 || total != 4 {
		t.Fatalf("Swap() = (%d, %d), want (2, 4): drains skipped, real failures counted", fiveXX, total)
	}
}

// The Sentry middleware reported each kill-switch 503 the counter ignores. It
// sits inside the counter on the global chain, so both must read one note.
func TestSentryMiddlewareSkipsKillSwitchDrainsInsideTheCounter(t *testing.T) {
	calls := enableWithSink(t)
	c := &StatusCounter{}
	gate := featureflags.StaticGate{featureflags.Key("test_drained"): false}
	h := c.Middleware(Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/drained" && !featureflags.Enabled(r.Context(), gate, featureflags.Key("test_drained")) {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusInternalServerError)
	})))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/drained", nil))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/broken", nil))
	if len(*calls) != 1 {
		t.Fatalf("sentry captures = %d, want only the real 500", len(*calls))
	}
	if fiveXX, total := c.Swap(); fiveXX != 1 || total != 2 {
		t.Fatalf("Swap() = (%d, %d), want (1, 2)", fiveXX, total)
	}
}
