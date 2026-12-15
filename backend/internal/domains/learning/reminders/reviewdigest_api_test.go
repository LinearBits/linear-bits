package reminders

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

type fakeReminderStore struct {
	preferences ReminderPreferences
	saved       []ReminderPreferences
	optOuts     []string
	matched     bool
	err         error
}

func (s *fakeReminderStore) Get(context.Context, string) (ReminderPreferences, error) {
	return s.preferences, s.err
}

func (s *fakeReminderStore) Save(
	_ context.Context,
	_ string,
	in ReminderPreferences,
) (ReminderPreferences, error) {
	if s.err != nil {
		return in, s.err
	}
	s.saved = append(s.saved, in)
	return in, nil
}

func (s *fakeReminderStore) OptOutByToken(_ context.Context, token string) (bool, error) {
	if s.err != nil {
		return false, s.err
	}
	s.optOuts = append(s.optOuts, token)
	return s.matched, nil
}

type fakeAuth struct{ profile *identitykit.Profile }

func (a fakeAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	if a.profile == nil {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return a.profile, 0, ""
}

func reminderTestServer(store ReminderStore, signedIn *identitykit.Profile) *httptest.Server {
	mux := http.NewServeMux()
	NewReminderHandler(store, fakeAuth{profile: signedIn}).Register(mux)
	return httptest.NewServer(mux)
}

func putPreferences(t *testing.T, baseURL string) *http.Response {
	t.Helper()
	return putPreferencesBody(t, baseURL, `{"optedIn":true,"cadence":"daily","timezone":"UTC"}`)
}

func putPreferencesBody(t *testing.T, baseURL, body string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodPut,
		baseURL+"/api/learning-reminders/preferences",
		strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return res
}

func TestReminderPreferenceSavesAreIncludedForEverySignedInRole(t *testing.T) {
	cases := []struct {
		name       string
		learner    *identitykit.Profile
		wantStatus int
	}{
		{
			name: "free account saves",
			learner: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
			},
			wantStatus: http.StatusOK,
		},
		{
			name: "active pro saves",
			learner: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
			},
			wantStatus: http.StatusOK,
		},
		{
			name: "admin saves",
			learner: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
			},
			wantStatus: http.StatusOK,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &fakeReminderStore{}
			server := reminderTestServer(store, tc.learner)
			defer server.Close()

			res := putPreferences(t, server.URL)
			defer res.Body.Close()
			if res.StatusCode != tc.wantStatus {
				t.Fatalf("status = %d, want %d", res.StatusCode, tc.wantStatus)
			}
			wantSaves := 0
			if tc.wantStatus == http.StatusOK {
				wantSaves = 1
			}
			if len(store.saved) != wantSaves {
				t.Fatalf("saved %d preference rows, want %d", len(store.saved), wantSaves)
			}

			// GET stays open regardless of plan.
			got, err := http.Get(server.URL + "/api/learning-reminders/preferences")
			if err != nil {
				t.Fatal(err)
			}
			defer got.Body.Close()
			if got.StatusCode != http.StatusOK {
				t.Fatalf("GET preferences status = %d, want 200", got.StatusCode)
			}
		})
	}
}

func TestLapsedLearnerCanTurnRemindersOffAndBackOn(t *testing.T) {
	store := &fakeReminderStore{}
	server := reminderTestServer(store, &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
	})
	defer server.Close()

	off := putPreferencesBody(t, server.URL, `{"optedIn":false,"cadence":"daily","timezone":"UTC"}`)
	defer off.Body.Close()
	if off.StatusCode != http.StatusOK {
		t.Fatalf("opt-out status = %d, want 200", off.StatusCode)
	}
	if len(store.saved) != 1 || store.saved[0].OptedIn {
		t.Fatalf("saved rows = %+v, want exactly one opted-out row", store.saved)
	}

	on := putPreferences(t, server.URL)
	defer on.Body.Close()
	if on.StatusCode != http.StatusOK {
		t.Fatalf("opt-in status = %d, want 200", on.StatusCode)
	}
	if len(store.saved) != 2 || !store.saved[1].OptedIn {
		t.Fatalf("re-enabled reminder was not saved: %+v", store.saved)
	}
}

