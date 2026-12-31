package engagement

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

func TestEngagementEventValidation(t *testing.T) {
	base := engagementEventInput{
		ID: "11111111-1111-4111-8111-111111111111", SessionID: "22222222-2222-4222-8222-222222222222",
		Name: "problem_opened", Section: "problem", ProblemID: "two-sum", Pattern: "arrays",
	}
	if !base.valid() {
		t.Fatal("valid bounded event rejected")
	}
	for _, test := range []struct {
		name   string
		change func(*engagementEventInput)
	}{
		{"unknown name", func(in *engagementEventInput) { in.Name = "email_opened" }},
		{"invalid uuid", func(in *engagementEventInput) { in.SessionID = "session" }},
		{"URL identifier", func(in *engagementEventInput) { in.ProblemID = "https://example.com/private" }},
		{"free text", func(in *engagementEventInput) { in.Pattern = "my private feedback" }},
		{"oversize dimension", func(in *engagementEventInput) { in.Outcome = "abcdefghijklmnopqrstuvwxyzabcdefg" }},
	} {
		t.Run(test.name, func(t *testing.T) {
			in := base
			test.change(&in)
			if in.valid() {
				t.Fatal("invalid event accepted")
			}
		})
	}
}

func TestEngagementWindowAndOrigin(t *testing.T) {
	now := time.Date(2026, time.October, 22, 12, 0, 0, 0, time.UTC)
	for _, path := range []string{
		"/api/admin/engagement?period=custom&from=2026-07-01&to=2026-10-22",
		"/api/admin/engagement?period=custom&from=2026-10-24&to=2026-10-25",
		"/api/admin/engagement?period=weekly&problem=https://example.com",
	} {
		if _, err := parseEngagementWindow(httptest.NewRequest("GET", path, nil), now); err == nil {
			t.Fatalf("accepted invalid analytics window %q", path)
		}
	}
	r := httptest.NewRequest("POST", "https://learn.example.com/api/engagement/events", nil)
	r.Header.Set("Origin", "https://evil.example.com")
	if sameOriginEngagement(r) {
		t.Fatal("cross-origin event accepted")
	}
	// Through the Learn hub's /api proxy: Host is the upstream, the visitor's
	// host is forwarded.
	proxied := httptest.NewRequest("POST", "http://pad-api.railway.internal:8080/api/engagement/events", nil)
	proxied.Header.Set("Origin", "https://learn.example.com")
	proxied.Header.Set("X-Forwarded-Host", "learn.example.com")
	if !sameOriginEngagement(proxied) {
		t.Fatal("same-origin event through the hub proxy refused")
	}
	proxied.Header.Set("Origin", "https://evil.example.com")
	if sameOriginEngagement(proxied) {
		t.Fatal("cross-origin event through the hub proxy accepted")
	}
}

func TestEngagementDevLoopbackPort(t *testing.T) {
	for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID"} {
		t.Setenv(name, "")
	}
	dev := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:8070/api/engagement/events", nil)
	dev.Header.Set("Origin", "http://127.0.0.1:4321")
	dev.Header.Set("Sec-Fetch-Site", "same-site")
	if sameOriginEngagement(dev) {
		t.Fatal("strict check accepted a different loopback port")
	}
	if !engagementEventOrigin(dev) {
		t.Fatal("local Learn on :4321 was rejected")
	}
	dev.Header.Set("Sec-Fetch-Site", "cross-site")
	if engagementEventOrigin(dev) {
		t.Fatal("cross-site loopback event accepted")
	}
	dev.Header.Set("Sec-Fetch-Site", "same-site")
	dev.Header.Set("Origin", "http://localhost:4321")
	if engagementEventOrigin(dev) {
		t.Fatal("localhost page accepted against a 127.0.0.1 API host")
	}
	dev.Header.Set("Origin", "https://evil.example")
	if engagementEventOrigin(dev) {
		t.Fatal("foreign origin accepted")
	}
}

func TestEngagementDevLoopbackDisabledInProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	prod := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:8070/api/engagement/events", nil)
	prod.Header.Set("Origin", "http://127.0.0.1:4321")
	prod.Header.Set("Sec-Fetch-Site", "same-site")
	if engagementEventOrigin(prod) {
		t.Fatal("production accepted a different loopback port")
	}
}

func TestFeedbackDigestDSTBoundary(t *testing.T) {
	now := time.Date(2026, time.November, 2, 16, 0, 0, 0, time.UTC)
	periods, err := dueFeedbackDigestPeriods(now, "America/Chicago", "09:00", true, true)
	if err != nil || len(periods) != 2 {
		t.Fatalf("periods=%+v error=%v", periods, err)
	}
	if got := periods[0].End.Sub(periods[0].Start); got != 169*time.Hour {
		t.Fatalf("DST week was %s, want 169h", got)
	}
	if got := periods[1].Start.Format("2006-01-02"); got != "2026-10-01" {
		t.Fatalf("monthly period began %s", got)
	}
}

func TestFeedbackDigestReferenceLinks(t *testing.T) {
	t.Parallel()
	analysis := feedbackAnalysis{Signals: []feedbackSignal{{
		Kind: "Bug", References: []feedbackReference{{ID: "a&b", Reference: "#123"}},
	}}}
	for _, tc := range []struct {
		name   string
		appURL string
		want   string
	}{
		{name: "primary", appURL: "https://learn.example.test/", want: "https://learn.example.test"},
		{name: "legacy fallback", want: "https://old.example.test"},
		{name: "loopback", appURL: "http://localhost:4321/", want: "http://localhost:4321"},
		{name: "invalid primary disables links", appURL: "http://learn.example.test"},
		{name: "credentials disable links", appURL: "https://user@learn.example.test"},
		{name: "query disables links", appURL: "https://learn.example.test/?tenant=1"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(nil, nil, WithFeedbackDigestOrigin(tc.appURL, "https://old.example.test"))
			_, body := renderFeedbackDigest(digestPeriod{}, analysis, h.feedbackDigestURL)
			want := "  #123"
			if tc.want != "" {
				want += " — " + tc.want + "/admin/feedback?open=a%26b"
			}
			if !strings.Contains(body, want+"\n") {
				t.Fatalf("missing digest reference %q in %q", want, body)
			}
		})
	}
}

