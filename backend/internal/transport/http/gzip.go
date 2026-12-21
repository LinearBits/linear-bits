package server

import (
	"compress/gzip"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

var gzipWriterPool = sync.Pool{
	New: func() any {
		w, err := gzip.NewWriterLevel(io.Discard, gzip.BestSpeed)
		if err != nil {
			return gzip.NewWriter(io.Discard)
		}
		return w
	},
}

func acceptsGzip(r *http.Request) bool {
	if r == nil {
		return false
	}
	if r.Method == http.MethodHead || isWebSocketUpgrade(r) {
		return false
	}
	// "gzip;q=0" is an explicit refusal; a substring match read it as consent.
	for rest := r.Header.Get("Accept-Encoding"); rest != ""; {
		var part string
		part, rest, _ = strings.Cut(rest, ",")
		coding, params, _ := strings.Cut(part, ";")
		coding = strings.TrimSpace(coding)
		if strings.EqualFold(coding, "gzip") || strings.EqualFold(coding, "x-gzip") {
			return !zeroQuality(params)
		}
	}
	return false
}

func zeroQuality(params string) bool {
	for params != "" {
		var param string
		param, params, _ = strings.Cut(params, ";")
		name, value, _ := strings.Cut(param, "=")
		if strings.EqualFold(strings.TrimSpace(name), "q") {
			q, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
			return err == nil && q == 0
		}
	}
	return false
}

func gzipJSON(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// A Range request is answered with byte offsets into the identity body
		// (http.ServeContent); encoding it would make Content-Range lie.
		if !acceptsGzip(r) || r.Header.Get("Range") != "" {
			next.ServeHTTP(w, r)
			return
		}
		encoder := &gzipResponseWriter{ResponseWriter: w}
		completed := false
		defer func() { encoder.close(completed) }()
		next.ServeHTTP(encoder, r)
		completed = true
	})
}

type gzipResponseWriter struct {
	http.ResponseWriter
	gz          *gzip.Writer
	wroteHeader bool
	skipped     bool
	// deciding holds the status and the first bytes of a compressible body
	// whose length was not declared, until gzipMinBytes of it have arrived.
	// JSON handlers never declare one, so gzipMinBytes only ever applied to
	// file downloads and every {"ok":true} went out gzipped and larger.
	deciding bool
	status   int
	pending  []byte
}

func (w *gzipResponseWriter) WriteHeader(status int) {
	if w.wroteHeader {
		return
	}
	w.wroteHeader = true
	if status == http.StatusNoContent || status == http.StatusNotModified ||
		status == http.StatusPartialContent || !worthCompressing(w.Header()) {
		w.skipped = true
		w.ResponseWriter.WriteHeader(status)
		return
	}
	if w.Header().Get("Content-Length") == "" {
		w.deciding = true
		w.status = status
		return
	}
	w.startGzip(status)
}

func (w *gzipResponseWriter) startGzip(status int) {
	w.Header().Del("Content-Length")
	w.Header().Set("Content-Encoding", "gzip")
	appendVaryAcceptEncoding(w.Header())
	w.ResponseWriter.WriteHeader(status)
	writer := gzipWriterPool.Get().(*gzip.Writer)
	writer.Reset(w.ResponseWriter)
	w.gz = writer
}

// commitGzip ends the deciding state by compressing what was held back.
func (w *gzipResponseWriter) commitGzip() error {
	w.deciding = false
	w.startGzip(w.status)
	pending := w.pending
	w.pending = nil
	if len(pending) == 0 {
		return nil
	}
	_, err := w.gz.Write(pending)
	return err
}

func (w *gzipResponseWriter) Write(b []byte) (int, error) {
	if !w.wroteHeader {
		// net/http would sniff the identity body; past this point it would sniff
		// the gzip stream and label every untyped response application/x-gzip.
		if _, typed := w.Header()["Content-Type"]; !typed && len(b) > 0 {
			w.Header().Set("Content-Type", http.DetectContentType(b))
		}
		w.WriteHeader(http.StatusOK)
	}
	if w.deciding {
		if len(w.pending)+len(b) < gzipMinBytes {
			w.pending = append(w.pending, b...)
			return len(b), nil
		}
		if err := w.commitGzip(); err != nil {
			return 0, err
		}
	}
	if w.skipped || w.gz == nil {
		return w.ResponseWriter.Write(b)
	}
	return w.gz.Write(b)
}

