package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type templateAuth struct{ profile *identitykit.Profile }

func (a templateAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}
func (templateAuth) StartImpersonation(context.Context, string) error { return nil }

type stubMail struct {
	available bool
	cfg       mail.Config
}

func (s stubMail) Available() bool     { return s.available }
func (s stubMail) Config() mail.Config { return s.cfg }

func templateMux(t *testing.T, role string, m MailStatus) *http.ServeMux {
	t.Helper()
	h := NewHandler(nil, nil, nil, nil, templateAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000001", AdminRole: role,
	}})
	if m != nil {
		h.SetMailStatus(m)
	}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func getTemplateRoute(t *testing.T, mux *http.ServeMux, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

// The registry names every customer-facing message the product sends, so the
// gate has to match the routes' CanManageSiteConfig — not merely "is an admin".
func TestTemplateRoutesRequireSiteConfigAdmin(t *testing.T) {
	for _, role := range []string{"support", "editor"} {
		mux := templateMux(t, role, stubMail{available: true})
		for _, path := range []string{
			"/api/admin/templates",
			"/api/admin/templates/preview?id=password_reset",
		} {
			if code := getTemplateRoute(t, mux, path).Code; code != http.StatusForbidden {
				t.Errorf("GET %s as %s: status=%d, want 403", path, role, code)
			}
		}
	}
}

func TestTemplateListReturnsTheWholeCatalog(t *testing.T) {
	mux := templateMux(t, "owner", stubMail{
		available: true,
		cfg: mail.Config{
			ResendAPIKey: "re_test",
			From:         "hello@linearbits.com",
			ContactTo:    "ops@linearbits.com",
			AppBaseURL:   "https://linearbits.com/",
		},
	})
	rec := getTemplateRoute(t, mux, "/api/admin/templates")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var payload struct {
		Templates []mail.TemplateSpec `json:"templates"`
		Messages  []mail.MessageSpec  `json:"messages"`
		Delivery  deliveryStatus      `json:"delivery"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(payload.Templates) != len(mail.Templates()) {
		t.Errorf("templates=%d, want %d", len(payload.Templates), len(mail.Templates()))
	}
	if len(payload.Messages) != len(mail.Messages()) {
		t.Errorf("messages=%d, want %d", len(payload.Messages), len(mail.Messages()))
	}
	if !payload.Delivery.Configured || payload.Delivery.Provider != "resend" {
		t.Errorf("delivery=%+v, want configured resend", payload.Delivery)
	}
	// Trailing slash trimmed, so the console can join paths without doubling it.
	if payload.Delivery.AppBaseURL != "https://linearbits.com" {
		t.Errorf("appBaseUrl=%q, want the trimmed origin", payload.Delivery.AppBaseURL)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Error("registry must not be cached")
	}
}

// A registry that lists a dozen messages while delivery is off would be telling
// an operator something false by omission.
func TestTemplateListReportsUnconfiguredDeliveryHonestly(t *testing.T) {
	for name, m := range map[string]MailStatus{
		"nil service": nil,
		"unavailable": stubMail{available: false},
	} {
		rec := getTemplateRoute(t, templateMux(t, "owner", m), "/api/admin/templates")
		var payload struct {
			Delivery deliveryStatus `json:"delivery"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
			t.Fatalf("%s: decode: %v", name, err)
		}
		if payload.Delivery.Configured || payload.Delivery.Provider != "none" {
			t.Errorf("%s: delivery=%+v, want unconfigured", name, payload.Delivery)
		}
	}
}

