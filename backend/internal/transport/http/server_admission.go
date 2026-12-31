package server

import (
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (p routePolicy) admissionLimit(next http.Handler, maxInflight int) http.Handler {
	return p.newAdmissionLimiter(maxInflight, clientip.ResolverFromEnv())(next)
}

func (p routePolicy) newAdmissionLimiter(maxInflight int, ipResolver clientip.Resolver) func(http.Handler) http.Handler {
	if maxInflight <= 0 {
		maxInflight = 256
	}
	slots := make(chan struct{}, maxInflight)
	// Upload routes read megabytes on a budget of a minute or more, and some
	// are open to anyone (a feedback report), so a few clients trickling bodies
	// could hold every shared slot and turn the whole API into "server busy".
	// They take an eighth of the cap as a pool of their own instead.
	uploadSlots := make(chan struct{}, max(1, maxInflight/8))
	// The other routes uploadReadDeadline gives the long read window (the
	// multi-megabyte JSON saves: an interview, a study canvas) held a shared
	// slot for the whole five minutes a trickled body may take. They get a pool
	// apart from the uploads too, so trickled anonymous feedback cannot turn
	// every autosave into "server busy".
	largeSaveSlots := make(chan struct{}, max(1, maxInflight/4))
	// A declared stream (a Jobs notification stream) holds its request for its budget
	// and the browser reconnects three seconds after it ends, so every open Jobs
	// tab sat on a shared slot almost permanently: a few hundred tabs answered
	// every other API call "server busy". Streams take a pool of their own, and
	// one signed-in client may hold only a few of them. A refused stream is not
	// lost: EventSource gives up on a non-200 and the client polls instead.
	streamSlots := make(chan struct{}, max(1, maxInflight/2))
	streamClients := newStreamClientCap(maxNotificationStreamsPerClient)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			pool := slots
			if p.isUploadRoute(r) || isLessonMediaUploadRoute(r) || isERPUploadPath(r.URL.Path) {
				pool = uploadSlots
			} else if p.acceptsLargeBody(r) {
				pool = largeSaveSlots
			}
			if b, ok := p.budget(r); ok && b.Stream {
				client := sessionClientKey(r, ipResolver.LimitKey(r))
				if !streamClients.acquire(client) {
					w.Header().Set("Retry-After", strconv.Itoa(notificationStreamRetryAfterSeconds))
					httputil.WriteErr(w, http.StatusTooManyRequests, "too many notification streams")
					return
				}
				defer streamClients.release(client)
				pool = streamSlots
			}
			select {
			case pool <- struct{}{}:
				defer func() { <-pool }()
				next.ServeHTTP(w, r)
			default:
				w.Header().Set("Retry-After", "1")
				httputil.WriteErr(w, http.StatusServiceUnavailable, "server busy")
			}
		})
	}
}

// maxNotificationStreamsPerClient bounds the Jobs notification streams one
// client (session cookie and address, readClientKey) may hold at once. A Jobs
// tab opens one for its candidate scope and at most one for an organization,
// so this covers two tabs; further tabs poll instead.
const maxNotificationStreamsPerClient = 4

// notificationStreamRetryAfterSeconds is the Retry-After on a refused stream.
const notificationStreamRetryAfterSeconds = 30

// streamClientCap counts the long-lived streams each client holds. An entry
// exists only while that client has a stream open, so the map is bounded by the
// stream pool.
type streamClientCap struct {
	mu    sync.Mutex
	open  map[string]int
	limit int
}

func newStreamClientCap(limit int) *streamClientCap {
	return &streamClientCap{open: make(map[string]int), limit: max(1, limit)}
}

func (c *streamClientCap) acquire(client string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.open[client] >= c.limit {
		return false
	}
	c.open[client]++
	return true
}

func (c *streamClientCap) release(client string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.open[client] <= 1 {
		delete(c.open, client)
		return
	}
	c.open[client]--
}

func (p routePolicy) maxBytes(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, p.maxRequestBodyBytes(r))
		next.ServeHTTP(w, r)
	})
}