func TestReminderReleaseFlagBlocksEnablingButNeverOptOut(t *testing.T) {
	store := &fakeReminderStore{}
	h := NewReminderHandler(store, fakeAuth{profile: &identitykit.Profile{ID: "free"}})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Memorization: false})
	mux := http.NewServeMux()
	h.Register(mux)

	on := httptest.NewRecorder()
	mux.ServeHTTP(on, httptest.NewRequest(http.MethodPut,
		"/api/learning-reminders/preferences",
		strings.NewReader(`{"optedIn":true,"cadence":"daily","timezone":"UTC"}`)))
	if on.Code != http.StatusServiceUnavailable || on.Header().Get("Retry-After") == "" || len(store.saved) != 0 {
		t.Fatalf("enable status=%d headers=%v saved=%+v body=%s",
			on.Code, on.Header(), store.saved, on.Body.String())
	}
	off := httptest.NewRecorder()
	mux.ServeHTTP(off, httptest.NewRequest(http.MethodPut,
		"/api/learning-reminders/preferences",
		strings.NewReader(`{"optedIn":false,"cadence":"daily","timezone":"UTC"}`)))
	if off.Code != http.StatusOK || len(store.saved) != 1 || store.saved[0].OptedIn {
		t.Fatalf("disable status=%d saved=%+v body=%s", off.Code, store.saved, off.Body.String())
	}
}

func TestReminderPreferencesRequireASignedInLearner(t *testing.T) {
	server := reminderTestServer(&fakeReminderStore{}, nil)
	defer server.Close()

	res, err := http.Get(server.URL + "/api/learning-reminders/preferences")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", res.StatusCode)
	}
}

func TestReminderPreferencesDefaultToOptedOut(t *testing.T) {
	store := &fakeReminderStore{preferences: ReminderPreferences{Cadence: "daily", Timezone: "UTC"}}
	server := reminderTestServer(store, &identitykit.Profile{ID: "profile-1"})
	defer server.Close()

	res, err := http.Get(server.URL + "/api/learning-reminders/preferences")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var got ReminderPreferences
	if err := json.NewDecoder(res.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if got.OptedIn {
		t.Fatalf("preferences default to opted in: %+v", got)
	}
}

func TestNormalizeReminderPreferencesRejectsUnusableSettings(t *testing.T) {
	for _, tc := range []struct {
		name    string
		in      ReminderPreferences
		wantErr bool
		want    ReminderPreferences
	}{
		{
			name: "blank cadence and timezone fall back",
			in:   ReminderPreferences{OptedIn: true},
			want: ReminderPreferences{OptedIn: true, Cadence: "daily", Timezone: "UTC"},
		},
		{
			name: "weekly with quiet hours",
			in: ReminderPreferences{
				OptedIn: true, Cadence: "Weekly", Timezone: "Europe/Berlin",
				QuietHoursStart: "22:00", QuietHoursEnd: "07:00",
			},
			want: ReminderPreferences{
				OptedIn: true, Cadence: "weekly", Timezone: "Europe/Berlin",
				QuietHoursStart: "22:00", QuietHoursEnd: "07:00",
			},
		},
		{
			name:    "unknown cadence",
			in:      ReminderPreferences{Cadence: "hourly"},
			wantErr: true,
		},
		{
			name:    "unloadable timezone",
			in:      ReminderPreferences{Cadence: "daily", Timezone: "Mars/Olympus"},
			wantErr: true,
		},
		{
			name:    "half a quiet-hours range",
			in:      ReminderPreferences{Cadence: "daily", QuietHoursStart: "22:00"},
			wantErr: true,
		},
		{
			name: "unparseable quiet hours",
			in: ReminderPreferences{
				Cadence: "daily", QuietHoursStart: "late", QuietHoursEnd: "early",
			},
			wantErr: true,
		},
		{
			// ScheduledAt rejects an equal start and end, so storing one would give
			// the learner a setting that silently suppresses every digest forever.
			name: "quiet hours that start and end at the same minute",
			in: ReminderPreferences{
				Cadence: "daily", QuietHoursStart: "22:00", QuietHoursEnd: "22:00",
			},
			wantErr: true,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := normalizeReminderPreferences(tc.in)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected rejection, got %+v", got)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if got != tc.want {
				t.Fatalf("normalized = %+v, want %+v", got, tc.want)
			}
		})
	}
}

// Every setting the API accepts must be one the scheduler can act on. The
// digest path feeds the stored quiet hours straight to ScheduledAt, and an
// error there enrols the learner and then never mails them.
func TestAcceptedReminderPreferencesAreSchedulable(t *testing.T) {
	for _, in := range []ReminderPreferences{
		{OptedIn: true},
		{OptedIn: true, Cadence: "weekly", Timezone: "Europe/Berlin"},
		{
			OptedIn: true, Timezone: "Pacific/Auckland",
			QuietHoursStart: "22:00", QuietHoursEnd: "07:00",
		},
		{OptedIn: true, QuietHoursStart: "00:00", QuietHoursEnd: "23:59"},
	} {
		normalized, err := normalizeReminderPreferences(in)
		if err != nil {
			t.Fatalf("%+v was rejected: %v", in, err)
		}
		if _, err := notificationemail.ScheduledAt(
			time.Now().UTC(), "immediate", normalized.Timezone,
			normalized.QuietHoursStart, normalized.QuietHoursEnd,
		); err != nil {
			t.Fatalf("stored preference %+v cannot be scheduled: %v", normalized, err)
		}
	}
}

