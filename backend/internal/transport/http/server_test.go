package server

import (
	"bufio"
	"bytes"
	"compress/gzip"
	"context"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/realtime/hub"
)

func TestRequestLoggerUsesRoutePatternAndRequestID(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/interview/guest/{token}", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(
		http.MethodGet,
		"/api/interview/guest/private-capability-token?email=learner@example.com",
		nil,
	)
	requestLogger(mux).ServeHTTP(recorder, request)

	requestID := recorder.Header().Get("X-Request-ID")
	if len(requestID) != 24 {
		t.Fatalf("X-Request-ID = %q, want 24 hex characters", requestID)
	}
	output := logs.String()
	if strings.Contains(output, "private-capability-token") || strings.Contains(output, "learner@example.com") {
		t.Fatalf("request log leaked a concrete capability URL: %s", output)
	}
	if !strings.Contains(output, `GET /api/interview/guest/{token}`) || !strings.Contains(output, requestID) {
		t.Fatalf("request log lacks route or request id: %s", output)
	}
}

func TestRequestLoggerUsesNestedAPIRoutePattern(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	apiMux := http.NewServeMux()
	apiMux.HandleFunc("GET /api/items/{id}", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	outer := http.NewServeMux()
	outer.Handle("/api/", captureAPIRoute(apiMux, apiMux))
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/items/private-item-id", nil)
	requestLogger(outer).ServeHTTP(recorder, request)

	output := logs.String()
	if !strings.Contains(output, `GET /api/items/{id}`) || strings.Contains(output, "private-item-id") {
		t.Fatalf("nested request log lacks a safe exact route: %s", output)
	}
}

func TestRequestLoggerClassifiesClientCancellationWithoutA500(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	ctx, cancel := context.WithCancel(context.Background())
	request := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil).WithContext(ctx)
	recorder := httptest.NewRecorder()
	requestLogger(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		cancel()
	})).ServeHTTP(recorder, request)

	output := logs.String()
	if !strings.Contains(output, `"status":499`) || !strings.Contains(output, `"outcome":"canceled"`) {
		t.Fatalf("request log did not classify cancellation: %s", output)
	}
	if strings.Contains(output, `"status":500`) {
		t.Fatalf("request log classified cancellation as a server error: %s", output)
	}
}

func TestAdmissionLimitFailsFastWhenFull(t *testing.T) {
	entered := make(chan struct{})
	release := make(chan struct{})
	handler := admissionLimit(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		close(entered)
		<-release
		w.WriteHeader(http.StatusNoContent)
	}), 1)

	firstDone := make(chan struct{})
	go func() {
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/test", nil))
		close(firstDone)
	}()
	<-entered

	second := httptest.NewRecorder()
	handler.ServeHTTP(second, httptest.NewRequest(http.MethodGet, "/api/test", nil))
	if second.Code != http.StatusServiceUnavailable || second.Header().Get("Retry-After") != "1" {
		t.Fatalf("overload response = %d Retry-After=%q", second.Code, second.Header().Get("Retry-After"))
	}
	close(release)
	<-firstDone
}

// A slow-body upload held a shared admission slot for its whole 75 s budget,
// so a few clients trickling feedback reports could pin every slot and turn
// all API traffic into 503. Uploads now queue in a pool of their own.
func TestUploadsCannotExhaustTheSharedAdmissionPool(t *testing.T) {
	const capacity = 8
	entered := make(chan struct{}, capacity)
	rejected := make(chan struct{}, capacity)
	release := make(chan struct{})
	handler := admissionLimit(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/feedback" {
			entered <- struct{}{}
			<-release
		}
		w.WriteHeader(http.StatusNoContent)
	}), capacity)

	var uploads sync.WaitGroup
	for i := 0; i < capacity; i++ {
		uploads.Add(1)
		go func() {
			defer uploads.Done()
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/feedback", nil))
			if rec.Code == http.StatusServiceUnavailable {
				rejected <- struct{}{}
			}
		}()
	}
	admitted, refused := 0, 0
	for admitted+refused < capacity {
		select {
		case <-entered:
			admitted++
		case <-rejected:
			refused++
		}
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/test", nil))
	close(release)
	uploads.Wait()
	if rec.Code != http.StatusNoContent {
		t.Fatalf("API request while %d uploads were held = %d, want 204", admitted, rec.Code)
	}
	if admitted != 1 {
		t.Fatalf("%d uploads admitted at once, want the upload pool's 1", admitted)
	}
}

