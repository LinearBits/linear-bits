package httputil

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// isCuratedClientMessage is the single gate deciding whether a raw Go error
// reaches an API client. It is imported at ~101 sites across the pad service, so
// a hole here leaks internals from every one of them at once. These cases pin
// the shape of that decision rather than one happy path per direction.

func TestCuratedMessageRejectsInfrastructureLeaks(t *testing.T) {
	// Each of these has appeared verbatim in a driver/runtime error. None may
	// ever be echoed to a caller.
	leaks := []string{
		"pq: duplicate key value violates unique constraint",
		"ERROR: null value in column violates not-null constraint (SQLSTATE 23502)",
		"failed to connect to `host=db user=pad`: dial tcp 10.0.0.4:5432: connect: connection refused",
		"pgx: conn closed",
		"sql: database is closed driver: bad connection",
		"runtime error: index out of range [3] with length 2",
		"panic: assignment to entry in nil map",
		"goroutine 1 [running]: stack trace follows",
		"x509: certificate signed by unknown authority",
		"tls: handshake failure",
		"lookup api.internal: no such host",
		"read tcp 10.0.0.1:443->10.0.0.2:1234: i/o timeout",
		"context deadline exceeded",
		"EOF",
	}
	for _, msg := range leaks {
		if isCuratedClientMessage(msg) {
			t.Errorf("leaked internal detail to client: %q", msg)
		}
	}
}

func TestCuratedMessageAllowsAuthoredCopy(t *testing.T) {
	authored := []string{
		"please provide a valid email",
		"sign in required",
		"answer all drawn questions",
		"that room code is already taken",
		"credit top-ups are unavailable right now",
	}
	for _, msg := range authored {
		if !isCuratedClientMessage(msg) {
			t.Errorf("suppressed an authored client message: %q", msg)
		}
	}
}

func TestCuratedMessageRejectsUnboundedAndMultilineText(t *testing.T) {
	if isCuratedClientMessage("") {
		t.Error("empty message should not be echoed")
	}
	if isCuratedClientMessage(strings.Repeat("a", 161)) {
		t.Error("over-long message should not be echoed")
	}
	if !isCuratedClientMessage(strings.Repeat("a", 160)) {
		t.Error("a message exactly at the limit should still be echoed")
	}
	// Newlines and tabs are how a wrapped error smuggles a stack trace or a
	// second error into what looks like one curated sentence.
	for _, msg := range []string{"bad input\nsecond line", "bad input\rmore", "bad input\tmore"} {
		if isCuratedClientMessage(msg) {
			t.Errorf("multiline message should not be echoed: %q", msg)
		}
	}
}

func TestCuratedMessageMatchIsCaseInsensitive(t *testing.T) {
	// Postgres and pgx both vary the case of these markers between versions.
	for _, msg := range []string{
		"PQ: duplicate key",
		"SQLSTATE 23505",
		"Dial TCP failed",
		"Runtime Error: nil dereference",
	} {
		if isCuratedClientMessage(msg) {
			t.Errorf("case variation slipped past the filter: %q", msg)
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

func TestWriteClientErrKeepsWrappedInternalsHidden(t *testing.T) {
	// Wrapping is the common way an infrastructure error reaches a handler:
	// the curated-looking prefix must not buy the whole string a free pass.
	wrapped := errors.New("could not save your note: pq: deadlock detected")
	w := httptest.NewRecorder()
	WriteClientErr(w, wrapped, http.StatusInternalServerError, "save failed")
	body := w.Body.String()
	if strings.Contains(body, "pq:") || strings.Contains(body, "deadlock") {
		t.Fatalf("leaked wrapped internal error: %q", body)
	}
	if !strings.Contains(body, "save failed") {
		t.Fatalf("body = %q, want the public message", body)
	}
}

func TestWriteClientErrAllowsExplicitClientError(t *testing.T) {
	w := httptest.NewRecorder()
	WriteClientErr(w, NewClientError("custom endpoint must use https"), http.StatusBadRequest, "invalid request")
	if !strings.Contains(w.Body.String(), "custom endpoint must use https") {
		t.Fatalf("body = %q, want explicit ClientError message", w.Body.String())
	}
}