func TestUnsubscribeGetOnlyRendersAConfirmationForm(t *testing.T) {
	store := &fakeReminderStore{matched: true}
	server := reminderTestServer(store, nil)
	defer server.Close()

	res, err := http.Get(
		server.URL + "/api/learning-reminders/unsubscribe?token=secret-token",
	)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body := readAll(t, res)

	// A mail-client prefetch of the link must not unsubscribe anybody.
	if len(store.optOuts) != 0 {
		t.Fatalf("GET mutated the opt-in: %+v", store.optOuts)
	}
	if !strings.Contains(body, `method="post"`) ||
		!strings.Contains(body, `name="token" value="secret-token"`) {
		t.Fatalf("confirmation page is missing the POST form:\n%s", body)
	}
	if res.Header.Get("Referrer-Policy") != "no-referrer" ||
		res.Header.Get("X-Robots-Tag") == "" ||
		res.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("token-bearing page headers = %v", res.Header)
	}
}

func TestUnsubscribePostOptsOutWithoutASession(t *testing.T) {
	store := &fakeReminderStore{matched: true}
	server := reminderTestServer(store, nil)
	defer server.Close()

	res, err := http.PostForm(
		server.URL+"/api/learning-reminders/unsubscribe",
		url.Values{"token": {"secret-token"}},
	)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body := readAll(t, res)

	if res.StatusCode != http.StatusOK {
		t.Fatalf("status = %d", res.StatusCode)
	}
	if len(store.optOuts) != 1 || store.optOuts[0] != "secret-token" {
		t.Fatalf("opt-outs = %+v", store.optOuts)
	}
	if !strings.Contains(body, "Review reminders are turned off") {
		t.Fatalf("confirmation body:\n%s", body)
	}
}

func TestUnsubscribeTemplatePresentsEveryStateWithAccessibleBranding(t *testing.T) {
	tests := []struct {
		name     string
		view     unsubscribeView
		wantForm bool
	}{
		{
			name: "incomplete",
			view: unsubscribeView{
				Heading: "This reminder link is incomplete",
				Message: "Open the full link from your reminder email. You can also update review reminders from your LinearBits account settings.",
			},
		},
		{
			name: "confirmation",
			view: unsubscribeView{
				Heading: "Turn off review reminders?",
				Message: "You’ll stop receiving review reminder emails. Your practice history, saved progress, and review schedule will stay unchanged.",
				Token:   "opaque-token",
			},
			wantForm: true,
		},
		{
			name: "failure",
			view: unsubscribeView{
				Heading: "We couldn’t update your reminders",
				Message: "Nothing was changed. Please try the link again in a few minutes.",
			},
		},
		{
			name: "success",
			view: unsubscribeView{
				Heading: "Review reminders are turned off",
				Message: "You won’t receive review reminder emails. You can turn them back on any time from your LinearBits account settings.",
			},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var rendered bytes.Buffer
			if tc.view.Copy.Action == "" {
				tc.view.Copy = reminderUnsubscribeCopy
			}
			if err := unsubscribeTemplate.Execute(&rendered, tc.view); err != nil {
				t.Fatal(err)
			}
			body := rendered.String()
			for _, want := range []string{
				"LinearBits",
				"A memory system for algorithms",
				"Linear Bits LLC",
				`aria-labelledby="page-title"`,
				`id="page-title"`,
				"Review reminder preferences",
				"never deletes your practice history or saved progress",
				tc.view.Heading,
				tc.view.Message,
			} {
				if !strings.Contains(body, want) {
					t.Errorf("rendered page missing %q:\n%s", want, body)
				}
			}
			hasForm := strings.Contains(body, `method="post"`)
			if hasForm != tc.wantForm {
				t.Errorf("form presence = %t, want %t", hasForm, tc.wantForm)
			}
			if tc.wantForm && !strings.Contains(body, `value="opaque-token"`) {
				t.Errorf("confirmation form is missing the token:\n%s", body)
			}
		})
	}
}