// uploadReadDeadline gives every large-body route five minutes to send its
// body, the multi-megabyte JSON saves included; those used to wait it out on a
// shared admission slot. The saves take a pool apart from the uploads, so a
// held upload slot never refuses an autosave.
func TestLongReadWindowRoutesTakeTheirOwnPools(t *testing.T) {
	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/feedback"},
		{http.MethodPost, "/api/admin/memory-scene-images"},
		{http.MethodPatch, "/api/interviews/abc"},
		{http.MethodPut, "/api/problem-canvases/two-sum"},
	} {
		release := make(chan struct{})
		entered := make(chan struct{}, 1)
		var held atomic.Bool
		handler := admissionLimit(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == tc.method && held.CompareAndSwap(false, true) {
				entered <- struct{}{}
				<-release
			}
			w.WriteHeader(http.StatusNoContent)
		}), 4)
		done := make(chan struct{})
		go func() {
			defer close(done)
			handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(tc.method, tc.path, nil))
		}()
		<-entered
		second := httptest.NewRecorder()
		handler.ServeHTTP(second, httptest.NewRequest(tc.method, tc.path, nil))
		read := httptest.NewRecorder()
		handler.ServeHTTP(read, httptest.NewRequest(http.MethodGet, "/api/test", nil))
		close(release)
		<-done
		if second.Code != http.StatusServiceUnavailable {
			t.Fatalf("%s %s: a second body while its pool's one slot was held = %d, want 503", tc.method, tc.path, second.Code)
		}
		if read.Code != http.StatusNoContent {
			t.Fatalf("%s %s: shared request while it was held = %d, want 204", tc.method, tc.path, read.Code)
		}
	}
}

func TestHeldUploadSlotDoesNotRefuseLargeSaves(t *testing.T) {
	release := make(chan struct{})
	entered := make(chan struct{}, 1)
	handler := admissionLimit(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/feedback" {
			entered <- struct{}{}
			<-release
		}
		w.WriteHeader(http.StatusNoContent)
	}), 8)
	done := make(chan struct{})
	go func() {
		defer close(done)
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/feedback", nil))
	}()
	<-entered
	save := httptest.NewRecorder()
	handler.ServeHTTP(save, httptest.NewRequest(http.MethodPatch, "/api/interviews/abc", nil))
	close(release)
	<-done
	if save.Code != http.StatusNoContent {
		t.Fatalf("interview save while the upload slot was held = %d, want 204", save.Code)
	}
}

// wsClient is a minimal RFC 6455 client used only for integration testing. It
// speaks just enough of the protocol to exchange text frames with the server.
type wsClient struct {
	conn net.Conn
	r    *bufio.Reader
}

func dialWS(t *testing.T, serverURL, path string) *wsClient {
	t.Helper()
	addr := strings.TrimPrefix(serverURL, "http://")
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	req := fmt.Sprintf(
		"GET %s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"+
			"Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n",
		path, addr)
	if _, err := conn.Write([]byte(req)); err != nil {
		t.Fatalf("write handshake: %v", err)
	}
	br := bufio.NewReader(conn)
	// Read the status line + headers up to the blank line.
	statusLine, err := br.ReadString('\n')
	if err != nil {
		t.Fatalf("read status: %v", err)
	}
	if !strings.Contains(statusLine, "101") {
		t.Fatalf("expected 101 Switching Protocols, got %q", statusLine)
	}
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			t.Fatalf("read headers: %v", err)
		}
		if line == "\r\n" {
			break
		}
	}
	return &wsClient{conn: conn, r: br}
}

