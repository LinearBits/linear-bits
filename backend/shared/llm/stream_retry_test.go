package llm

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestStreamRetriesABusyProviderAndNotARefusal(t *testing.T) {
	for _, tc := range []struct {
		name         string
		first, calls int
		ok           bool
	}{
		{"busy", http.StatusTooManyRequests, 2, true},
		{"down", http.StatusBadGateway, 2, true},
		{"refused", http.StatusUnauthorized, 1, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				calls++
				if calls == 1 {
					w.WriteHeader(tc.first)
					return
				}
				w.Header().Set("Content-Type", "text/event-stream")
				_, _ = io.WriteString(w, "data: [DONE]\n\n")
			}))
			defer srv.Close()
			c := NewClientWithKey("sk-test")
			c.baseURL = srv.URL
			res, finish, err := c.doStreamPost(context.Background(), srv.URL, []byte(`{}`))
			if (err == nil) != tc.ok || calls != tc.calls {
				t.Fatalf("err = %v after %d calls", err, calls)
			}
			if res != nil {
				res.Body.Close()
				finish(nil)
			}
		})
	}
}
