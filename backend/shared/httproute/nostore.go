package httproute

import (
	"net/http"
	"strings"
)

// NoStoreOnError makes a read's 4xx/5xx answer `no-store`. Content and scene
// reads choose a cacheable policy before they know how the request ends, so a
// transient 503 inherited `private, max-age=60` and the browser replayed the
// failure for a minute after the server had recovered. Successes keep the
// policy their handler set.
func NoStoreOnError(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		next(&noStoreErrorWriter{ResponseWriter: w}, r)
	}
}

type noStoreErrorWriter struct {
	http.ResponseWriter
	wroteHeader bool
}

func (w *noStoreErrorWriter) WriteHeader(code int) {
	if !w.wroteHeader {
		w.wroteHeader = true
		if code >= http.StatusBadRequest &&
			!strings.Contains(strings.ToLower(w.Header().Get("Cache-Control")), "no-store") {
			w.Header().Set("Cache-Control", "no-store")
		}
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *noStoreErrorWriter) Write(b []byte) (int, error) {
	w.wroteHeader = true
	return w.ResponseWriter.Write(b)
}

func (w *noStoreErrorWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }
