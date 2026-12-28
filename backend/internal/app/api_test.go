package app

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Integration test — skipped unless DATABASE_URL is set and RUN_MIGRATIONS=true.
func TestArcadeGuestFlow(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	// Create guest session (SCS cookie issued on response).
	client := newGuestClient(t, ts.URL)

	// Fetch profile with session cookie.
	res2, err := client.Get(ts.URL + "/api/auth/me")
	if err != nil {
		t.Fatalf("me: %v", err)
	}
	defer res2.Body.Close()
	if res2.StatusCode != http.StatusOK {
		t.Fatalf("me status: %d", res2.StatusCode)
	}

	// Leaderboard should be empty but reachable
	res3, err := http.Get(ts.URL + "/api/leaderboard/global")
	if err != nil {
		t.Fatalf("leaderboard: %v", err)
	}
	defer res3.Body.Close()
	if res3.StatusCode != http.StatusOK {
		t.Fatalf("leaderboard status: %d", res3.StatusCode)
	}
}

// Integration test for durable canvas persistence — skipped unless DATABASE_URL is set.
func TestArcadeCanvasFlow(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	client, profileID := newSignedInClient(t, ts.URL,
		fmt.Sprintf("canvas-%d@example.com", time.Now().UnixNano()),
		"Canvas Owner",
	)
	// Saved canvases are Pro (/api/canvases is a personalization route).
	if r := doJSON(t, ts.URL, http.MethodPost, "/api/canvases", client,
		`{"title":"Free sketch","doc":{}}`); r.status != http.StatusPaymentRequired {
		t.Fatalf("free canvas create status: %d (want 402)", r.status)
	}
	setProfilePro(t, svc, profileID)

	// Create — client-supplied roomCode is ignored; the server mints a high-entropy code.
	create := doJSON(t, ts.URL, http.MethodPost, "/api/canvases", client,
		`{"title":"Sketch","doc":{"nodes":[1,2,3]},"roomCode":"ABCD"}`)
	if create.status != http.StatusOK {
		t.Fatalf("create status: %d", create.status)
	}
	id, _ := create.body["id"].(string)
	if id == "" {
		t.Fatal("create: missing id")
	}
	if create.body["title"] != "Sketch" {
		t.Fatalf("create: title = %v", create.body["title"])
	}
	roomCode, _ := create.body["roomCode"].(string)
	if roomCode == "" || roomCode == "ABCD" {
		t.Fatalf("create: expected server-minted roomCode, got %v", create.body["roomCode"])
	}

	// Get
	get := doJSON(t, ts.URL, http.MethodGet, "/api/canvases/"+id, client, "")
	if get.status != http.StatusOK {
		t.Fatalf("get status: %d", get.status)
	}
	if get.body["id"] != id {
		t.Fatalf("get: id = %v", get.body["id"])
	}
	if get.body["roomCode"] != roomCode {
		t.Fatalf("get: roomCode = %v (want %v)", get.body["roomCode"], roomCode)
	}
	if _, ok := get.body["doc"].(map[string]any); !ok {
		t.Fatalf("get: doc not an object: %v", get.body["doc"])
	}

	// List
	list := doJSONList(t, ts.URL, http.MethodGet, "/api/canvases", client, "")
	if list.status != http.StatusOK {
		t.Fatalf("list status: %d", list.status)
	}
	found := false
	for _, row := range list.body {
		if row["id"] == id {
			found = true
			if _, hasDoc := row["doc"]; hasDoc {
				t.Fatal("list: doc should not be present in summary")
			}
		}
	}
	if !found {
		t.Fatal("list: created canvas not returned")
	}

	rename := doJSON(t, ts.URL, http.MethodPut, "/api/canvases/"+id, client,
		`{"title":"Renamed without replacing the document"}`)
	if rename.status != http.StatusOK {
		t.Fatalf("rename status: %d", rename.status)
	}
	afterRename := doJSON(t, ts.URL, http.MethodGet, "/api/canvases/"+id, client, "")
	if afterRename.status != http.StatusOK || afterRename.body["title"] != "Renamed without replacing the document" {
		t.Fatalf("read after rename: status=%d body=%v", afterRename.status, afterRename.body)
	}
	doc, _ := afterRename.body["doc"].(map[string]any)
	nodes, _ := doc["nodes"].([]any)
	if len(nodes) != 3 || nodes[0] != float64(1) || nodes[2] != float64(3) {
		t.Fatalf("rename replaced the saved document: %v", doc)
	}

	// Update
	upd := doJSON(t, ts.URL, http.MethodPut, "/api/canvases/"+id, client,
		`{"title":"Renamed","doc":{"nodes":[]}}`)
	if upd.status != http.StatusOK {
		t.Fatalf("update status: %d", upd.status)
	}
	if upd.body["id"] != id {
		t.Fatalf("update: id = %v", upd.body["id"])
	}

	// Owner guard — a different account cannot update or delete.
	other, otherID := newSignedInClient(t, ts.URL,
		fmt.Sprintf("canvas-other-%d@example.com", time.Now().UnixNano()),
		"Other Canvas Owner",
	)
	setProfilePro(t, svc, otherID)
	updOther := doJSON(t, ts.URL, http.MethodPut, "/api/canvases/"+id, other,
		`{"doc":{}}`)
	if updOther.status != http.StatusNotFound {
		t.Fatalf("update by other status: %d (want 404)", updOther.status)
	}
	delOther := doJSON(t, ts.URL, http.MethodDelete, "/api/canvases/"+id, other, "")
	if delOther.status != http.StatusNotFound {
		t.Fatalf("delete by other status: %d (want 404)", delOther.status)
	}

	// Missing canvas — 404.
	missing := doJSON(t, ts.URL, http.MethodGet, "/api/canvases/00000000-0000-0000-0000-000000000000", client, "")
	if missing.status != http.StatusNotFound {
		t.Fatalf("get missing status: %d (want 404)", missing.status)
	}

	// Delete
	del := doJSON(t, ts.URL, http.MethodDelete, "/api/canvases/"+id, client, "")
	if del.status != http.StatusOK {
		t.Fatalf("delete status: %d", del.status)
	}
	if del.body["ok"] != true {
		t.Fatalf("delete: ok = %v", del.body["ok"])
	}

	// Gone after delete.
	gone := doJSON(t, ts.URL, http.MethodGet, "/api/canvases/"+id, client, "")
	if gone.status != http.StatusNotFound {
		t.Fatalf("get after delete status: %d (want 404)", gone.status)
	}
}