func (c *wsClient) writeText(t *testing.T, payload []byte) {
	t.Helper()
	mask := [4]byte{0x12, 0x34, 0x56, 0x78}
	header := []byte{0x81} // FIN + text
	n := len(payload)
	switch {
	case n < 126:
		header = append(header, 0x80|byte(n))
	case n < 1<<16:
		header = append(header, 0x80|126, byte(n>>8), byte(n))
	default:
		var ext [8]byte
		binary.BigEndian.PutUint64(ext[:], uint64(n))
		header = append(header, 0x80|127)
		header = append(header, ext[:]...)
	}
	header = append(header, mask[:]...)
	masked := make([]byte, n)
	for i := range payload {
		masked[i] = payload[i] ^ mask[i%4]
	}
	if _, err := c.conn.Write(append(header, masked...)); err != nil {
		t.Fatalf("writeText: %v", err)
	}
}

// readMessage returns the next text message, transparently skipping server
// ping/pong control frames.
func (c *wsClient) readMessage(t *testing.T) map[string]any {
	t.Helper()
	_ = c.conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	for {
		var head [2]byte
		if _, err := io.ReadFull(c.r, head[:]); err != nil {
			t.Fatalf("read frame header: %v", err)
		}
		opcode := head[0] & 0x0f
		length := uint64(head[1] & 0x7f)
		switch length {
		case 126:
			var ext [2]byte
			if _, err := io.ReadFull(c.r, ext[:]); err != nil {
				t.Fatalf("read ext16 length: %v", err)
			}
			length = uint64(binary.BigEndian.Uint16(ext[:]))
		case 127:
			var ext [8]byte
			if _, err := io.ReadFull(c.r, ext[:]); err != nil {
				t.Fatalf("read ext64 length: %v", err)
			}
			length = binary.BigEndian.Uint64(ext[:])
		}
		payload := make([]byte, length)
		if _, err := io.ReadFull(c.r, payload); err != nil {
			t.Fatalf("read frame payload: %v", err)
		}
		if opcode == 0x9 || opcode == 0xA { // ping/pong — ignore
			continue
		}
		var v map[string]any
		if err := json.Unmarshal(payload, &v); err != nil {
			t.Fatalf("unmarshal %q: %v", string(payload), err)
		}
		return v
	}
}

func (c *wsClient) close() { c.conn.Close() }

func newTestServer() *httptest.Server {
	return httptest.NewServer(Handler(hub.New(), nil, config.Config{WSRateLimit: 60, APIRateLimit: 120, TokenRateLimit: 30, NewRoomRateLimit: 20}))
}

func TestNewCodeEndpoint(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/new")
	if err != nil {
		t.Fatalf("GET /new: %v", err)
	}
	defer resp.Body.Close()
	if resp.Header.Get("Access-Control-Allow-Origin") != "*" {
		t.Fatal("missing CORS header on /new")
	}
	var body struct{ Code string }
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	// This asserted length 4 — 20 bits, and FreshCode only checks codes that are
	// live right now, so a code was recycled the moment its room emptied while
	// the Yjs document keyed by it lived on. Minted codes are now full length.
	if len(body.Code) != hub.MaxRoomCodeLength {
		t.Fatalf("code = %q (len %d), want length %d", body.Code, len(body.Code), hub.MaxRoomCodeLength)
	}
	if hub.NormalizeRoomCode(body.Code) != body.Code {
		t.Fatalf("minted code %q does not survive NormalizeRoomCode", body.Code)
	}
}

