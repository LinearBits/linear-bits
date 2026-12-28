package httputil

import (
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestWriteClientErrHidesInfrastructureAndUntaggedErrors(t *testing.T) {
	leaks := []string{
		"pq: duplicate key value violates unique constraint",
		"ERROR: null value in column violates not-null constraint (SQLSTATE 23502)",
		"failed to connect to `host=db user=pad`: dial tcp 10.0.0.4:5432: connect: connection refused",
		"pgx: conn closed",
		"runtime error: index out of range [3] with length 2",
		"s3: AccessDenied on bucket private-assets",
		"stripe: rate limit exceeded on sk_live key",
		"open /etc/secrets/key: permission denied",
	}
	for _, msg := range leaks {
		w := httptest.NewRecorder()
		WriteClientErr(w, errors.New(msg), http.StatusBadRequest, "invalid request")
		if strings.Contains(w.Body.String(), msg) {
			t.Errorf("leaked untagged internal detail to client: %q", msg)
		}
		if !strings.Contains(w.Body.String(), "invalid request") {
			t.Errorf("expected public fallback for %q, got %q", msg, w.Body.String())
		}
	}
}

func TestWriteClientErrFallsBackWithoutAnError(t *testing.T) {
	w := httptest.NewRecorder()
	WriteClientErr(w, nil, http.StatusBadRequest, "invalid request")
	if w.Code != http.StatusBadRequest {
		t.Fatalf("status = %d", w.Code)
	}
	if !strings.Contains(w.Body.String(), "invalid request") {
		t.Fatalf("body = %q, want the public message", w.Body.String())
	}
}

func TestWriteClientErrAllowsWrappedClientError(t *testing.T) {
	wrapped := fmt.Errorf("validation failed: %w", NewClientError("custom endpoint must use https"))
	w := httptest.NewRecorder()
	WriteClientErr(w, wrapped, http.StatusBadRequest, "invalid request")
	if !strings.Contains(w.Body.String(), "custom endpoint must use https") {
		t.Fatalf("body = %q, want explicit ClientError message", w.Body.String())
	}
}
