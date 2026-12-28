package logging

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"strings"
)

// RequestIDHeader is the canonical HTTP correlation header across LinearBits services.
const RequestIDHeader = "X-Request-ID"

const maxAcceptedRequestIDLen = 128

// NewRequestID generates a 24-hex-character correlation ID.
func NewRequestID() string {
	var b [12]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "req-fallback"
	}
	return hex.EncodeToString(b[:])
}

// SanitizeRequestID trims id and accepts safe ASCII correlation tokens up to
// maxAcceptedRequestIDLen bytes; otherwise returns "".
func SanitizeRequestID(id string) string {
	id = strings.TrimSpace(id)
	if id == "" || len(id) > maxAcceptedRequestIDLen {
		return ""
	}
	for i := range len(id) {
		c := id[i]
		valid := (c >= 'a' && c <= 'z') ||
			(c >= 'A' && c <= 'Z') ||
			(c >= '0' && c <= '9') ||
			c == '-' || c == '_' || c == '.'
		if !valid {
			return ""
		}
	}
	return id
}

// RequestIDMiddleware ensures every request carries a correlation request ID on
// r.Context(), r.Header, and w.Header().
// When trustUpstream is true, a valid incoming X-Request-ID header is preserved.
func RequestIDMiddleware(trustUpstream bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			reqID := ""
			if trustUpstream {
				reqID = SanitizeRequestID(r.Header.Get(RequestIDHeader))
			}
			if reqID == "" {
				reqID = NewRequestID()
			}
			r.Header.Set(RequestIDHeader, reqID)
			w.Header().Set(RequestIDHeader, reqID)
			ctx := WithRequestID(r.Context(), reqID)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}
