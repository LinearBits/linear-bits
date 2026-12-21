package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOriginAllowed(t *testing.T) {
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	tests := []struct {
		name    string
		origin  string
		allowed []string
		want    bool
	}{
		{"empty allowlist permits any origin", "https://evil.example", nil, true},
		{"empty allowlist permits empty origin", "", nil, true},
		{"configured allowlist rejects empty origin", "", []string{"https://a.example"}, false},
		{"configured allowlist accepts exact match", "https://a.example", []string{"https://a.example"}, true},
		{"configured allowlist rejects mismatch", "https://evil.example", []string{"https://a.example"}, false},
		{"match is case-insensitive", "HTTPS://A.EXAMPLE", []string{"https://a.example"}, true},
		{"multiple entries, second matches", "https://b.example", []string{"https://a.example", "https://b.example"}, true},
		{"local loopback port missing from the list still matches", "http://127.0.0.1:4325", []string{"https://a.example"}, true},
		{"localhost on another dev port still matches", "http://localhost:4455", []string{"https://a.example"}, true},
		{"localhost lookalike host is rejected", "http://localhost.evil.example", []string{"https://a.example"}, false},
		{"userinfo on a loopback origin is rejected", "http://user@127.0.0.1:4325", []string{"https://a.example"}, false},
		{"non-http loopback scheme is rejected", "ws://127.0.0.1:4325", []string{"https://a.example"}, false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := originAllowed(tt.origin, tt.allowed); got != tt.want {
				t.Fatalf("originAllowed(%q, %v) = %v, want %v", tt.origin, tt.allowed, got, tt.want)
			}
		})
	}
}

func TestLoopbackOriginStaysListedOnHostedDeploys(t *testing.T) {
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "staging")
	allowed := []string{"https://learn.example"}
	if originAllowed("http://127.0.0.1:4325", allowed) {
		t.Fatal("hosted deploy allowed an unlisted loopback origin")
	}
	if !originAllowed("https://learn.example", allowed) {
		t.Fatal("hosted deploy rejected its own allowlist entry")
	}
	if apiOriginAllowed(http.MethodPost, "http://localhost:4321", allowed) {
		t.Fatal("hosted deploy allowed a loopback POST")
	}
	if wsOriginAllowed("http://localhost:4321", nil) {
		t.Fatal("hosted deploy without an allowlist admitted a loopback websocket")
	}
}

func TestWSOriginAllowed(t *testing.T) {
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	tests := []struct {
		name    string
		origin  string
		allowed []string
		want    bool
	}{
		{"empty allowlist rejects browser Origin", "https://evil.example", nil, false},
		{"empty allowlist permits Origin-less client", "", nil, true},
		{"empty allowlist admits a loopback origin outside hosted deploys", "http://localhost:4321", nil, true},
		{"empty allowlist admits 127.0.0.1 outside hosted deploys", "http://127.0.0.1:4325", nil, true},
		{"empty allowlist rejects a localhost lookalike", "http://localhost.evil.example", nil, false},
		{"configured allowlist rejects empty origin", "", []string{"https://a.example"}, false},
		{"configured allowlist accepts match", "https://a.example", []string{"https://a.example"}, true},
		{"configured allowlist rejects mismatch", "https://evil.example", []string{"https://a.example"}, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := wsOriginAllowed(tt.origin, tt.allowed); got != tt.want {
				t.Fatalf("wsOriginAllowed(%q, %v) = %v, want %v", tt.origin, tt.allowed, got, tt.want)
			}
		})
	}
}

