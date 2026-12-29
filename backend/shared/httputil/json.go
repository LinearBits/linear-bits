package httputil

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/logging"
)

// WriteJSON sends a JSON payload.
func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil && isEncodeFault(err) {
		logEncodeFault(context.Background(), status, err)
	}
}

func logEncodeFault(ctx context.Context, status int, err error) {
	if ctx == nil {
		ctx = context.Background()
	}
	slog.ErrorContext(ctx, "http response could not be encoded; the client got an empty body", "status", status, "error", err)
}

// isEncodeFault separates a value json cannot encode, which is a server bug,
// from a write to a client that has gone away.
func isEncodeFault(err error) bool {
	var unsupportedType *json.UnsupportedTypeError
	var unsupportedValue *json.UnsupportedValueError
	var marshaler *json.MarshalerError
	return errors.As(err, &unsupportedType) || errors.As(err, &unsupportedValue) || errors.As(err, &marshaler)
}

// WriteErr sends a unified RFC 7807 superset error envelope. request_id comes
// from the X-Request-ID response header the request-id middleware sets, so a
// bare WriteErr is correlated like any other response. Callers with access to
// *http.Request should still prefer WriteErrForRequest, which also fills
// trace_id.
func WriteErr(w http.ResponseWriter, status int, msg string) {
	WriteProblem(w, nil, NewProblem(nil, status, DefaultCodeForStatus(status), msg))
}

// TimeoutErrBody is the JSON body for http.TimeoutHandler so timed-out routes
// match the unified RFC 7807 superset envelope on the wire. Its problem type
// follows ConfigureErrorTypeBaseURL like every other problem.
func TimeoutErrBody() string {
	const detail = "request timeout"
	body, err := json.Marshal(Problem{
		Type:   problemTypeURI("request_timeout"),
		Title:  "Gateway Timeout",
		Status: http.StatusGatewayTimeout,
		Detail: detail,
		Error:  detail,
		Code:   "request_timeout",
	})
	if err != nil {
		// Problem holds only strings and an int; json cannot fail on it.
		return `{"status":504,"code":"request_timeout"}` + "\n"
	}
	return string(body) + "\n"
}

// LogAndWriteErr logs the internal error structuredly and returns a safe public message.
// It carries any X-Request-ID the middleware placed on w so logs stay correlated
// with the response body. Prefer LogAndWriteErrForRequest whenever *http.Request
// is available (which also records method, route pattern, and trace_id).
func LogAndWriteErr(w http.ResponseWriter, err error, status int, publicMsg string, args ...any) {
	ctx := context.Background()
	reqID := ""
	if w != nil {
		reqID = logging.SanitizeRequestID(w.Header().Get(logging.RequestIDHeader))
		if reqID != "" {
			ctx = logging.WithRequestID(ctx, reqID)
		}
	}
	base := []any{"error", err, "status", status}
	if reqID != "" {
		base = append(base, "request_id", reqID)
	}
	slog.ErrorContext(ctx, "http handler error", append(base, args...)...)
	WriteErr(w, status, publicMsg)
}

// IsRequestCanceled distinguishes a vanished client from a server failure.
func IsRequestCanceled(r *http.Request, err error) bool {
	return r != nil && errors.Is(r.Context().Err(), context.Canceled) &&
		errors.Is(err, context.Canceled)
}

// LogAndWriteErrForRequest logs the internal error with context correlation
// (method, matched route pattern, request_id, trace_id) and writes a safe
// unified RFC 7807 superset error response.
func LogAndWriteErrForRequest(
	w http.ResponseWriter, r *http.Request, err error, status int, publicMsg string, args ...any,
) {
	if IsRequestCanceled(r, err) {
		slog.DebugContext(r.Context(), "http handler canceled", "error", err)
		return
	}
	route := "unmatched"
	reqID := ""
	method := ""
	ctx := context.Background()
	if r != nil {
		ctx = r.Context()
		method = r.Method
		if r.Pattern != "" {
			route = r.Pattern
		}
		reqID = logging.RequestIDFromContext(ctx)
		if reqID == "" {
			reqID = strings.TrimSpace(r.Header.Get(logging.RequestIDHeader))
		}
		if len(reqID) > 128 {
			reqID = reqID[:128]
		}
	}
	slog.ErrorContext(
		ctx,
		"http handler error",
		append([]any{"error", err, "status", status, "method", method, "route", route, "request_id", reqID}, args...)...,
	)
	WriteErrForRequest(w, r, status, DefaultCodeForStatus(status), publicMsg)
}

// ClientError marks an error explicitly approved for HTTP responses.
// Only errors wrapped with NewClientError / NewCodedClientError are echoed
// verbatim by WriteClientErr and WriteClientErrForRequest.
type ClientError struct {
	Status int
	Code   string
	Msg    string
	Fields map[string]any
}

func (e ClientError) Error() string { return e.Msg }

// Is compares ClientError values by Status, Code, and Msg because the Fields
// map makes ClientError non-comparable under Go's default errors.Is equality.
func (e ClientError) Is(target error) bool {
	t, ok := target.(ClientError)
	return ok && e.Status == t.Status && e.Code == t.Code && e.Msg == t.Msg
}

// NewClientError returns an explicitly allowlisted client-safe error.
func NewClientError(msg string) error { return ClientError{Msg: msg} }

// NewCodedClientError returns an allowlisted client-safe error with status,
// machine-readable code, and optional structured field errors.
func NewCodedClientError(status int, code, msg string, fields map[string]any) error {
	return ClientError{
		Status: status,
		Code:   strings.TrimSpace(code),
		Msg:    msg,
		Fields: fields,
	}
}

// WriteClientErr reflects err ONLY when wrapped as an explicit ClientError.
// All other errors are logged internally and masked with publicMsg to prevent
// accidental internal/driver/SDK detail leaks.
func WriteClientErr(w http.ResponseWriter, err error, status int, publicMsg string, args ...any) {
	writeClientErr(w, nil, err, status, publicMsg, args...)
}

// WriteClientErrForRequest is the request-correlated version of WriteClientErr.
func WriteClientErrForRequest(w http.ResponseWriter, r *http.Request, err error, status int, publicMsg string, args ...any) {
	writeClientErr(w, r, err, status, publicMsg, args...)
}

func writeClientErr(w http.ResponseWriter, r *http.Request, err error, status int, publicMsg string, args ...any) {
	if err == nil {
		WriteErrForRequest(w, r, status, DefaultCodeForStatus(status), publicMsg)
		return
	}
	var ce ClientError
	if errors.As(err, &ce) && strings.TrimSpace(ce.Msg) != "" {
		respStatus := status
		if ce.Status > 0 {
			respStatus = ce.Status
		}
		code := ce.Code
		if code == "" {
			code = DefaultCodeForStatus(respStatus)
		}
		p := NewProblem(r, respStatus, code, strings.TrimSpace(ce.Msg))
		if len(ce.Fields) > 0 {
			p.Fields = ce.Fields
		}
		WriteProblem(w, r, p)
		return
	}
	if r != nil {
		LogAndWriteErrForRequest(w, r, err, status, publicMsg, args...)
		return
	}
	LogAndWriteErr(w, err, status, publicMsg, args...)
}