func TestOneClickUnsubscribeAcceptsRFC8058FormBodies(t *testing.T) {
	for _, format := range []string{"urlencoded", "multipart"} {
		t.Run(format, func(t *testing.T) {
			store := &fakeReminderStore{matched: true}
			server := reminderTestServer(store, nil)
			defer server.Close()

			var body *bytes.Buffer
			var contentType string
			if format == "multipart" {
				body = &bytes.Buffer{}
				writer := multipart.NewWriter(body)
				if err := writer.WriteField("List-Unsubscribe", "One-Click"); err != nil {
					t.Fatal(err)
				}
				if err := writer.Close(); err != nil {
					t.Fatal(err)
				}
				contentType = writer.FormDataContentType()
			} else {
				body = bytes.NewBufferString("List-Unsubscribe=One-Click")
				contentType = "application/x-www-form-urlencoded"
			}
			req, err := http.NewRequest(http.MethodPost,
				server.URL+"/api/learning-reminders/unsubscribe?token=secret-token", body)
			if err != nil {
				t.Fatal(err)
			}
			req.Header.Set("Content-Type", contentType)
			res, err := http.DefaultClient.Do(req)
			if err != nil {
				t.Fatal(err)
			}
			defer res.Body.Close()

			if res.StatusCode != http.StatusOK || readAll(t, res) != "" {
				t.Fatalf("status = %d, body must be empty", res.StatusCode)
			}
			if len(store.optOuts) != 1 || store.optOuts[0] != "secret-token" {
				t.Fatalf("opt-outs = %+v", store.optOuts)
			}
			if res.Header.Get("Location") != "" || res.Header.Get("Cache-Control") != "no-store" {
				t.Fatalf("one-click response headers = %v", res.Header)
			}
		})
	}
}

func TestOneClickUnsubscribeDoesNotRevealWhetherTheTokenMatched(t *testing.T) {
	responses := make([]struct {
		status int
		body   string
	}, 0, 2)
	for _, matched := range []bool{true, false} {
		store := &fakeReminderStore{matched: matched}
		server := reminderTestServer(store, nil)
		req, err := http.NewRequest(http.MethodPost,
			server.URL+"/api/learning-reminders/unsubscribe?token=opaque-token",
			strings.NewReader("List-Unsubscribe=One-Click"))
		if err != nil {
			server.Close()
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			server.Close()
			t.Fatal(err)
		}
		responses = append(responses, struct {
			status int
			body   string
		}{status: res.StatusCode, body: readAll(t, res)})
		res.Body.Close()
		server.Close()
	}
	if responses[0] != responses[1] || responses[0].status != http.StatusOK || responses[0].body != "" {
		t.Fatalf("distinguishable one-click responses = %+v", responses)
	}
}

func TestGenericPOSTOfTheBodyLinkDoesNotUnsubscribe(t *testing.T) {
	store := &fakeReminderStore{matched: true}
	server := reminderTestServer(store, nil)
	defer server.Close()

	req, err := http.NewRequest(http.MethodPost,
		server.URL+"/api/learning-reminders/unsubscribe?token=secret-token",
		strings.NewReader("token=secret-token"))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusBadRequest || len(store.optOuts) != 0 {
		t.Fatalf("scanner POST status=%d opt-outs=%+v", res.StatusCode, store.optOuts)
	}
}

func TestUnsubscribePostAnswersIdenticallyForAnUnknownToken(t *testing.T) {
	matchedStore := &fakeReminderStore{matched: true}
	unknownStore := &fakeReminderStore{matched: false}
	matchedServer := reminderTestServer(matchedStore, nil)
	defer matchedServer.Close()
	unknownServer := reminderTestServer(unknownStore, nil)
	defer unknownServer.Close()

	matched := postUnsubscribe(t, matchedServer.URL, "real-token")
	unknown := postUnsubscribe(t, unknownServer.URL, "guessed-token")

	// The response must not tell an attacker whether a token exists.
	if matched != unknown {
		t.Fatalf("unknown token got a distinguishable response:\n%s\n---\n%s", matched, unknown)
	}
}

func TestUnsubscribeEscapesTheEchoedToken(t *testing.T) {
	server := reminderTestServer(&fakeReminderStore{}, nil)
	defer server.Close()

	res, err := http.Get(
		server.URL + "/api/learning-reminders/unsubscribe?token=" +
			url.QueryEscape(`"><script>alert(1)</script>`),
	)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body := readAll(t, res)

	if strings.Contains(body, "<script>alert(1)</script>") {
		t.Fatalf("token was echoed unescaped:\n%s", body)
	}
}

func postUnsubscribe(t *testing.T, baseURL, token string) string {
	t.Helper()
	res, err := http.PostForm(
		baseURL+"/api/learning-reminders/unsubscribe",
		url.Values{"token": {token}},
	)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	return readAll(t, res)
}

func readAll(t *testing.T, res *http.Response) string {
	t.Helper()
	var b strings.Builder
	buf := make([]byte, 4096)
	for {
		n, err := res.Body.Read(buf)
		b.Write(buf[:n])
		if err != nil {
			break
		}
	}
	return b.String()
}