func TestAPIOriginAllowed(t *testing.T) {
	allowed := []string{"https://a.example"}
	tests := []struct {
		name   string
		method string
		origin string
		want   bool
	}{
		{"GET without Origin allowed (same-origin SPA)", "GET", "", true},
		{"HEAD without Origin allowed", "HEAD", "", true},
		{"OPTIONS without Origin allowed", "OPTIONS", "", true},
		{"POST without Origin rejected", "POST", "", false},
		{"PUT without Origin rejected", "PUT", "", false},
		{"DELETE without Origin rejected", "DELETE", "", false},
		{"GET with matching Origin allowed", "GET", "https://a.example", true},
		{"POST with matching Origin allowed", "POST", "https://a.example", true},
		{"GET with evil Origin rejected", "GET", "https://evil.example", false},
		{"POST with evil Origin rejected", "POST", "https://evil.example", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := apiOriginAllowed(tt.method, tt.origin, allowed); got != tt.want {
				t.Fatalf("apiOriginAllowed(%q, %q) = %v, want %v", tt.method, tt.origin, got, tt.want)
			}
		})
	}
	if apiOriginAllowed("POST", "", nil) {
		t.Fatal("empty allowlist must reject POST, Origin or not")
	}
	if apiOriginAllowed("POST", "https://evil.example", nil) {
		t.Fatal("empty allowlist must reject cross-origin POST")
	}
	if !apiOriginAllowed("GET", "https://evil.example", nil) {
		t.Fatal("empty allowlist should permit cross-origin GET")
	}
}

func TestSetCORS(t *testing.T) {
	t.Run("no allowlist does not reflect origin or credentials", func(t *testing.T) {
		w := httptest.NewRecorder()
		setCORS(w, "https://anything.example", nil)
		if got := w.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Fatalf("Access-Control-Allow-Origin = %q, want empty without allowlist", got)
		}
		if got := w.Header().Get("Access-Control-Allow-Credentials"); got != "" {
			t.Fatalf("Access-Control-Allow-Credentials = %q, want empty without allowlist", got)
		}
	})

	t.Run("no allowlist and no origin sets wildcard", func(t *testing.T) {
		w := httptest.NewRecorder()
		setCORS(w, "", nil)
		if got := w.Header().Get("Access-Control-Allow-Origin"); got != "*" {
			t.Fatalf("Access-Control-Allow-Origin = %q, want *", got)
		}
		if got := w.Header().Get("Access-Control-Allow-Credentials"); got != "" {
			t.Fatalf("Access-Control-Allow-Credentials = %q, want empty when wildcard is used", got)
		}
	})

	t.Run("allowlist echoes matching origin with Vary", func(t *testing.T) {
		w := httptest.NewRecorder()
		allowed := []string{"https://a.example"}
		setCORS(w, "https://a.example", allowed)
		if got := w.Header().Get("Access-Control-Allow-Origin"); got != "https://a.example" {
			t.Fatalf("Access-Control-Allow-Origin = %q, want https://a.example", got)
		}
		if got := w.Header().Get("Vary"); got != "Origin" {
			t.Fatalf("Vary = %q, want Origin", got)
		}
		if got := w.Header().Get("Access-Control-Allow-Credentials"); got != "true" {
			t.Fatalf("Access-Control-Allow-Credentials = %q, want true", got)
		}
	})

	t.Run("allowlist omits header for a non-matching origin", func(t *testing.T) {
		w := httptest.NewRecorder()
		allowed := []string{"https://a.example"}
		setCORS(w, "https://evil.example", allowed)
		if got := w.Header().Get("Access-Control-Allow-Origin"); got != "" {
			t.Fatalf("Access-Control-Allow-Origin = %q, want empty for a disallowed origin", got)
		}
		if got := w.Header().Get("Vary"); got != "Origin" {
			t.Fatalf("Vary = %q, want Origin for a disallowed origin", got)
		}
	})
}