func (w *gzipResponseWriter) Flush() {
	// Flushing commits the headers, so the encoding decision has to come first.
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	if w.deciding {
		_ = w.commitGzip()
	}
	if w.gz != nil {
		_ = w.gz.Flush()
	}
	if flusher, ok := w.ResponseWriter.(http.Flusher); ok {
		flusher.Flush()
	}
}

func (w *gzipResponseWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (w *gzipResponseWriter) close(completed bool) {
	if !completed {
		// Handler panicked before returning: discard any buffered small body so
		// recoverPanic can abort or emit 500 instead of committing a truncated 200.
		w.deciding = false
		w.pending = nil
		if w.gz != nil {
			w.gz.Reset(io.Discard)
			gzipWriterPool.Put(w.gz)
			w.gz = nil
		}
		return
	}
	if w.deciding {
		// The whole body stayed under gzipMinBytes: send it as it is.
		w.deciding = false
		w.Header().Set("Content-Length", strconv.Itoa(len(w.pending)))
		w.ResponseWriter.WriteHeader(w.status)
		if len(w.pending) > 0 {
			_, _ = w.ResponseWriter.Write(w.pending)
		}
		w.pending = nil
		return
	}
	if w.gz == nil {
		return
	}
	_ = w.gz.Close()
	w.gz.Reset(io.Discard)
	gzipWriterPool.Put(w.gz)
	w.gz = nil
}

// gzipMinBytes is the declared body size below which gzip's framing and CPU
// cost more than they save.
const gzipMinBytes = 1024

// worthCompressing reports whether a response with these headers should be
// gzipped: not already encoded, not a byte range, not a tiny declared body,
// and not a format that is already compressed.
func worthCompressing(header http.Header) bool {
	if header.Get("Content-Encoding") != "" || header.Get("Content-Range") != "" {
		return false
	}
	if raw := header.Get("Content-Length"); raw != "" {
		if n, err := strconv.ParseInt(raw, 10, 64); err == nil && n < gzipMinBytes {
			return false
		}
	}
	return compressibleContentType(header.Get("Content-Type"))
}

func compressibleContentType(contentType string) bool {
	raw := contentType
	if i := strings.IndexByte(raw, ';'); i >= 0 {
		raw = raw[:i]
	}
	// Fast path for the overwhelmingly most common API and page responses
	if raw == "application/json" || raw == "text/html" || raw == "text/plain" || raw == "text/css" || raw == "application/javascript" {
		return true
	}
	mediaType := strings.ToLower(strings.TrimSpace(raw))
	switch {
	case mediaType == "":
		// Untyped by the time headers commit (WriteHeader before any Write):
		// left as identity so net/http can still sniff the real body.
		return false
	case mediaType == "image/svg+xml":
		return true
	case mediaType == "text/event-stream":
		return false
	case strings.HasPrefix(mediaType, "image/"),
		strings.HasPrefix(mediaType, "audio/"),
		strings.HasPrefix(mediaType, "video/"),
		strings.HasPrefix(mediaType, "font/woff"):
		return false
	}
	switch mediaType {
	case "application/pdf", "application/zip", "application/gzip", "application/x-gzip",
		"application/octet-stream", "application/x-7z-compressed", "application/x-bzip2",
		"application/vnd.rar", "application/x-rar-compressed", "application/zstd",
		"application/x-xz", "application/epub+zip":
		return false
	}
	return true
}

// appendVaryAcceptEncoding adds Accept-Encoding without disturbing the Vary
// values already there. It used to Set() the first value plus Accept-Encoding,
// which silently dropped every later one: corsAPI adds "Origin" before the
// handler runs, so a handler's own "Vary: Cookie" — the catalog's per-profile
// paywall flags, a learner's scene allowance — was always the one lost, and a
// browser kept serving the signed-out response after sign-in (or one account's
// response to the next).
func appendVaryAcceptEncoding(header http.Header) {
	if header == nil {
		return
	}
	for _, value := range header.Values("Vary") {
		if strings.Contains(strings.ToLower(value), "accept-encoding") {
			return
		}
	}
	header.Add("Vary", "Accept-Encoding")
}
