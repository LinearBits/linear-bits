package egress

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func BenchmarkHTTPClientReuse(b *testing.B) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	}))
	defer srv.Close()

	pooled := NewClient(Options{
		Name:    "bench_pooled",
		Timeout: 5 * time.Second,
		Transport: &http.Transport{
			MaxIdleConns:        16,
			MaxIdleConnsPerHost: 16,
			IdleConnTimeout:     30 * time.Second,
		},
	})

	b.Run("fresh_transport_no_keepalive", func(b *testing.B) {
		b.ReportAllocs()
		for b.Loop() {
			c := &http.Client{
				Timeout:   5 * time.Second,
				Transport: &http.Transport{DisableKeepAlives: true},
			}
			resp, err := c.Get(srv.URL)
			if err != nil {
				b.Fatal(err)
			}
			_, _ = io.Copy(io.Discard, resp.Body)
			_ = resp.Body.Close()
		}
	})

	b.Run("pooled_egress_client", func(b *testing.B) {
		b.ReportAllocs()
		for b.Loop() {
			resp, err := pooled.Get(srv.URL)
			if err != nil {
				b.Fatal(err)
			}
			_, _ = io.Copy(io.Discard, resp.Body)
			_ = resp.Body.Close()
		}
	})
}

func BenchmarkStatusClass(b *testing.B) {
	b.Run("fmt_sprintf", func(b *testing.B) {
		b.ReportAllocs()
		var s string
		for b.Loop() {
			s = fmt.Sprintf("%dxx", 200/100)
		}
		_ = s
	})

	b.Run("switch_zero_alloc", func(b *testing.B) {
		b.ReportAllocs()
		var s string
		for b.Loop() {
			s = statusClass(200)
		}
		_ = s
	})
}