// Integration test for durable interview sessions — skipped unless DATABASE_URL is set.
func TestArcadeInterviewFlow(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	client, _ := newSignedInClient(t, ts.URL,
		fmt.Sprintf("interview-%d@example.com", time.Now().UnixNano()),
		"Interview Owner",
	)

	// Create
	create := doJSON(t, ts.URL, http.MethodPost, "/api/interviews", client, `{"title":"Onsite"}`)
	if create.status != http.StatusOK {
		t.Fatalf("create status: %d", create.status)
	}
	id, _ := create.body["id"].(string)
	if id == "" {
		t.Fatal("create: missing id")
	}
	if create.body["status"] != "active" {
		t.Fatalf("create: status = %v", create.body["status"])
	}
	guestToken, _ := create.body["guestToken"].(string)
	if guestToken == "" {
		t.Fatal("create: missing guestToken")
	}
	if create.body["guestLinkEnabled"] != true {
		t.Fatalf("create: guestLinkEnabled = %v", create.body["guestLinkEnabled"])
	}

	// Get (owner) — full fields present.
	get := doJSON(t, ts.URL, http.MethodGet, "/api/interviews/"+id, client, "")
	if get.status != http.StatusOK {
		t.Fatalf("get status: %d", get.status)
	}
	if _, ok := get.body["notes"]; !ok {
		t.Fatal("get: notes missing from owner view")
	}
	if get.body["guestToken"] != guestToken {
		t.Fatalf("get: guestToken = %v", get.body["guestToken"])
	}

	// List — summary omits heavy fields.
	list := doJSON(t, ts.URL, http.MethodGet, "/api/interviews", client, "")
	if list.status != http.StatusOK {
		t.Fatalf("list status: %d", list.status)
	}
	listItems, _ := list.body["items"].([]any)
	found := false
	for _, rawRow := range listItems {
		row, _ := rawRow.(map[string]any)
		if row["id"] == id {
			found = true
			if _, has := row["canvas"]; has {
				t.Fatal("list: canvas should not be present in summary")
			}
			if _, has := row["notes"]; has {
				t.Fatal("list: notes should not be present in summary")
			}
		}
	}
	if !found {
		t.Fatal("list: created session not returned")
	}

	// Patch — partial update.
	roomCode := fmt.Sprintf("WXYZ%d", time.Now().UnixNano())
	upd := doJSON(t, ts.URL, http.MethodPatch, "/api/interviews/"+id, client,
		`{"title":"Renamed","brief":{"candidate":"Ada","role":"Staff Engineer","durationMinutes":60},"canvas":{"els":[]},"notes":"hi","canvasLocked":true,"roomCode":"`+roomCode+`"}`)
	if upd.status != http.StatusOK {
		t.Fatalf("patch status: %d", upd.status)
	}
	if upd.body["title"] != "Renamed" || upd.body["notes"] != "hi" || upd.body["canvasLocked"] != true {
		t.Fatalf("patch: unexpected body %v", upd.body)
	}
	brief, _ := upd.body["brief"].(map[string]any)
	if brief["candidate"] != "Ada" || brief["role"] != "Staff Engineer" {
		t.Fatalf("patch: brief = %v", upd.body["brief"])
	}

	// List keeps the small structured brief so history views can show candidate context.
	listAfterPatch := doJSON(t, ts.URL, http.MethodGet, "/api/interviews", client, "")
	listAfterItems, _ := listAfterPatch.body["items"].([]any)
	for _, rawRow := range listAfterItems {
		row, _ := rawRow.(map[string]any)
		if row["id"] != id {
			continue
		}
		rowBrief, _ := row["brief"].(map[string]any)
		if rowBrief["candidate"] != "Ada" {
			t.Fatalf("list: brief = %v", row["brief"])
		}
	}

	// Public token GET — sanitized, no private fields.
	pub := doJSON(t, ts.URL, http.MethodGet, "/api/interviews/token/"+guestToken, nil, "")
	if pub.status != http.StatusOK {
		t.Fatalf("public status: %d", pub.status)
	}
	if pub.body["roomCode"] != roomCode {
		t.Fatalf("public: roomCode = %v", pub.body["roomCode"])
	}
	for _, k := range []string{"guestToken", "brief", "canvas", "notes", "rubric", "questions", "recommendation"} {
		if _, leaked := pub.body[k]; leaked {
			t.Fatalf("public: leaked private field %q", k)
		}
	}

	// Disable guest link — public GET 404s.
	if r := doJSON(t, ts.URL, http.MethodPatch, "/api/interviews/"+id, client, `{"guestLinkEnabled":false}`); r.status != http.StatusOK {
		t.Fatalf("disable link status: %d", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/interviews/token/"+guestToken, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("public after disable: %d (want 404)", r.status)
	}
	// Re-enable for the end/reopen checks.
	doJSON(t, ts.URL, http.MethodPatch, "/api/interviews/"+id, client, `{"guestLinkEnabled":true}`)

	// End — status ended, public GET 404 (not served when ended).
	end := doJSON(t, ts.URL, http.MethodPost, "/api/interviews/"+id+"/end", client, "")
	if end.status != http.StatusOK || end.body["status"] != "ended" {
		t.Fatalf("end: status %d body %v", end.status, end.body)
	}
	if end.body["endedAt"] == nil {
		t.Fatal("end: endedAt should be set")
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/interviews/token/"+guestToken, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("public after end: %d (want 404)", r.status)
	}

	// Reopen.
	reopen := doJSON(t, ts.URL, http.MethodPost, "/api/interviews/"+id+"/reopen", client, "")
	if reopen.status != http.StatusOK || reopen.body["status"] != "active" {
		t.Fatalf("reopen: status %d body %v", reopen.status, reopen.body)
	}

	// Rotate token — old token no longer resolves.
	rot := doJSON(t, ts.URL, http.MethodPost, "/api/interviews/"+id+"/rotate-token", client, "")
	newToken, _ := rot.body["guestToken"].(string)
	if rot.status != http.StatusOK || newToken == "" || newToken == guestToken {
		t.Fatalf("rotate: status %d token %q", rot.status, newToken)
	}
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/interviews/token/"+guestToken, nil, ""); r.status != http.StatusNotFound {
		t.Fatalf("public with old token: %d (want 404)", r.status)
	}

	// Owner guard — another account cannot see or mutate.
	other, _ := newSignedInClient(t, ts.URL,
		fmt.Sprintf("interview-other-%d@example.com", time.Now().UnixNano()),
		"Other Interview Owner",
	)
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/interviews/"+id, other, ""); r.status != http.StatusNotFound {
		t.Fatalf("get by other: %d (want 404)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodPatch, "/api/interviews/"+id, other, `{"notes":"x"}`); r.status != http.StatusNotFound {
		t.Fatalf("patch by other: %d (want 404)", r.status)
	}
	if r := doJSON(t, ts.URL, http.MethodPost, "/api/interviews/"+id+"/end", other, ""); r.status != http.StatusNotFound {
		t.Fatalf("end by other: %d (want 404)", r.status)
	}

	// Missing id — 404.
	if r := doJSON(t, ts.URL, http.MethodGet, "/api/interviews/00000000-0000-0000-0000-000000000000", client, ""); r.status != http.StatusNotFound {
		t.Fatalf("get missing: %d (want 404)", r.status)
	}
}