func TestDigestErrorTruncationKeepsUTF8(t *testing.T) {
	got := truncateDigestError(errors.New(strings.Repeat("é", 400)))
	if !utf8.ValidString(got) || utf8.RuneCountInString(got) != 400 {
		t.Fatalf("short error was altered: %d runes, valid=%v", utf8.RuneCountInString(got), utf8.ValidString(got))
	}
	got = truncateDigestError(errors.New("x" + strings.Repeat("é", 600)))
	if !utf8.ValidString(got) || utf8.RuneCountInString(got) != 500 {
		t.Fatalf("truncated error: %d runes, valid=%v", utf8.RuneCountInString(got), utf8.ValidString(got))
	}
}

func TestFeedbackDigestSubjectNamesTheLastLocalDay(t *testing.T) {
	now := time.Date(2026, time.November, 2, 16, 0, 0, 0, time.UTC)
	periods, err := dueFeedbackDigestPeriods(now, "America/Chicago", "09:00", true, true)
	if err != nil || len(periods) != 2 {
		t.Fatalf("periods=%+v error=%v", periods, err)
	}
	for i, want := range []string{"2026-11-01", "2026-10-31"} {
		subject, _ := renderFeedbackDigest(periods[i], feedbackAnalysis{}, "")
		if !strings.HasSuffix(subject, want) {
			t.Fatalf("%s subject %q, want it to end with the last covered day %s", periods[i].Kind, subject, want)
		}
	}
}

func TestEngagementMonetizationAndJobsNamesAccepted(t *testing.T) {
	for _, name := range []string{
		"paywall_view", "lock_view", "upgrade_dialog_view",
		"checkout_start", "purchase", "run_quota_exhausted",
		"quota_wall_view", "billing_portal_open",
		"blindspot_quiz_complete", "landed_job_pay_it_forward",
		"jobs_search", "jobs_apply", "jobs_interview_book",
	} {
		in := engagementEventInput{
			ID: "11111111-1111-4111-8111-111111111111", SessionID: "22222222-2222-4222-8222-222222222222",
			Name: name, Section: "billing", Feature: "video_creatives", Action: "upgrade", Outcome: "ok",
		}
		if !in.valid() {
			t.Fatalf("closed-set event %q rejected", name)
		}
	}
}

func TestDecodeEngagementBatchValidation(t *testing.T) {
	good := `{"events":[{"id":"11111111-1111-4111-8111-111111111111","sessionId":"22222222-2222-4222-8222-222222222222","name":"paywall_view","section":"problem","feature":"video_creatives"}]}`
	events, ok := decodeEngagementBatch(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/engagement/events/batch", strings.NewReader(good)))
	if !ok || len(events) != 1 || events[0].Name != "paywall_view" {
		t.Fatalf("valid batch failed: ok=%v events=%+v", ok, events)
	}

	empty := `{"events":[]}`
	if _, ok := decodeEngagementBatch(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/engagement/events/batch", strings.NewReader(empty))); ok {
		t.Fatal("accepted empty batch")
	}

	tooMany := `{"events":[` + strings.Repeat(`{"id":"11111111-1111-4111-8111-111111111111","sessionId":"22222222-2222-4222-8222-222222222222","name":"screen_view"},`, maxEngagementBatchSize) + `{"id":"11111111-1111-4111-8111-111111111111","sessionId":"22222222-2222-4222-8222-222222222222","name":"screen_view"}]}`
	if _, ok := decodeEngagementBatch(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/engagement/events/batch", strings.NewReader(tooMany))); ok {
		t.Fatal("accepted oversized batch")
	}

	badMember := `{"events":[{"id":"11111111-1111-4111-8111-111111111111","sessionId":"22222222-2222-4222-8222-222222222222","name":"unknown_custom_event"}]}`
	if _, ok := decodeEngagementBatch(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/engagement/events/batch", strings.NewReader(badMember))); ok {
		t.Fatal("accepted batch containing unapproved event name")
	}
}

type recordedTelemetry struct{ rows []string }

func (*recordedTelemetry) AnalyticsIntegrationEnabled(context.Context, string) bool { return true }
func (r *recordedTelemetry) RecordDomainTelemetryLog(_ context.Context, category, eventName, outcome, planID, featureKey, _ string, _ json.RawMessage) {
	r.rows = append(r.rows, strings.Join([]string{category, eventName, outcome, planID, featureKey}, "|"))
}

// The batch route skipped the telemetry rows the single route writes for
// checkout, purchase and quota events, so batched clients left gaps.
func TestBatchRecordsTelemetryForNotableEventsOnly(t *testing.T) {
	rec := &recordedTelemetry{}
	h := &Handler{integrations: rec}
	h.recordNotableTelemetry([]engagementEventInput{
		{Name: "problem_opened"}, {Name: "checkout_start", Feature: "pro"}, {Name: "purchase"},
	}, "ok", "pro")
	want := []string{"analytics|checkout_start|ok|pro|pro", "analytics|purchase|ok|pro|"}
	if strings.Join(rec.rows, ",") != strings.Join(want, ",") {
		t.Fatalf("telemetry rows = %v, want %v", rec.rows, want)
	}
}
