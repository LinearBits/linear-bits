// Package egress builds the *http.Client every outbound call should use. A
// client from NewClient carries the caller's request id (and trace id) to the
// upstream, records call count and latency per named upstream, and can refuse
// connections to addresses a netguard policy blocks.
//
// A bare &http.Client{} has none of that: its calls are invisible in metrics
// and cannot be tied back to the request that caused them. The archtest
// ratchet in internal/archtest forbids adding new ones.
package egress

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/metrics"
)

// Guard reports whether addr is a destination the client must not connect to.
// netguard.IsBlockedAddr has this shape.
type Guard func(addr netip.Addr) bool

// Options configures NewClient.
type Options struct {
	// Name labels the upstream in metrics (low cardinality: "resend", not a URL).
	Name string
	// Timeout is http.Client.Timeout; zero means none, as on a bare client.
	Timeout time.Duration
	// NoRedirect returns redirect responses to the caller instead of following
	// them (http.ErrUseLastResponse).
	NoRedirect bool
	// Guard, when set, refuses to dial any address it blocks. It applies to the
	// default transport only: a caller that passes Transport owns its dialing.
	Guard Guard
	// Transport is the underlying round tripper. Nil means http.DefaultTransport,
	// looked up per request so a test that swaps it still intercepts calls.
	Transport http.RoundTripper
	// Registry receives the metrics; nil means metrics.Default().
	Registry *metrics.Registry
}

// ErrBlockedAddress is returned when Guard refuses a destination.
var ErrBlockedAddress = errors.New("egress: destination address is blocked")

// NewClient returns an instrumented *http.Client.
func NewClient(opts Options) *http.Client {
	name := strings.TrimSpace(opts.Name)
	if name == "" {
		name = "unnamed"
	}
	registry := opts.Registry
	if registry == nil {
		registry = metrics.Default()
	}
	base := opts.Transport
	if base == nil && opts.Guard != nil {
		base = guardedTransport(opts.Guard)
	}
	client := &http.Client{
		Timeout: opts.Timeout,
		Transport: &roundTripper{
			base: base,
			name: name,
			total: registry.Counter("egress_requests_total",
				"Outbound HTTP calls by upstream, method and status class (error = no response).",
				"upstream", "method", "status_class"),
			duration: registry.Histogram("egress_request_duration_seconds",
				"Outbound HTTP call latency by upstream.", nil, "upstream"),
		},
	}
	if opts.NoRedirect {
		client.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	}
	return client
}

type roundTripper struct {
	base     http.RoundTripper
	name     string
	total    *metrics.Counter
	duration *metrics.Histogram
}

func (t *roundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	base := t.base
	if base == nil {
		base = http.DefaultTransport
	}
	req = propagate(req)
	start := time.Now()
	resp, err := base.RoundTrip(req)
	t.duration.Observe(time.Since(start).Seconds(), t.name)
	class := "error"
	if err == nil {
		class = statusClass(resp.StatusCode)
	}
	t.total.Inc(t.name, req.Method, class)
	return resp, err
}

func statusClass(code int) string {
	switch code / 100 {
	case 1:
		return "1xx"
	case 2:
		return "2xx"
	case 3:
		return "3xx"
	case 4:
		return "4xx"
	case 5:
		return "5xx"
	default:
		return fmt.Sprintf("%dxx", code/100)
	}
}

// propagate returns req carrying the context's request id and trace id,
// without overriding headers the caller set. RoundTrippers must not modify
// the request they are given, so it clones before writing.
func propagate(req *http.Request) *http.Request {
	ctx := req.Context()
	requestID := logging.RequestIDFromContext(ctx)
	traceID := logging.TraceIDFromContext(ctx)
	wantRequestID := requestID != "" && req.Header.Get(logging.RequestIDHeader) == ""
	wantTrace := isTraceID(traceID) && req.Header.Get("Traceparent") == ""
	if !wantRequestID && !wantTrace {
		return req
	}
	out := req.Clone(ctx)
	if wantRequestID {
		out.Header.Set(logging.RequestIDHeader, requestID)
	}
	if wantTrace {
		out.Header.Set("Traceparent", "00-"+traceID+"-"+newSpanID()+"-01")
	}
	return out
}

func isTraceID(id string) bool {
	if len(id) != 32 || id == strings.Repeat("0", 32) {
		return false
	}
	_, err := hex.DecodeString(id)
	return err == nil
}

func newSpanID() string {
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "0000000000000001"
	}
	return hex.EncodeToString(b[:])
}

// guardedTransport clones the default transport and dials only addresses guard
// allows. It resolves the host itself and dials the checked IP, so a DNS
// answer cannot change between the check and the connection.
func guardedTransport(guard Guard) http.RoundTripper {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	dialer := &net.Dialer{Timeout: 10 * time.Second, KeepAlive: 30 * time.Second}
	tr.DialContext = func(ctx context.Context, network, address string) (net.Conn, error) {
		host, port, err := net.SplitHostPort(address)
		if err != nil {
			return nil, err
		}
		addrs, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
		if err != nil {
			return nil, err
		}
		if len(addrs) == 0 {
			return nil, fmt.Errorf("egress: %s resolved to no addresses", host)
		}
		for _, addr := range addrs {
			if guard(addr.Unmap()) {
				return nil, fmt.Errorf("%w: %s", ErrBlockedAddress, host)
			}
		}
		var lastErr error
		for _, addr := range addrs {
			conn, dialErr := dialer.DialContext(ctx, network, net.JoinHostPort(addr.Unmap().String(), port))
			if dialErr == nil {
				return conn, nil
			}
			lastErr = dialErr
		}
		return nil, lastErr
	}
	return tr
}