// setProfileAdmin grants the unrestricted owner role to integration fixtures
// that exercise admin-gated endpoints across multiple modules.
func setProfileAdmin(t *testing.T, svc *Service, profileID string) {
	t.Helper()
	if svc == nil || svc.Database() == nil {
		t.Fatal("setProfileAdmin: service database unavailable")
	}
	_, err := svc.Database().Pool().Exec(context.Background(),
		`insert into identity.user_roles (user_id, role) values ($1::uuid, 'owner')
		 on conflict (user_id) do update set role = 'owner'`, profileID)
	if err != nil {
		t.Fatalf("setProfileAdmin: %v", err)
	}
}

func setProfilePro(t *testing.T, svc *Service, profileID string) {
	t.Helper()
	if _, err := svc.Database().Pool().Exec(context.Background(),
		`insert into billing.accounts (user_id, plan_id, subscription_status, updated_at)
		 values ($1::uuid, 'pro', 'active', now())
		 on conflict (user_id) do update set plan_id = 'pro', subscription_status = 'active', updated_at = now()`, profileID); err != nil {
		t.Fatalf("setProfilePro: %v", err)
	}
	svc.auth.InvalidateAuthCache(profileID)
}

// newSignedInClient signs up a fresh account and returns a cookie-jar client.
func newSignedInClient(t *testing.T, base, email, displayName string) (*http.Client, string) {
	t.Helper()
	return newSignedInClientAt(t, base, email, displayName, "")
}