func TestAPIRateLimitResponseRemainsReadableCrossOrigin(t *testing.T) {
	handler := corsAPI(
		[]string{"https://a.example"},
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		}),
		1,
		30,
	)

	request := func() *http.Request {
		r := httptest.NewRequest(http.MethodPost, "/api/profile", strings.NewReader(`{}`))
		r.Header.Set("Origin", "https://a.example")
		r.RemoteAddr = "192.0.2.10:1234"
		return r
	}
	first := httptest.NewRecorder()
	handler.ServeHTTP(first, request())
	if first.Code != http.StatusNoContent {
		t.Fatalf("first status = %d, want %d", first.Code, http.StatusNoContent)
	}
	limited := httptest.NewRecorder()
	handler.ServeHTTP(limited, request())
	if limited.Code != http.StatusTooManyRequests {
		t.Fatalf("limited status = %d, want %d", limited.Code, http.StatusTooManyRequests)
	}
	if got := limited.Header().Get("Access-Control-Allow-Origin"); got != "https://a.example" {
		t.Fatalf("Access-Control-Allow-Origin = %q, want allowed origin", got)
	}
	if got := limited.Header().Get("Access-Control-Allow-Credentials"); got != "true" {
		t.Fatalf("Access-Control-Allow-Credentials = %q, want true", got)
	}
	if got := limited.Header().Get("Retry-After"); got != "60" {
		t.Fatalf("Retry-After = %q, want 60", got)
	}
}

func TestAPIReadsHaveASeparateSharedNATBudget(t *testing.T) {
	handler := corsAPI(
		[]string{"https://a.example"},
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		}),
		1,
		30,
	)
	request := func(method string) *http.Request {
		r := httptest.NewRequest(method, "/api/config/site", nil)
		r.Header.Set("Origin", "https://a.example")
		r.RemoteAddr = "192.0.2.11:1234"
		return r
	}
	// Reads keep their floor however low API_RATE_LIMIT is tuned (here 1).
	for i := 0; i < readsPerSessionPerMinuteFloor; i++ {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request(http.MethodGet))
		if response.Code != http.StatusNoContent {
			t.Fatalf("read %d status = %d, want %d", i+1, response.Code, http.StatusNoContent)
		}
	}
	limitedRead := httptest.NewRecorder()
	handler.ServeHTTP(limitedRead, request(http.MethodGet))
	if limitedRead.Code != http.StatusTooManyRequests {
		t.Fatalf("read past the shared-NAT budget status = %d, want %d", limitedRead.Code, http.StatusTooManyRequests)
	}
	otherSession := request(http.MethodGet)
	otherSession.AddCookie(&http.Cookie{Name: "linear_pad_session", Value: "session-b"})
	otherSessionResponse := httptest.NewRecorder()
	handler.ServeHTTP(otherSessionResponse, otherSession)
	if otherSessionResponse.Code != http.StatusNoContent {
		t.Fatalf("one learner spent another session's read budget: status = %d", otherSessionResponse.Code)
	}
	firstWrite := httptest.NewRecorder()
	handler.ServeHTTP(firstWrite, request(http.MethodPost))
	if firstWrite.Code != http.StatusNoContent {
		t.Fatalf("read traffic spent the write budget: status = %d", firstWrite.Code)
	}
	limitedWrite := httptest.NewRecorder()
	handler.ServeHTTP(limitedWrite, request(http.MethodPost))
	if limitedWrite.Code != http.StatusTooManyRequests {
		t.Fatalf("second write status = %d, want %d", limitedWrite.Code, http.StatusTooManyRequests)
	}
}

func TestAPIAuthResponsesAreNeverCached(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	request.Header.Set("Origin", "https://a.example")
	response := httptest.NewRecorder()

	corsAPI(
		[]string{"https://a.example"},
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		}),
		120,
		30,
	).ServeHTTP(response, request)

	if got := response.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q, want no-store", got)
	}
}

func TestAPIPreflightAllowsPrivateTrackerProfileHeader(t *testing.T) {
	handler := corsAPI([]string{"https://a.example"}, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Fatal("preflight reached API handler")
	}), 120, 30)
	for path, want := range map[string]bool{
		"/api/jobs/private-workspace/follow-ups": true,
		"/api/jobs/private-workspace/reminders":  true,
		"/api/jobs/follow-ups":                   false,
	} {
		req := httptest.NewRequest(http.MethodOptions, path, nil)
		req.Header.Set("Origin", "https://a.example")
		req.Header.Set("Access-Control-Request-Headers", "content-type,x-jobs-profile")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		if res.Code != http.StatusNoContent || strings.Contains(res.Header().Get("Access-Control-Allow-Headers"), "X-Jobs-Profile") != want {
			t.Errorf("unexpected preflight for %s: %d, %q", path, res.Code, res.Header().Get("Access-Control-Allow-Headers"))
		}
	}
}