func TestTemplatePreviewRendersSampleData(t *testing.T) {
	mux := templateMux(t, "owner", stubMail{available: true})
	for _, tc := range []struct{ path, want string }{
		{"/api/admin/templates/preview?id=password_reset", "Reset your password"},
		{"/api/admin/templates/preview?kind=template&id=notification", "<!DOCTYPE html>"},
		{"/api/admin/templates/preview?kind=message&id=contact_form", "Contact form"},
	} {
		rec := getTemplateRoute(t, mux, tc.path)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s: status=%d body=%s", tc.path, rec.Code, rec.Body.String())
		}
		var payload struct {
			HTML string `json:"html"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
			t.Fatalf("decode: %v", err)
		}
		if !strings.Contains(payload.HTML, tc.want) {
			t.Errorf("GET %s: rendered HTML missing %q", tc.path, tc.want)
		}
	}
}

func TestTemplatePreviewRejectsBadInput(t *testing.T) {
	mux := templateMux(t, "owner", stubMail{available: true})
	for path, want := range map[string]int{
		"/api/admin/templates/preview":                   http.StatusBadRequest,
		"/api/admin/templates/preview?id=%20":            http.StatusBadRequest,
		"/api/admin/templates/preview?kind=raw&id=x":     http.StatusBadRequest,
		"/api/admin/templates/preview?id=nope":           http.StatusNotFound,
		"/api/admin/templates/preview?kind=message&id=x": http.StatusNotFound,
		// A message id is not a template id: asking for one as the other must
		// 404 rather than silently render the neighbouring entry.
		"/api/admin/templates/preview?kind=template&id=welcome": http.StatusNotFound,
	} {
		if code := getTemplateRoute(t, mux, path).Code; code != want {
			t.Errorf("GET %s: status=%d, want %d", path, code, want)
		}
	}
}

// The preview must never echo caller-supplied values back through the branded
// shell — that would turn a read-only registry into a way to render arbitrary
// markup and screenshot it as ours.
func TestTemplatePreviewIgnoresCallerSuppliedData(t *testing.T) {
	mux := templateMux(t, "owner", stubMail{available: true})
	rec := getTemplateRoute(t, mux,
		"/api/admin/templates/preview?id=password_reset&UserName=%3Cscript%3Ealert(1)%3C/script%3E&ResetURL=https://evil.example")
	var payload struct {
		HTML string `json:"html"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if strings.Contains(payload.HTML, "evil.example") || strings.Contains(payload.HTML, "alert(1)") {
		t.Fatal("preview rendered caller-supplied data")
	}
	if !strings.Contains(payload.HTML, "sample-token") {
		t.Error("preview should render the catalog's own sample")
	}
}

// The TypeScript client hand-mirrors these field names in
// web/src/admin/modules/templates/templatesApi.ts. Decoding into the
// same Go structs the handler marshals from would pin nothing — a renamed json
// tag would round-trip cleanly here and silently blank the console. So this
// asserts the wire shape as a raw map, and asserts values rather than lengths.
func TestTemplateListJSONFieldNames(t *testing.T) {
	mux := templateMux(t, "owner", stubMail{
		available: true,
		cfg:       mail.Config{From: "hello@linearbits.com", AppBaseURL: "https://linearbits.com"},
	})
	var payload struct {
		Templates []map[string]any `json:"templates"`
		Messages  []map[string]any `json:"messages"`
		Delivery  map[string]any   `json:"delivery"`
	}
	rec := getTemplateRoute(t, mux, "/api/admin/templates")
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(payload.Templates) == 0 || len(payload.Messages) == 0 {
		t.Fatal("expected a populated catalog")
	}

	for _, field := range []string{"id", "name", "category", "description", "dataType", "sourcePath", "variables"} {
		if _, ok := payload.Templates[0][field]; !ok {
			t.Errorf("template object is missing %q — the console reads this name", field)
		}
	}
	for _, field := range []string{"id", "name", "category", "templateId", "audience", "trigger", "subject", "sourcePath", "notes"} {
		if _, ok := payload.Messages[0][field]; !ok {
			t.Errorf("message object is missing %q — the console reads this name", field)
		}
	}
	for _, field := range []string{"configured", "provider", "from", "contactTo", "appBaseUrl"} {
		if _, ok := payload.Delivery[field]; !ok {
			t.Errorf("delivery object is missing %q — the console reads this name", field)
		}
	}

	// The unexported sample must never reach the wire.
	if _, ok := payload.Templates[0]["sample"]; ok {
		t.Error("sample data leaked into the API response")
	}

	// Values, not just presence: a variable renders its type in the console.
	vars, ok := payload.Templates[0]["variables"].([]any)
	if !ok || len(vars) == 0 {
		t.Fatalf("variables did not decode as a populated list: %#v", payload.Templates[0]["variables"])
	}
	first, _ := vars[0].(map[string]any)
	for _, field := range []string{"name", "type", "description"} {
		if v, _ := first[field].(string); strings.TrimSpace(v) == "" {
			t.Errorf("variable field %q is empty on the wire", field)
		}
	}
}

// The preview is rendered per request and must not be cached any more than the
// registry is; only the list route asserted this before.
func TestTemplatePreviewIsNotCached(t *testing.T) {
	mux := templateMux(t, "owner", stubMail{available: true})
	rec := getTemplateRoute(t, mux, "/api/admin/templates/preview?id=password_reset")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d", rec.Code)
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control = %q, want no-store", got)
	}
}