// forwardedFor presents a fixed client address on every request it carries.
type forwardedFor struct{ ip string }

func (f forwardedFor) RoundTrip(r *http.Request) (*http.Response, error) {
	r = r.Clone(r.Context())
	r.Header.Set("X-Forwarded-For", f.ip)
	return http.DefaultTransport.RoundTrip(r)
}

// newSignedInClientAt is newSignedInClient for a client that presents ip as its
// address (X-Forwarded-For, which the server honours only when the test sets
// TRUST_PROXY_HEADERS). Sign-up is limited per address, so a test that opens more
// accounts than one address may in an hour gives each account its own. An empty
// ip keeps the connection's real address.
func newSignedInClientAt(t *testing.T, base, email, displayName, ip string) (*http.Client, string) {
	t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookie jar: %v", err)
	}
	client := &http.Client{Jar: jar}
	if ip != "" {
		client.Transport = forwardedFor{ip: ip}
	}
	payload := fmt.Sprintf(
		`{"email":%q,"password":"testpassword123","display_name":%q,"accept_terms":true}`,
		email, displayName,
	)
	signup := doJSON(t, base, http.MethodPost, "/api/auth/signup", client, payload)
	if signup.status != http.StatusOK {
		t.Fatalf("signup status: %d body %v", signup.status, signup.body)
	}
	profileID, _ := signup.body["profile_id"].(string)
	if profileID == "" {
		t.Fatal("signup: missing profile_id")
	}
	profile, _ := signup.body["profile"].(map[string]any)
	if profile == nil || profile["is_anonymous"] != false {
		t.Fatalf("signup: expected non-anonymous profile %v", profile)
	}
	return client, profileID
}

