package httputil

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
)

const (
	// DefaultMaxJSONBodyBytes caps JSON request bodies when callers pass <= 0.
	DefaultMaxJSONBodyBytes int64 = 1 << 20 // 1 MiB
	maxPaginationStart            = 1 << 30
)

var (
	// ErrRequestTooLarge indicates the JSON body exceeded the byte limit.
	ErrRequestTooLarge = errors.New("request body too large")
	// ErrInvalidJSON indicates malformed JSON or trailing tokens.
	ErrInvalidJSON = errors.New("invalid json payload")
	// ErrEmptyBody indicates the request carried no body bytes.
	ErrEmptyBody = errors.New("empty request body")
	// ErrNullBody indicates the root JSON value was literal null.
	ErrNullBody = errors.New("request body must not be null")
)

// DiscardResponseWriter is a no-op http.ResponseWriter for internal middleware
// adapters that invoke handlers without streaming a response to the network.
type DiscardResponseWriter struct{}

func (DiscardResponseWriter) Header() http.Header         { return http.Header{} }
func (DiscardResponseWriter) Write(b []byte) (int, error) { return len(b), nil }
func (DiscardResponseWriter) WriteHeader(int)             {}

type discardResponseWriter = DiscardResponseWriter

// DecodeJSONInto decodes a single non-null JSON object/value into dst, enforcing
// maxBytes via http.MaxBytesReader, rejecting trailing tokens, and optionally
// rejecting unknown fields when strict is true.
func DecodeJSONInto(w http.ResponseWriter, r *http.Request, dst any, maxBytes int64, strict bool) error {
	if r == nil || r.Body == nil {
		return ErrEmptyBody
	}
	if maxBytes <= 0 {
		maxBytes = DefaultMaxJSONBodyBytes
	}
	if w == nil {
		w = discardResponseWriter{}
	}
	limited := http.MaxBytesReader(w, r.Body, maxBytes)
	r.Body = limited
	dec := json.NewDecoder(limited)
	var payload json.RawMessage
	if err := dec.Decode(&payload); err != nil {
		if errors.Is(err, io.EOF) {
			return ErrEmptyBody
		}
		return decodeErr(err)
	}
	if bytes.Equal(bytes.TrimSpace(payload), []byte("null")) {
		return ErrNullBody
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return decodeErr(err)
	}
	inner := json.NewDecoder(bytes.NewReader(payload))
	if strict {
		inner.DisallowUnknownFields()
	}
	if err := inner.Decode(dst); err != nil {
		return ErrInvalidJSON
	}
	return nil
}

// DecodeStrictJSON decodes a single non-null JSON payload into dst while
// enforcing maxBytes, rejecting trailing tokens, and disallowing unknown fields.
func DecodeStrictJSON(w http.ResponseWriter, r *http.Request, dst any, maxBytes int64) error {
	return DecodeJSONInto(w, r, dst, maxBytes, true)
}

// IsClientGoneWriteError reports whether a response write error reflects a
// client disconnecting rather than a server encoding failure.
func IsClientGoneWriteError(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "context canceled") ||
		strings.Contains(msg, "broken pipe") ||
		strings.Contains(msg, "connection reset by peer") ||
		strings.Contains(msg, "client disconnected")
}

// DecodeJSON decodes a single JSON value from r.Body into T, enforcing maxBytes
// via http.MaxBytesReader and rejecting trailing tokens after the root value.
func DecodeJSON[T any](w http.ResponseWriter, r *http.Request, maxBytes int64) (T, error) {
	var out T
	if r == nil || r.Body == nil {
		return out, ErrInvalidJSON
	}
	if maxBytes <= 0 {
		maxBytes = DefaultMaxJSONBodyBytes
	}
	// MaxBytesReader tolerates a nil writer (it only tells a real one to close
	// the connection). A plain io.LimitReader in its place let a body of
	// exactly maxBytes+1 through and reported every longer one as invalid
	// JSON rather than too large.
	limited := http.MaxBytesReader(w, r.Body, maxBytes)
	if w != nil {
		r.Body = limited
	}
	dec := json.NewDecoder(limited)
	if err := dec.Decode(&out); err != nil {
		return out, decodeErr(err)
	}
	var extra any
	if err := dec.Decode(&extra); err != io.EOF {
		return out, decodeErr(err)
	}
	return out, nil
}

func decodeErr(err error) error {
	var maxErr *http.MaxBytesError
	if errors.As(err, &maxErr) {
		return ErrRequestTooLarge
	}
	return ErrInvalidJSON
}

// WriteDecodeErr answers a request body that did not decode: 413 with
// tooLargeMsg when it ran past its byte limit, else 400 with invalidMsg. Large
// text reported as "invalid json" sent people looking for a typo.
func WriteDecodeErr(w http.ResponseWriter, err error, invalidMsg, tooLargeMsg string) {
	var maxErr *http.MaxBytesError
	if errors.Is(err, ErrRequestTooLarge) || errors.As(err, &maxErr) {
		WriteErr(w, http.StatusRequestEntityTooLarge, tooLargeMsg)
		return
	}
	WriteErr(w, http.StatusBadRequest, invalidMsg)
}

// ParseLimitOffset parses non-negative `limit` and `offset` query parameters,
// clamping limit to [1, maxLimit] and falling back to defaultLimit.
func ParseLimitOffset(r *http.Request, defaultLimit, maxLimit int) (limit, offset int) {
	if defaultLimit <= 0 {
		defaultLimit = 50
	}
	if maxLimit <= 0 {
		maxLimit = 200
	}
	limit = defaultLimit
	if r == nil {
		return limit, 0
	}
	q := r.URL.Query()
	if raw := q.Get("limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			limit = n
		}
	}
	if limit > maxLimit {
		limit = maxLimit
	}
	if raw := q.Get("offset"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n >= 0 {
			offset = min(n, maxPaginationStart)
		}
	}
	return limit, offset
}

// ParseStartEnd parses admin-console style `_start` and `_end` query parameters,
// guarding against integer overflow and enforcing a bounded window [1, maxWindow].
func ParseStartEnd(r *http.Request, defaultWindow, maxWindow int) (start, end int) {
	if defaultWindow <= 0 {
		defaultWindow = 50
	}
	if maxWindow <= 0 {
		maxWindow = 200
	}
	start, end = 0, defaultWindow
	if r == nil {
		return start, end
	}
	q := r.URL.Query()
	if v := q.Get("_start"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n >= 0 {
			start = min(n, maxPaginationStart)
		}
	}
	if v := q.Get("_end"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > start {
			end = n
		}
	}
	if end-start > maxWindow {
		end = start + maxWindow
	}
	if end <= start {
		end = start + defaultWindow
	}
	return start, end
}