type sentMail struct{ to, subject, body string }

// sendingMail is a configured mailer that records what it was asked to send.
type sendingMail struct {
	stubMail
	sent *[]sentMail
	err  error
}

func (s sendingMail) SendRaw(_ context.Context, to, subject, body string) error {
	*s.sent = append(*s.sent, sentMail{to, subject, body})
	return s.err
}

func testSendMux(t *testing.T, p *identitykit.Profile, m MailStatus) *http.ServeMux {
	t.Helper()
	h := NewHandler(nil, nil, nil, nil, templateAuth{profile: p})
	if m != nil {
		h.SetMailStatus(m)
	}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func postTestSend(mux *http.ServeMux, path, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(rec, req)
	return rec
}

func uniqueOperator(t *testing.T, email string) *identitykit.Profile {
	return &identitykit.Profile{ID: "op-" + t.Name(), Email: email, AdminRole: "owner"}
}

// The only inbox a test send can reach is the caller's own: a recipient in
// the body is ignored, the subject is marked, and the body is the sample.
func TestTemplateTestSendGoesOnlyToTheOperator(t *testing.T) {
	var sent []sentMail
	mux := testSendMux(t, uniqueOperator(t, "ops@linearbits.com"),
		sendingMail{stubMail: stubMail{available: true}, sent: &sent})
	rec := postTestSend(mux, "/api/admin/templates/password_reset/test-send",
		`{"kind":"template","to":"victim@example.com"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(sent) != 1 {
		t.Fatalf("sent %d mails, want 1", len(sent))
	}
	if sent[0].to != "ops@linearbits.com" {
		t.Errorf("sent to %q, want the operator's own address", sent[0].to)
	}
	if !strings.HasPrefix(sent[0].subject, "[Test] ") {
		t.Errorf("subject %q is not marked as a test", sent[0].subject)
	}
	if !strings.Contains(sent[0].body, "sample-token") {
		t.Error("test send must render the catalog sample, like the preview")
	}
}

func TestTemplateTestSendMessageUsesItsSubject(t *testing.T) {
	var sent []sentMail
	mux := testSendMux(t, uniqueOperator(t, "ops@linearbits.com"),
		sendingMail{stubMail: stubMail{available: true}, sent: &sent})
	rec := postTestSend(mux, "/api/admin/templates/contact_form/test-send", `{"kind":"message"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var want string
	for _, m := range mail.Messages() {
		if m.ID == "contact_form" {
			want = "[Test] " + m.Subject
		}
	}
	if len(sent) != 1 || sent[0].subject != want {
		t.Fatalf("sent=%+v, want subject %q", sent, want)
	}
}

func TestTemplateTestSendIsRateLimitedPerOperator(t *testing.T) {
	var sent []sentMail
	mux := testSendMux(t, uniqueOperator(t, "ops@linearbits.com"),
		sendingMail{stubMail: stubMail{available: true}, sent: &sent})
	if rec := postTestSend(mux, "/api/admin/templates/password_reset/test-send", ``); rec.Code != http.StatusOK {
		t.Fatalf("first send status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := postTestSend(mux, "/api/admin/templates/password_reset/test-send", ``)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("second send status=%d, want 429", rec.Code)
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Error("429 must carry Retry-After")
	}
	if len(sent) != 1 {
		t.Errorf("sent %d mails, want 1", len(sent))
	}
}

func TestTestSendLimiterReleasesAfterTheInterval(t *testing.T) {
	var l testSendLimiter
	now := time.Now()
	if ok, _ := l.allow("a", now); !ok {
		t.Fatal("first send refused")
	}
	if ok, wait := l.allow("a", now.Add(time.Second)); ok || wait <= 0 {
		t.Fatalf("second send inside the interval allowed (wait=%v)", wait)
	}
	if ok, _ := l.allow("b", now.Add(time.Second)); !ok {
		t.Fatal("another operator must not share the slot")
	}
	if ok, _ := l.allow("a", now.Add(templateTestSendInterval)); !ok {
		t.Fatal("send after the interval refused")
	}
}

func TestTemplateTestSendRefusals(t *testing.T) {
	var sent []sentMail
	live := sendingMail{stubMail: stubMail{available: true}, sent: &sent}
	cases := []struct {
		name string
		p    *identitykit.Profile
		m    MailStatus
		path string
		body string
		want int
	}{
		{"support role", &identitykit.Profile{ID: "s", Email: "s@linearbits.com", AdminRole: "support"}, live,
			"/api/admin/templates/password_reset/test-send", ``, http.StatusForbidden},
		{"templates view grant", &identitykit.Profile{ID: "v", Email: "v@linearbits.com", AdminRole: "admin",
			AdminModules: map[string]string{identitykit.ModuleTemplates: identitykit.GrantView}}, live,
			"/api/admin/templates/password_reset/test-send", ``, http.StatusForbidden},
		{"unknown id", uniqueOperator(t, "o@linearbits.com"), live,
			"/api/admin/templates/nope/test-send", ``, http.StatusNotFound},
		{"bad kind", uniqueOperator(t, "o@linearbits.com"), live,
			"/api/admin/templates/password_reset/test-send", `{"kind":"raw"}`, http.StatusBadRequest},
		{"message id as template", uniqueOperator(t, "o@linearbits.com"), live,
			"/api/admin/templates/welcome/test-send", `{"kind":"template"}`, http.StatusNotFound},
		{"mail unconfigured", uniqueOperator(t, "o@linearbits.com"), stubMail{available: false},
			"/api/admin/templates/password_reset/test-send", ``, http.StatusServiceUnavailable},
		{"no mail service", uniqueOperator(t, "o@linearbits.com"), nil,
			"/api/admin/templates/password_reset/test-send", ``, http.StatusServiceUnavailable},
		{"status without a sender", uniqueOperator(t, "o@linearbits.com"), stubMail{available: true},
			"/api/admin/templates/password_reset/test-send", ``, http.StatusServiceUnavailable},
		{"operator without email", uniqueOperator(t, ""), live,
			"/api/admin/templates/password_reset/test-send", ``, http.StatusBadRequest},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := postTestSend(testSendMux(t, tc.p, tc.m), tc.path, tc.body)
			if rec.Code != tc.want {
				t.Errorf("status=%d, want %d (body=%s)", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
	if len(sent) != 0 {
		t.Errorf("a refused request sent %d mails", len(sent))
	}
}

func TestTemplateTestSendReportsProviderFailure(t *testing.T) {
	var sent []sentMail
	mux := testSendMux(t, uniqueOperator(t, "ops@linearbits.com"),
		sendingMail{stubMail: stubMail{available: true}, sent: &sent, err: errors.New("boom")})
	if rec := postTestSend(mux, "/api/admin/templates/password_reset/test-send", ``); rec.Code != http.StatusBadGateway {
		t.Fatalf("status=%d, want 502", rec.Code)
	}
}
