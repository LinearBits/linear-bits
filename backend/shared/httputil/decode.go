package httputil

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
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
)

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
