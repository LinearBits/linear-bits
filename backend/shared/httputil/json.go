package httputil

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"unicode/utf8"
)

// WriteJSON sends a JSON payload.
func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// WriteErr sends a simple JSON error object.
func WriteErr(w http.ResponseWriter, status int, msg string) {
	WriteJSON(w, status, map[string]string{"error": msg})
}

// TimeoutErrBody is the JSON body for http.TimeoutHandler so timed-out routes
// match WriteErr("request timeout") on the wire (trailing newline from Encode).
const TimeoutErrBody = `{"error":"request timeout"}` + "\n"

// LogAndWriteErr logs the internal error structuredly and returns a safe public message.
func LogAndWriteErr(w http.ResponseWriter, err error, status int, publicMsg string, args ...any) {
	slog.Error("http handler error", append([]any{"error", err, "status", status}, args...)...)
	WriteErr(w, status, publicMsg)
}

// IsRequestCanceled distinguishes a vanished client from a server failure.
func IsRequestCanceled(r *http.Request, err error) bool {
	return r != nil && errors.Is(r.Context().Err(), context.Canceled) &&
		errors.Is(err, context.Canceled)
}

// LogAndWriteErrForRequest is LogAndWriteErr with the failing request's
// method, route pattern, and X-Request-ID attached, so a 500 spike shows up in
// Sentry/stdout already tagged with the endpoint and joinable back to the
// per-request access-log line — instead of an undifferentiated stream of
// identical "http handler error" events that can only be told apart by
// cross-referencing timestamps. The matched pattern is used instead of URL.Path
// so learner/profile ids embedded in routes never enter error logs.
func LogAndWriteErrForRequest(
	w http.ResponseWriter, r *http.Request, err error, status int, publicMsg string, args ...any,
) {
	if IsRequestCanceled(r, err) {
		slog.Debug("http handler canceled", "error", err)
		return
	}
	route := "unmatched"
	if r.Pattern != "" {
		route = r.Pattern
	}
	reqID := strings.TrimSpace(r.Header.Get("X-Request-ID"))
	if len(reqID) > 128 {
		reqID = reqID[:128]
	}
	LogAndWriteErr(w, err, status, publicMsg,
		append([]any{"method", r.Method, "route", route, "request_id", reqID}, args...)...)
}

// WriteClientErr reflects err.Error() only when it looks like a short curated
// client message (gap G013). Otherwise it logs the real error and returns publicMsg.
func WriteClientErr(w http.ResponseWriter, err error, status int, publicMsg string, args ...any) {
	if err == nil {
		WriteErr(w, status, publicMsg)
		return
	}
	if msg := strings.TrimSpace(err.Error()); isCuratedClientMessage(msg) {
		WriteErr(w, status, msg)
		return
	}
	LogAndWriteErr(w, err, status, publicMsg, args...)
}

func isCuratedClientMessage(msg string) bool {
	if msg == "" || utf8.RuneCountInString(msg) > 160 {
		return false
	}
	if strings.ContainsAny(msg, "\n\r\t") {
		return false
	}
	lower := strings.ToLower(msg)
	for _, needle := range []string{
		"sqlstate", "pq:", "pgx", "driver:", "connection refused",
		"dial tcp", "stack", "panic:", "runtime error", "violates",
	} {
		if strings.Contains(lower, needle) {
			return false
		}
	}
	return true
}