// defaultMaxRequestBodyBytes is the body cap of every /api route that neither
// declares its own (httproute.MaxBody) nor is singled out by
// tableMaxRequestBodyBytes.
const defaultMaxRequestBodyBytes = 2 << 20

// uploadBodyReadTimeout is how long a route that accepts a large body may take
// to receive it. The server-wide ReadTimeout (cmd/server) is short so a
// client trickling a small JSON body cannot hold a connection for minutes;
// upload routes get this longer window back per request.
const uploadBodyReadTimeout = 5 * time.Minute

func (p routePolicy) uploadReadDeadline(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if p.acceptsLargeBody(r) {
			_ = http.NewResponseController(w).SetReadDeadline(time.Now().Add(uploadBodyReadTimeout))
		}
		next.ServeHTTP(w, r)
	})
}

// isERPUploadPath reports an ERP route that takes a file: an upload of its own,
// one kept with a business record, or a supplier bill to read.
func isERPUploadPath(path string) bool {
	return strings.HasPrefix(path, "/api/v1/files") || path == "/api/v1/ai/bill/files" ||
		(strings.HasPrefix(path, "/api/v1/attachments/") && strings.HasSuffix(path, "/files"))
}

// acceptsLargeBody reports whether r is an upload: an /api route allowed more
// than the default body, or a service-token media upload on the outer mux.
func (p routePolicy) acceptsLargeBody(r *http.Request) bool {
	switch r.Method {
	case http.MethodPost, http.MethodPut, http.MethodPatch:
	default:
		return false
	}
	if strings.HasPrefix(r.URL.Path, "/api/v1/") {
		return isERPUploadPath(r.URL.Path) ||
			strings.HasSuffix(r.URL.Path, "/import")
	}
	if strings.HasPrefix(r.URL.Path, "/api/") {
		return p.maxRequestBodyBytes(r) > defaultMaxRequestBodyBytes
	}
	return strings.HasPrefix(r.URL.Path, "/v1/objects/") ||
		strings.HasPrefix(r.URL.Path, "/v1/files/") ||
		strings.HasPrefix(r.URL.Path, "/v1/plugins/")
}

// maxRequestBodyBytes is the body cap of r's route: the one it declared at
// registration, else the table's.
func (p routePolicy) maxRequestBodyBytes(r *http.Request) int64 {
	if opts, ok := p.declared(r); ok && opts.MaxBody > 0 {
		return opts.MaxBody
	}
	return tableMaxRequestBodyBytes(r)
}

func tableMaxRequestBodyBytes(r *http.Request) int64 {
	limit := int64(defaultMaxRequestBodyBytes)
	if isLessonMediaUploadRoute(r) {
		limit = 50 << 20
	}
	// A production bundle's source map runs past the 2 MB default; the handler
	// applies its own 8 MiB cap.
	if isErrorSourceMapUploadRoute(r) {
		limit = (8 << 20) + (64 << 10)
	}
	// An interview save carries the canvas (2 MB) next to the brief, questions,
	// rubric, timeline and settings (256 KB each) and the notes. Under the 2 MB
	// default a full board hit MaxBytesReader and came back as "invalid json",
	// and the handler's own per-field ceilings were unreachable.
	if r.Method == http.MethodPatch && strings.HasPrefix(r.URL.Path, "/api/interviews/") {
		limit = (3 << 20) + (512 << 10)
	}
	// A study canvas save is a 2 MB Yjs document as base64 JSON; the handler
	// applies its own 3 MB body cap, which the 2 MB default made unreachable.
	if r.Method == http.MethodPut && strings.HasPrefix(r.URL.Path, "/api/problem-canvases/") {
		limit = 3 << 20
	}
	// An authoring animation save sends JSON-escaped TSX; the handler enforces
	// its own 3,000,000-byte cap, which the 2 MB default made unreachable.
	if r.Method == http.MethodPut && strings.HasPrefix(r.URL.Path, "/api/authoring/animations/") {
		limit = 3 << 20
	}
	return limit
}
