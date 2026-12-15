package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestPrivateBookDownloadDeadline(t *testing.T) {
	if adminBookRouteTimeout <= defaultAPITimeout || adminBookRouteTimeout >= ShutdownDrainTimeout {
		t.Fatalf("adminBookRouteTimeout=%s must exceed the default and stay inside the shutdown drain", adminBookRouteTimeout)
	}
	for _, method := range []string{http.MethodGet, http.MethodHead, http.MethodPost} {
		for _, path := range []string{"/api/admin/books/problem-memory-rooms.pdf", "/api/auth/me"} {
			handler := aiRouteTimeout(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				deadline, ok := r.Context().Deadline()
				if !ok {
					t.Fatal("missing deadline")
				}
				want := 10 * time.Second
				if path == "/api/admin/books/problem-memory-rooms.pdf" && method != http.MethodPost {
					want = adminBookRouteTimeout
				}
				remaining := time.Until(deadline)
				if remaining > want || remaining < want-time.Second {
					t.Fatalf("%s %s deadline=%s want=%s", method, path, remaining, want)
				}
				w.WriteHeader(http.StatusNoContent)
			}))
			handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(method, path, nil))
		}
	}
}