// /new reserves a code to a signed-in caller (what lets PATCH /api/interviews
// bind it) and still hands guests a plain, unreserved code.
func TestNewCodeReservesSignedInCallersOnly(t *testing.T) {
	h := hub.New()
	sessionLoaded := false
	handler := issuingCodeHandler(h,
		func(next http.Handler) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				sessionLoaded = true
				next.ServeHTTP(w, r)
			})
		},
		func(r *http.Request) string { return r.Header.Get("X-Test-Profile") },
	)
	mint := func(profileID string) string {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, "/new", nil)
		if profileID != "" {
			req.Header.Set("X-Test-Profile", profileID)
		}
		rec := httptest.NewRecorder()
		handler(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		if got := rec.Header().Get("Cache-Control"); got != "no-store" {
			t.Fatalf("Cache-Control=%q, want no-store", got)
		}
		var body struct{ Code string }
		if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		return body.Code
	}

	signedIn := mint("profile-a")
	if !sessionLoaded {
		t.Fatal("the session was not loaded before resolving the issuer")
	}
	if issuer, ok := h.IssuedTo(signedIn); !ok || issuer != "profile-a" {
		t.Fatalf("IssuedTo(%q) = %q, %v; want profile-a", signedIn, issuer, ok)
	}
	guest := mint("")
	if len(guest) != hub.MaxRoomCodeLength {
		t.Fatalf("guest code %q: want %d chars", guest, hub.MaxRoomCodeLength)
	}
	if _, ok := h.IssuedTo(guest); ok {
		t.Fatal("a guest code was reserved")
	}

	rec := httptest.NewRecorder()
	handler(rec, httptest.NewRequest(http.MethodPost, "/new", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST status=%d, want 405", rec.Code)
	}
}

func TestHealthz(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/healthz")
	if err != nil {
		t.Fatalf("GET /healthz: %v", err)
	}
	defer resp.Body.Close()
	var body map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if body["status"] != "ok" || body["ok"] != true {
		t.Fatalf("healthz = %+v, want ok without arcade", body)
	}
	if _, exists := body["arcade"]; exists {
		t.Fatalf("healthz = %+v, want arcade omitted when persistence is disabled", body)
	}
	if body["rooms"] != float64(0) {
		t.Fatalf("healthz = %+v, want zero active rooms", body)
	}
}

type enabledHealthCapability bool

func (enabled enabledHealthCapability) Enabled() bool { return bool(enabled) }

func TestHealthzReportsArcadeCapabilityWithoutReadinessProbe(t *testing.T) {
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	healthHandler(nil, enabledHealthCapability(true)).ServeHTTP(recorder, request)

	var body struct {
		Status string
		OK     bool
		Arcade bool
		Rooms  int
	}
	if err := json.NewDecoder(recorder.Body).Decode(&body); err != nil {
		t.Fatalf("decode healthz: %v", err)
	}
	if recorder.Code != http.StatusOK || body.Status != "ok" || !body.OK || !body.Arcade || body.Rooms != 0 {
		t.Fatalf("healthz = status %d body %+v, want arcade capability", recorder.Code, body)
	}
}