func TestAPICORSRejectsMultipleOriginHeaders(t *testing.T) {
	handler := corsAPI([]string{"https://a.example"}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		t.Fatal("request with multiple Origin headers reached handler")
	}), 120, 30)
	req := httptest.NewRequest(http.MethodPost, "/api/profile", strings.NewReader(`{}`))
	req.Header.Add("Origin", "https://a.example")
	req.Header.Add("Origin", "https://evil.example")
	res := httptest.NewRecorder()
	handler.ServeHTTP(res, req)
	if res.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", res.Code)
	}
}

func TestAPIPreflightAllowsIdempotencyKey(t *testing.T) {
	request := httptest.NewRequest(http.MethodOptions, "/api/jobs/jobs/job-1/apply", nil)
	request.Header.Set("Origin", "https://a.example")
	request.Header.Set("Access-Control-Request-Headers", "content-type,idempotency-key")
	response := httptest.NewRecorder()

	corsAPI(
		[]string{"https://a.example"},
		http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
			t.Fatal("preflight must not reach the API handler")
		}),
		120,
		30,
	).ServeHTTP(response, request)

	if response.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusNoContent)
	}
	if allowed := response.Header().Get("Access-Control-Allow-Headers"); !strings.Contains(
		strings.ToLower(allowed),
		"idempotency-key",
	) || !strings.Contains(strings.ToLower(allowed), "x-analytics-consent") || !strings.Contains(strings.ToLower(allowed), "x-linearbits-studio-account") {
		t.Fatalf("Access-Control-Allow-Headers = %q, want Idempotency-Key, X-Analytics-Consent, and X-LinearBits-Studio-Account", allowed)
	}
}

// Every state-changing auth route is cookie-bearing, so each must refuse a
// browser POST from a foreign origin and one that sends no Origin at all.
func TestAPIAuthStateChangingRoutesRefuseCrossOriginPosts(t *testing.T) {
	routes := []string{
		"/api/auth/login",
		"/api/auth/signup",
		"/api/auth/guest",
		"/api/auth/logout",
		"/api/auth/forgot-password",
		"/api/auth/reset-password",
		"/api/auth/activate",
		"/api/auth/resend-activation",
		"/api/auth/native/exchange",
		"/api/auth/otp/start",
		"/api/auth/otp/verify",
		"/api/auth/wallet/nonce",
		"/api/auth/wallet/verify",
		"/api/auth/stop-impersonation",
	}
	handler := corsAPI(
		[]string{"https://a.example"},
		http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
			t.Errorf("%s reached the auth handler", r.URL.Path)
		}),
		1000,
		30,
	)
	for _, route := range routes {
		for _, origin := range []string{"https://evil.example", ""} {
			request := httptest.NewRequest(http.MethodPost, route, strings.NewReader(`{}`))
			if origin != "" {
				request.Header.Set("Origin", origin)
			}
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			if response.Code != http.StatusForbidden {
				t.Fatalf("POST %s with Origin %q = %d, want %d", route, origin, response.Code, http.StatusForbidden)
			}
		}
	}
}

func TestCollabAuthzSkipsBrowserOrigin(t *testing.T) {
	if !skipsBrowserOrigin("/api/collab/authz") || !skipsBrowserOrigin("/api/billing/webhook") {
		t.Fatal("secret-authenticated posts must skip the browser Origin gate")
	}
	if skipsBrowserOrigin("/api/collab/token") {
		t.Fatal("token minting is a browser call and keeps the Origin gate")
	}
	var hit bool
	handler := corsAPI(
		[]string{"https://learn.example"},
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			hit = true
			w.WriteHeader(http.StatusNoContent)
		}),
		1000,
		30,
	)
	request := httptest.NewRequest(http.MethodPost, "/api/collab/authz", strings.NewReader(`{}`))
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusNoContent || !hit {
		t.Fatalf("origin-less authz = %d hit=%v, want 204", response.Code, hit)
	}
}