func newGuestClient(t *testing.T, base string) *http.Client {
	t.Helper()
	client, _ := newGuestClientWithID(t, base)
	return client
}

func newGuestClientWithID(t *testing.T, base string) (*http.Client, string) {
	t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookie jar: %v", err)
	}
	u, err := url.Parse(base)
	if err != nil {
		t.Fatalf("parse base: %v", err)
	}
	client := &http.Client{Jar: jar}
	res, err := client.Post(base+"/api/auth/guest", "application/json", nil)
	if err != nil {
		t.Fatalf("guest post: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("guest status: %d", res.StatusCode)
	}
	var sess struct {
		ProfileID string `json:"profile_id"`
	}
	if err := json.NewDecoder(res.Body).Decode(&sess); err != nil {
		t.Fatalf("decode guest: %v", err)
	}
	if sess.ProfileID == "" {
		t.Fatal("missing profile_id")
	}
	if len(jar.Cookies(u)) == 0 {
		t.Fatal("missing session cookie")
	}
	return client, sess.ProfileID
}

type jsonResult struct {
	status int
	body   map[string]any
}

type jsonListResult struct {
	status int
	body   []map[string]any
}

func doJSON(t *testing.T, base, method, path string, client *http.Client, payload string) jsonResult {
	t.Helper()
	var reader io.Reader
	if payload != "" {
		reader = strings.NewReader(payload)
	}
	req, err := http.NewRequest(method, base+path, reader)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	if payload != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	httpClient := client
	if httpClient == nil {
		httpClient = http.DefaultClient
	}
	res, err := httpClient.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	defer res.Body.Close()
	out := jsonResult{status: res.StatusCode}
	_ = json.NewDecoder(res.Body).Decode(&out.body)
	return out
}

func doJSONList(t *testing.T, base, method, path string, client *http.Client, payload string) jsonListResult {
	t.Helper()
	req, err := http.NewRequest(method, base+path, nil)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	httpClient := client
	if httpClient == nil {
		httpClient = http.DefaultClient
	}
	res, err := httpClient.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	defer res.Body.Close()
	out := jsonListResult{status: res.StatusCode}
	_ = json.NewDecoder(res.Body).Decode(&out.body)
	return out
}

// Integration test — skipped unless DATABASE_URL is set.
func TestContentCatalogSeed(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("RUN_CONTENT_SEED", "true")

	ctx := context.Background()
	svc, err := Open(ctx, config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()

	mux := http.NewServeMux()
	svc.Register(mux)
	ts := httptest.NewServer(svc.SessionMiddleware(mux))
	defer ts.Close()

	res, err := http.Get(ts.URL + "/api/content/catalog")
	if err != nil {
		t.Fatalf("catalog get: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("catalog status: %d", res.StatusCode)
	}
	var catalog []map[string]any
	if err := json.NewDecoder(res.Body).Decode(&catalog); err != nil {
		t.Fatalf("decode catalog: %v", err)
	}
	if len(catalog) == 0 {
		t.Fatal("expected non-empty content catalog after RUN_CONTENT_SEED")
	}
}