func TestReadyzWithoutDatabaseBackedAPI(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	ts := newTestServer()
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/readyz")
	if err != nil {
		t.Fatalf("GET /readyz: %v", err)
	}
	defer resp.Body.Close()
	var body struct {
		Status string
		OK     bool
		GitSHA string `json:"gitSha"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if resp.StatusCode != http.StatusOK || body.Status != "ready" || !body.OK {
		t.Fatalf("readyz = status %d body %+v, want ready", resp.StatusCode, body)
	}
	if body.GitSHA != "" {
		t.Fatalf("readyz leaked gitSha %q", body.GitSHA)
	}
}

func TestReadyzWithoutDatabaseBackedAPIProductionFailsClosed(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	ts := newTestServer()
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/readyz")
	if err != nil {
		t.Fatalf("GET /readyz: %v", err)
	}
	defer resp.Body.Close()
	var body struct {
		Status         string
		OK             bool
		Database       string
		LifecycleError string
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusServiceUnavailable || body.Status != "not_ready" || body.OK {
		t.Fatalf("readyz = status %d body %+v, want fail-closed 503", resp.StatusCode, body)
	}
	if body.Database != "unavailable" || body.LifecycleError == "" {
		t.Fatalf("readyz omitted database lifecycle failure: %+v", body)
	}
}

// /readyz is public: Railway's health check, uptime monitors and the hub's
// /api/readyz proxy all reach it. They need the status code and `ok`; the build
// SHA and migration ledger are a map of what is deployed and stay with callers
// on the machine itself (or a signed-in admin).
func TestReadyzHidesDetailFromPublicCallers(t *testing.T) {
	for _, tc := range []struct {
		name       string
		env        string
		wantStatus int
		wantOK     bool
	}{
		{name: "ready", env: "development", wantStatus: http.StatusOK, wantOK: true},
		{name: "not ready", env: "production", wantStatus: http.StatusServiceUnavailable, wantOK: false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("APP_ENV", tc.env)
			t.Setenv("GO_ENV", "")
			t.Setenv("ENVIRONMENT", "")
			t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
			handler := readinessHandler(nil, nil)
			for _, req := range []*http.Request{
				// A public address, as the platform ingress delivers it.
				func() *http.Request {
					r := httptest.NewRequest(http.MethodGet, "/readyz", nil)
					r.RemoteAddr = "203.0.113.9:4431"
					return r
				}(),
				// Loopback, but forwarded by a proxy on the same host.
				func() *http.Request {
					r := httptest.NewRequest(http.MethodGet, "/readyz", nil)
					r.RemoteAddr = "127.0.0.1:4431"
					r.Header.Set("X-Forwarded-For", "203.0.113.9")
					return r
				}(),
			} {
				rec := httptest.NewRecorder()
				handler(rec, req)
				if rec.Code != tc.wantStatus {
					t.Fatalf("%s: status %d, want %d", req.RemoteAddr, rec.Code, tc.wantStatus)
				}
				var body map[string]any
				if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
					t.Fatal(err)
				}
				if len(body) != 2 || body["ok"] != tc.wantOK || body["status"] == nil {
					t.Fatalf("%s: public body %v, want only status and ok", req.RemoteAddr, body)
				}
				if rec.Header().Get("Cache-Control") != "no-store" {
					t.Fatalf("readiness may be cached: %q", rec.Header().Get("Cache-Control"))
				}
			}

			local := httptest.NewRequest(http.MethodGet, "/readyz", nil)
			local.RemoteAddr = "[::1]:4431"
			rec := httptest.NewRecorder()
			handler(rec, local)
			var body map[string]any
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if rec.Code != tc.wantStatus || body["release"] == nil {
				t.Fatalf("loopback caller lost the detail: %d %v", rec.Code, body)
			}
		})
	}
}

func TestEndToEndRelay(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	host := dialWS(t, ts.URL, "/ws?room=LOVE&name=Ahmed")
	defer host.close()
	welcome := host.readMessage(t)
	if welcome["t"] != "welcome" || welcome["self"].(map[string]any)["role"] != "host" {
		t.Fatalf("host welcome = %v, want role host", welcome)
	}

	guest := dialWS(t, ts.URL, "/ws?room=LOVE&name=Nour")
	defer guest.close()
	gw := guest.readMessage(t)
	if gw["self"].(map[string]any)["role"] != "guest" {
		t.Fatalf("guest role = %v, want guest", gw["self"])
	}
	if players := gw["players"].([]any); len(players) != 2 {
		t.Fatalf("guest sees %d players, want 2 (host + self)", len(players))
	}

	// Host should be notified that the guest joined.
	if pj := host.readMessage(t); pj["t"] != "peer-join" {
		t.Fatalf("host expected peer-join, got %v", pj["t"])
	}

	// Host relays a game move; guest must receive it verbatim.
	host.writeText(t, []byte(`{"t":"relay","d":{"guess":42}}`))
	relay := guest.readMessage(t)
	if relay["t"] != "relay" {
		t.Fatalf("guest expected relay, got %v", relay["t"])
	}
	d := relay["d"].(map[string]any)
	if d["guess"].(float64) != 42 {
		t.Fatalf("relayed guess = %v, want 42", d["guess"])
	}
}

func TestBannerHandler(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/")
	if err != nil {
		t.Fatalf("GET /: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	body, _ := io.ReadAll(resp.Body)
	wantBody := "LinearBits game server. Connect a client to /ws?room=CODE&name=NAME\n"
	if string(body) != wantBody {
		t.Fatalf("banner body = %q, want %q", body, wantBody)
	}

	resp2, err := http.Get(ts.URL + "/nonexistent")
	if err != nil {
		t.Fatalf("GET /nonexistent: %v", err)
	}
	defer resp2.Body.Close()
	if resp2.StatusCode != http.StatusNotFound {
		t.Fatalf("status for unknown path = %d, want 404", resp2.StatusCode)
	}
}

func TestNewAndHealthzRejectNonGET(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	for _, path := range []string{"/new", "/healthz", "/readyz"} {
		resp, err := http.Post(ts.URL+path, "application/json", nil)
		if err != nil {
			t.Fatalf("POST %s: %v", path, err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusMethodNotAllowed {
			t.Fatalf("POST %s status = %d, want 405", path, resp.StatusCode)
		}
	}
}

// TestCorsJSONRequiresOriginOnNewWhenAllowlisted covers the /new vs /healthz
// asymmetry: once ALLOWED_ORIGINS is configured, /new must reject a request
// with no Origin header at all (mirroring /ws's strictness), while /healthz
// must keep serving plain infra healthchecks that never send one.
func TestCorsJSONRequiresOriginOnNewWhenAllowlisted(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "https://good.example")
	ts := httptest.NewServer(Handler(hub.NewWithMaxRooms(10), nil, config.Config{WSRateLimit: 60, APIRateLimit: 120, TokenRateLimit: 30, NewRoomRateLimit: 20, AllowedOrigins: []string{"https://good.example"}}))
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/new")
	if err != nil {
		t.Fatalf("GET /new: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("/new with no Origin, allowlist configured: status = %d, want 403", resp.StatusCode)
	}

	req, _ := http.NewRequest(http.MethodGet, ts.URL+"/new", nil)
	req.Header.Set("Origin", "https://good.example")
	resp2, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("GET /new with allowed origin: %v", err)
	}
	resp2.Body.Close()
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("/new with allowed Origin: status = %d, want 200", resp2.StatusCode)
	}

	// /healthz must remain reachable with no Origin header even though the
	// allowlist is configured, since infra healthchecks never send one.
	resp3, err := http.Get(ts.URL + "/healthz")
	if err != nil {
		t.Fatalf("GET /healthz: %v", err)
	}
	resp3.Body.Close()
	if resp3.StatusCode != http.StatusOK {
		t.Fatalf("/healthz with no Origin, allowlist configured: status = %d, want 200", resp3.StatusCode)
	}
}

func TestEndToEndThirdJoinerSpectates(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	host := dialWS(t, ts.URL, "/ws?room=FULL&name=Host")
	defer host.close()
	host.readMessage(t)

	guest := dialWS(t, ts.URL, "/ws?room=FULL&name=Guest")
	defer guest.close()
	guest.readMessage(t)
	host.readMessage(t) // peer-join

	// With both seats of a default (capacity-2) room taken, a third connection
	// joins as a spectator rather than being turned away.
	third := dialWS(t, ts.URL, "/ws?room=FULL&name=Third")
	defer third.close()
	msg := third.readMessage(t)
	if msg["t"] != "welcome" {
		t.Fatalf("third join expected welcome, got %v", msg)
	}
	if msg["self"].(map[string]any)["role"] != "spectator" {
		t.Fatalf("third role = %v, want spectator", msg["self"])
	}
	if specs := msg["spectators"].([]any); len(specs) != 1 {
		t.Fatalf("third sees %d spectators, want 1 (itself)", len(specs))
	}
}

func TestEndToEndCapacityAndSpectatorParams(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()

	// The room creator sizes the room to 3 seats.
	host := dialWS(t, ts.URL, "/ws?room=BIG&name=Host&cap=3")
	defer host.close()
	host.readMessage(t)

	// A third player still gets a seat (role "player").
	p2 := dialWS(t, ts.URL, "/ws?room=BIG&name=P2")
	defer p2.close()
	p2.readMessage(t)
	host.readMessage(t)
	p3 := dialWS(t, ts.URL, "/ws?room=BIG&name=P3")
	defer p3.close()
	w := p3.readMessage(t)
	if w["self"].(map[string]any)["role"] != "player" {
		t.Fatalf("third player role = %v, want player", w["self"])
	}

	// An explicit ?role=spectator watcher never takes a seat.
	watcher := dialWS(t, ts.URL, "/ws?room=BIG&name=Watcher&role=spectator")
	defer watcher.close()
	ww := watcher.readMessage(t)
	if ww["self"].(map[string]any)["role"] != "spectator" {
		t.Fatalf("watcher role = %v, want spectator", ww["self"])
	}
}

func TestGzipJSONCompressesAcceptedResponses(t *testing.T) {
	body := `{"ok":true,"payload":"` + strings.Repeat("catalog", 200) + `"}`
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(body))
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	gzipJSON(inner).ServeHTTP(recorder, request)

	if recorder.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("Content-Encoding = %q, want gzip", recorder.Header().Get("Content-Encoding"))
	}
	if !strings.Contains(recorder.Header().Get("Vary"), "Accept-Encoding") {
		t.Fatalf("Vary = %q, want Accept-Encoding", recorder.Header().Get("Vary"))
	}
	reader, err := gzip.NewReader(recorder.Body)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = reader.Close() })
	decoded, err := io.ReadAll(reader)
	if err != nil {
		t.Fatal(err)
	}
	if string(decoded) != body {
		t.Fatalf("decoded body = %s", decoded)
	}
}

// corsAPI adds "Vary: Origin" before the handler runs, and per-profile handlers
// (the content catalog, learner scenes) add "Vary: Cookie" after it. The gzip
// writer rebuilt Vary from the first value only, so the Cookie that keeps a
// signed-out response from being reused after sign-in was always dropped.
func TestGzipJSONKeepsEveryVaryValue(t *testing.T) {
	body := `{"ok":true,"payload":"` + strings.Repeat("catalog", 200) + `"}`
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Add("Vary", "Cookie")
		w.Header().Set("Cache-Control", "public, max-age=300")
		_, _ = w.Write([]byte(body))
	})
	outer := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Vary", "Origin")
		inner.ServeHTTP(w, r)
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	gzipJSON(outer).ServeHTTP(recorder, request)

	if recorder.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("Content-Encoding = %q, want gzip", recorder.Header().Get("Content-Encoding"))
	}
	vary := strings.ToLower(strings.Join(recorder.Header().Values("Vary"), ","))
	for _, want := range []string{"origin", "cookie", "accept-encoding"} {
		if !strings.Contains(vary, want) {
			t.Fatalf("Vary = %q, lost %q", recorder.Header().Values("Vary"), want)
		}
	}
}

func TestGzipJSONSkipsCompressedRangedAndTinyResponses(t *testing.T) {
	big := strings.Repeat("x", 4096)
	cases := []struct {
		name   string
		header map[string]string
		rangeH string
		status int
	}{
		{name: "pdf", header: map[string]string{"Content-Type": "application/pdf"}, status: http.StatusOK},
		{name: "webp", header: map[string]string{"Content-Type": "image/webp"}, status: http.StatusOK},
		{name: "audio", header: map[string]string{"Content-Type": "audio/mpeg"}, status: http.StatusOK},
		{name: "partial", header: map[string]string{"Content-Type": "text/plain", "Content-Range": "bytes 0-9/4096"}, status: http.StatusPartialContent},
		{name: "range request", header: map[string]string{"Content-Type": "application/json"}, rangeH: "bytes=0-9", status: http.StatusOK},
		{name: "tiny", header: map[string]string{"Content-Type": "application/json", "Content-Length": "11"}, status: http.StatusOK},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				for k, v := range tc.header {
					w.Header().Set(k, v)
				}
				w.WriteHeader(tc.status)
				_, _ = w.Write([]byte(big))
			})
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodGet, "/api/admin/books/x", nil)
			request.Header.Set("Accept-Encoding", "gzip")
			if tc.rangeH != "" {
				request.Header.Set("Range", tc.rangeH)
			}
			gzipJSON(inner).ServeHTTP(recorder, request)
			if got := recorder.Header().Get("Content-Encoding"); got != "" {
				t.Fatalf("Content-Encoding = %q, want identity", got)
			}
			if recorder.Body.String() != big {
				t.Fatal("body was altered")
			}
		})
	}
}

func TestGzipJSONLeavesIdentityEncodingAlone(t *testing.T) {
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil)
	gzipJSON(inner).ServeHTTP(recorder, request)
	if recorder.Header().Get("Content-Encoding") != "" {
		t.Fatalf("gzipped a client that did not ask: %q", recorder.Header().Get("Content-Encoding"))
	}
}

func TestGzipJSONSniffsUntypedBodyBeforeEncoding(t *testing.T) {
	body := `{"ok":true,"payload":"` + strings.Repeat("catalog", 200) + `"}`
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(body))
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	gzipJSON(inner).ServeHTTP(recorder, request)

	result := recorder.Result()
	if got := result.Header.Get("Content-Encoding"); got != "gzip" {
		t.Fatalf("Content-Encoding = %q, want gzip", got)
	}
	if got, want := result.Header.Get("Content-Type"), http.DetectContentType([]byte(body)); got != want {
		t.Fatalf("Content-Type = %q, want the identity body's %q", got, want)
	}
}

func TestGzipJSONFlushBeforeWriteKeepsEncodingHeader(t *testing.T) {
	body := `{"ok":true,"payload":"` + strings.Repeat("catalog", 200) + `"}`
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.(http.Flusher).Flush()
		_, _ = w.Write([]byte(body))
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	gzipJSON(inner).ServeHTTP(recorder, request)

	result := recorder.Result()
	if got := result.Header.Get("Content-Encoding"); got != "gzip" {
		t.Fatalf("committed Content-Encoding = %q, want gzip", got)
	}
	reader, err := gzip.NewReader(result.Body)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = reader.Close() })
	decoded, err := io.ReadAll(reader)
	if err != nil {
		t.Fatal(err)
	}
	if string(decoded) != body {
		t.Fatalf("decoded body = %s", decoded)
	}
}

func TestGzipJSONLeavesUntypedExplicitHeaderUncompressed(t *testing.T) {
	body := `{"ok":true,"payload":"` + strings.Repeat("catalog", 200) + `"}`
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(body))
	})
	server := httptest.NewServer(gzipJSON(inner))
	t.Cleanup(server.Close)
	request, err := http.NewRequest(http.MethodPost, server.URL+"/api/things", nil)
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Accept-Encoding", "gzip")
	response, err := server.Client().Do(request)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = response.Body.Close() })

	if got := response.Header.Get("Content-Encoding"); got != "" {
		t.Fatalf("Content-Encoding = %q, want identity for an untyped response", got)
	}
	if got, want := response.Header.Get("Content-Type"), http.DetectContentType([]byte(body)); got != want {
		t.Fatalf("Content-Type = %q, want %q", got, want)
	}
	raw, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != body {
		t.Fatal("body was altered")
	}
}