// The Job Companion extension posts from chrome-extension://<id> or a
// per-install moz-extension://<uuid>. Its bearer-token calls skip the Origin
// gate; its cookie-authenticated token management and any cookie call without
// the bearer keep it.
func TestExtensionBearerCallsSkipTheBrowserOrigin(t *testing.T) {
	var reached []string
	handler := corsAPI(
		[]string{"https://linearbits.com"},
		http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			reached = append(reached, r.Method+" "+r.URL.Path)
			w.WriteHeader(http.StatusNoContent)
		}),
		1000,
		30,
	)
	send := func(method, path, origin, authorization string) int {
		request := httptest.NewRequest(method, path, strings.NewReader(`{}`))
		request.Header.Set("Origin", origin)
		if authorization != "" {
			request.Header.Set("Authorization", authorization)
		}
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		return response.Code
	}
	for _, origin := range []string{"chrome-extension://abcdefghijklmnop", "moz-extension://3f2a6c1e-0000-4000-8000-000000000000"} {
		for _, call := range []struct{ method, path string }{
			{http.MethodPost, "/api/extension/v1/applications/status"},
			{http.MethodPut, "/api/extension/v1/applications/by-url"},
			{http.MethodPost, "/api/extension/v1/tokens/rotate"},
			{http.MethodDelete, "/api/extension/v1/tokens/current"},
		} {
			if code := send(call.method, call.path, origin, "Bearer ljx_token"); code != http.StatusNoContent {
				t.Fatalf("%s %s from %s with a bearer = %d, want it to reach the handler", call.method, call.path, origin, code)
			}
		}
	}
	refused := []struct{ method, path, authorization string }{
		{http.MethodPost, "/api/extension/v1/applications/status", ""},
		{http.MethodPost, "/api/extension/v1/applications/status", "Bearer not-an-extension-token"},
		{http.MethodPost, "/api/extension/v1/tokens", "Bearer ljx_token"},
		{http.MethodDelete, "/api/extension/v1/tokens/abc", "Bearer ljx_token"},
		{http.MethodPost, "/api/extension/v1/tokens/revoke-others", "Bearer ljx_token"},
		{http.MethodPost, "/api/extension/v1/pairing-codes", "Bearer ljx_token"},
		{http.MethodPost, "/api/extension/v1/tokens/rotate", ""},
		{http.MethodDelete, "/api/extension/v1/tokens/current", ""},
		{http.MethodPost, "/api/jobs/applications", "Bearer ljx_token"},
	}
	for _, call := range refused {
		if code := send(call.method, call.path, "chrome-extension://abcdefghijklmnop", call.authorization); code != http.StatusForbidden {
			t.Fatalf("%s %s (%q) = %d, want 403 origin not allowed", call.method, call.path, call.authorization, code)
		}
	}
	if len(reached) != 8 {
		t.Fatalf("reached = %v", reached)
	}
}

func TestCompanionPairingCodeExchange(t *testing.T) {
	handler := corsAPI([]string{"https://linearbits.com"}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}), 1000, 30)
	const redeem = "/api/extension/v1/tokens/redeem"
	const chrome = "chrome-extension://abcdefghijklmnopabcdefghijklmnop"
	for _, tt := range []struct {
		origin, path, cookie string
		want                 int
	}{
		{chrome, redeem, "", 204},
		{"moz-extension://1234-5678", redeem, "", 204},
		{chrome, redeem, "session=test", 403},
		{chrome, "/api/extension/v1/pairing-codes", "", 403},
		{chrome, "/api/extension/v1/tokens/rotate", "", 403},
		{"https://example.org", redeem, "", 403},
		{"", redeem, "", 403},
	} {
		req := httptest.NewRequest(http.MethodPost, tt.path, strings.NewReader(`{}`))
		req.Header.Set("Origin", tt.origin)
		if tt.cookie != "" {
			req.Header.Set("Cookie", tt.cookie)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		if w.Code != tt.want {
			t.Errorf("POST %s from %q (cookie %t) got %d, want %d", tt.path, tt.origin, tt.cookie != "", w.Code, tt.want)
		}
	}
}
