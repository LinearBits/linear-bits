package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"regexp"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/padml"
	"github.com/jackc/pgx/v5/pgxpool"
)

type stubRawCall struct {
	module  string
	payload map[string]any
}

// stubPadMLRaw is a configured pad client with the raw pass-through surface.
type stubPadMLRaw struct {
	stubPadMLEchoes
	mu      sync.Mutex
	calls   []stubRawCall
	respond func(module string, payload map[string]any) (json.RawMessage, error)
	models  json.RawMessage
}

func newStubPadMLRaw() *stubPadMLRaw {
	return &stubPadMLRaw{stubPadMLEchoes: stubPadMLEchoes{available: true}}
}

func (s *stubPadMLRaw) PredictRaw(_ context.Context, module string, payload any) (json.RawMessage, error) {
	encoded, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	var decoded map[string]any
	if err := json.Unmarshal(encoded, &decoded); err != nil {
		return nil, err
	}
	s.mu.Lock()
	s.calls = append(s.calls, stubRawCall{module: module, payload: decoded})
	s.mu.Unlock()
	if s.respond != nil {
		return s.respond(module, decoded)
	}
	return json.RawMessage(`{"ok":true}`), nil
}

func (s *stubPadMLRaw) Models(context.Context) (json.RawMessage, error) {
	if s.models == nil {
		return json.RawMessage(`{"modules":[]}`), nil
	}
	return s.models, nil
}

func (s *stubPadMLRaw) onlyCall(t *testing.T) stubRawCall {
	t.Helper()
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.calls) != 1 {
		t.Fatalf("pad calls = %d, want 1: %+v", len(s.calls), s.calls)
	}
	return s.calls[0]
}

type fakeMLStoreCall struct {
	owner string
	limit int
}

// fakeMLStore implements mlGatewayStore; the embedded Store is nil because the
// gateway never touches the learner-state methods.
type fakeMLStore struct {
	Store
	mu           sync.Mutex
	attempts     []mlAttempt
	submissions  []mlAttempt
	days         []string
	stamps       []string
	accounts     []mlAccountFeatures
	daily        []mlDailyMetrics
	attemptCalls []fakeMLStoreCall
	submitCalls  []fakeMLStoreCall
	dayOwners    []string
	stampCalls   []fakeMLStoreCall
	cohorts      []mlAccountCohort
	dailyRange   [2]time.Time
	named        []mlAccountFeatures
	namedCalls   [][]string
}

func (f *fakeMLStore) MLRecentAttempts(_ context.Context, ownerID string, limit int) ([]mlAttempt, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.attemptCalls = append(f.attemptCalls, fakeMLStoreCall{owner: ownerID, limit: limit})
	if len(f.attempts) > limit {
		return f.attempts[len(f.attempts)-limit:], nil
	}
	return f.attempts, nil
}

func (f *fakeMLStore) MLRecentSubmissions(_ context.Context, ownerID string, limit int) ([]mlAttempt, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.submitCalls = append(f.submitCalls, fakeMLStoreCall{owner: ownerID, limit: limit})
	if len(f.submissions) > limit {
		return f.submissions[len(f.submissions)-limit:], nil
	}
	return f.submissions, nil
}

func (f *fakeMLStore) MLStudyTimestamps(_ context.Context, ownerID string, limit int) ([]string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.stampCalls = append(f.stampCalls, fakeMLStoreCall{owner: ownerID, limit: limit})
	return f.stamps, nil
}

func (f *fakeMLStore) MLActiveDays(_ context.Context, ownerID string, _ time.Time) ([]string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.dayOwners = append(f.dayOwners, ownerID)
	return f.days, nil
}

func (f *fakeMLStore) MLAccountFeatures(_ context.Context, cohort mlAccountCohort, _ time.Time, limit int) ([]mlAccountFeatures, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.cohorts = append(f.cohorts, cohort)
	if len(f.accounts) > limit {
		return f.accounts[:limit], nil
	}
	return f.accounts, nil
}

// MLNamedAccountFeatures answers the named rows that were asked for, in the
// fake's order, like the SQL's id filter.
func (f *fakeMLStore) MLNamedAccountFeatures(_ context.Context, profileIDs []string, _ time.Time) ([]mlAccountFeatures, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.namedCalls = append(f.namedCalls, append([]string(nil), profileIDs...))
	asked := make(map[string]bool, len(profileIDs))
	for _, id := range profileIDs {
		asked[id] = true
	}
	var out []mlAccountFeatures
	for _, row := range f.named {
		if asked[row.ProfileID] {
			out = append(out, row)
		}
	}
	return out, nil
}

func (f *fakeMLStore) MLDailyMetrics(_ context.Context, from, to time.Time) ([]mlDailyMetrics, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.dailyRange = [2]time.Time{from, to}
	return f.daily, nil
}

var (
	mlLearner = &identitykit.Profile{ID: "learner-1"}
	mlAdmin   = &identitykit.Profile{ID: "admin-1", AdminRole: identitykit.RoleAdmin}
	mlOwner   = &identitykit.Profile{ID: "owner-1", AdminRole: identitykit.RoleOwner}
)

func mlGatewayMux(pad PadMLClient, store Store, p *identitykit.Profile) (*Handler, *http.ServeMux) {
	h := &Handler{auth: stubAuthEchoes{profile: p}, repo: store}
	if pad != nil {
		h.ConfigurePadML(pad)
	}
	mux := http.NewServeMux()
	h.Register(mux)
	return h, mux
}

func serveML(t *testing.T, mux http.Handler, method, path, body string) (*httptest.ResponseRecorder, map[string]any) {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	var decoded map[string]any
	if strings.HasPrefix(rec.Header().Get("Content-Type"), "application/json") {
		_ = json.Unmarshal(rec.Body.Bytes(), &decoded)
	}
	return rec, decoded
}

func sortedKeys(m map[string]any) []string {
	keys := make([]string, 0, len(m))
	for key := range m {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}

func TestRetiredMLRoutesSkipEvidenceAndPrediction(t *testing.T) {
	pad := newStubPadMLRaw()
	store := &fakeMLStore{}
	_, mux := mlGatewayMux(pad, store, mlOwner)
	for _, route := range []struct{ method, path string }{
		{http.MethodPost, "/api/learning/ml/insights/knowledge_trace"},
		{http.MethodPost, "/api/learning/ml/insights/retention"},
		{http.MethodPost, "/api/learning/ml/insights/solve_time"},
		{http.MethodPost, "/api/learning/ml/insights/stuck"},
		{http.MethodPost, "/api/learning/ml/insights/streak_risk"},
		{http.MethodPost, "/api/learning/ml/insights/prereq_graph"},
		{http.MethodPost, "/api/learning/ml/staff/predict/item_analysis"},
	} {
		rec, body := serveML(t, mux, route.method, route.path, `{}`)
		if rec.Code != http.StatusOK || body["available"] != false || body["reason"] != "local model capability retired" {
			t.Errorf("%s %s: status = %d body = %s", route.method, route.path, rec.Code, rec.Body)
		}
	}
	if len(pad.calls) != 0 || len(store.attemptCalls) != 0 || len(store.submitCalls) != 0 {
		t.Fatal("retired routes dispatched an evidence read or prediction")
	}
}

func TestMLInsightPerModulePayloads(t *testing.T) {
	for _, tc := range []struct {
		name, module, body string
		check              func(t *testing.T, payload map[string]any, store *fakeMLStore)
	}{
		{
			name: "study_time sends server event times and a bounded offset", module: "study_time",
			body: `{"tz_offset_minutes":99999,"timestamps":["2000-01-01T00:00:00Z"]}`,
			check: func(t *testing.T, payload map[string]any, store *fakeMLStore) {
				if payload["tz_offset_minutes"] != float64(14*60) {
					t.Fatalf("tz_offset_minutes = %v", payload["tz_offset_minutes"])
				}
				stamps, _ := payload["timestamps"].([]any)
				if len(stamps) != 2 || stamps[0] != "2026-10-30T08:00:00Z" {
					t.Fatalf("timestamps = %v, want the server's", payload["timestamps"])
				}
				if !reflect.DeepEqual(store.stampCalls, []fakeMLStoreCall{{owner: "learner-1", limit: mlStudyTimestamps}}) {
					t.Fatalf("timestamp read = %+v", store.stampCalls)
				}
			},
		},
		{
			name: "plan_pacing relays the learner's own plan", module: "plan_pacing",
			body: `{"total_items":40,"completed_at":["2026-10-01T00:00:00Z"],"started_at":"2026-09-30T00:00:00Z","target_date":"2026-12-01","today":"2026-11-02","user_id":"x"}`,
			check: func(t *testing.T, payload map[string]any, _ *fakeMLStore) {
				want := []string{"completed_at", "started_at", "target_date", "today", "total_items"}
				if keys := sortedKeys(payload); !reflect.DeepEqual(keys, want) {
					t.Fatalf("keys = %v", keys)
				}
			},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			pad := newStubPadMLRaw()
			store := &fakeMLStore{
				stamps: []string{"2026-10-30T08:00:00Z", "2026-10-31T21:30:00Z"},
			}
			_, mux := mlGatewayMux(pad, store, mlLearner)
			rec, body := serveML(t, mux, http.MethodPost, "/api/learning/ml/insights/"+tc.module, tc.body)
			if rec.Code != http.StatusOK || body["available"] != true {
				t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
			}
			call := pad.onlyCall(t)
			if call.module != tc.module {
				t.Fatalf("module = %s", call.module)
			}
			tc.check(t, call.payload, store)
		})
	}
}

func TestMLToolDropsNullValues(t *testing.T) {
	got := allowMLKeys(map[string]json.RawMessage{
		"text":  json.RawMessage(`"two pointers"`),
		"top_k": json.RawMessage(`null`),
		"extra": json.RawMessage(`1`),
	}, []string{"text", "top_k"})
	if keys := sortedKeys(got); !reflect.DeepEqual(keys, []string{"text"}) {
		t.Fatalf("filtered keys = %v", keys)
	}
}

func TestMLToolCodeLangIsDeterministicAndNeverCallsPadML(t *testing.T) {
	pad := newStubPadMLRaw()
	_, mux := mlGatewayMux(pad, &fakeMLStore{}, mlLearner)
	rec, body := serveML(t, mux, http.MethodPost, "/api/learning/ml/tools/codelang",
		`{"code":"def solve(nums):\n    return [x for x in range(len(nums))]\n"}`)
	if rec.Code != http.StatusOK || body["available"] != true || body["module"] != "codelang" {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	res, _ := body["result"].(map[string]any)
	if res["lang"] != "python" {
		t.Fatalf("lang = %v, want python", res["lang"])
	}
	if len(pad.calls) != 0 {
		t.Fatalf("codelang called padML: %+v", pad.calls)
	}
}

func TestMLToolLLMRequiresBYOKAndCallsConfiguredProvider(t *testing.T) {
	pad := newStubPadMLRaw()
	h, mux := mlGatewayMux(pad, &fakeMLStore{}, mlLearner)
	rec, body := serveML(t, mux, http.MethodPost, "/api/learning/ml/tools/approach", `{"code":"for i in range(n): pass"}`)
	if rec.Code != http.StatusOK || body["available"] != false {
		t.Fatalf("without key: status = %d body = %s", rec.Code, rec.Body.String())
	}

	llm := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"approach\":\"two_pointers\",\"confidence\":0.92,\"signals\":[\"left and right indices\"]}"}}]}`))
	}))
	t.Cleanup(llm.Close)
	serverHost := strings.TrimPrefix(llm.URL, "http://")
	originalTransport := http.DefaultTransport
	http.DefaultTransport = learningAIRoundTripFunc(func(request *http.Request) (*http.Response, error) {
		clone := request.Clone(request.Context())
		clone.URL.Scheme = "http"
		clone.URL.Host = serverHost
		clone.Host = serverHost
		return originalTransport.RoundTrip(clone)
	})
	t.Cleanup(func() { http.DefaultTransport = originalTransport })

	h.ConfigureAI(nil, &switchingAIKeyStore{key: "sk-learner-byok", savedProvider: false}, nil, 20)
	rec, body = serveML(t, mux, http.MethodPost, "/api/learning/ml/tools/approach", `{"code":"l, r = 0, n-1"}`)
	if rec.Code != http.StatusOK || body["available"] != true {
		t.Fatalf("with BYOK key: status = %d body = %s", rec.Code, rec.Body.String())
	}
	res, _ := body["result"].(map[string]any)
	if res["approach"] != "two_pointers" {
		t.Fatalf("approach = %v, want two_pointers", res["approach"])
	}
	if len(pad.calls) != 0 {
		t.Fatalf("LLM approach called padML: %+v", pad.calls)
	}
}

func TestMLToolBodyIsCapped(t *testing.T) {
	pad := newStubPadMLRaw()
	_, mux := mlGatewayMux(pad, &fakeMLStore{}, mlLearner)
	huge := `{"code":"` + strings.Repeat("x", maxMLToolBody) + `"}`
	rec, _ := serveML(t, mux, http.MethodPost, "/api/learning/ml/tools/codelang", huge)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want 413", rec.Code)
	}
	if len(pad.calls) != 0 {
		t.Fatal("oversized body reached the model")
	}
}

func TestMLUnknownModuleIs404(t *testing.T) {
	pad := newStubPadMLRaw()
	_, mux := mlGatewayMux(pad, &fakeMLStore{}, mlOwner)
	for _, path := range []string{
		"/api/learning/ml/insights/churn",
		"/api/learning/ml/insights/nope",
		"/api/learning/ml/tools/knowledge_trace",
		"/api/learning/ml/tools/spellfix",
		"/api/learning/ml/tools/nope",
		"/api/learning/ml/staff/predict/difficulty",
		"/api/learning/ml/staff/predict/sentiment",
		"/api/learning/ml/staff/predict/feedback_triage",
		"/api/learning/ml/staff/predict/approach",
		"/api/learning/ml/staff/predict/nope",
	} {
		rec, _ := serveML(t, mux, http.MethodPost, path, `{}`)
		if rec.Code != http.StatusNotFound {
			t.Errorf("%s: status = %d, want 404", path, rec.Code)
		}
	}
	if len(pad.calls) != 0 {
		t.Fatalf("unknown modules reached the model: %+v", pad.calls)
	}
}

func TestMLPadNotConfiguredAnswersUnavailable(t *testing.T) {
	typedOnly := stubPadMLEchoes{available: true} // configured, but no raw surface
	for name, pad := range map[string]PadMLClient{"nil": nil, "typed-only": typedOnly} {
		t.Run(name, func(t *testing.T) {
			_, mux := mlGatewayMux(pad, &fakeMLStore{}, mlOwner)
			for _, route := range []struct{ method, path string }{
				{http.MethodPost, "/api/learning/ml/insights/plan_pacing"},
				{http.MethodGet, "/api/learning/ml/staff/models"},
				{http.MethodPost, "/api/learning/ml/staff/predict/neardup"},
				{http.MethodGet, "/api/learning/ml/staff/anomalies"},
			} {
				rec, body := serveML(t, mux, route.method, route.path, `{}`)
				if rec.Code != http.StatusOK || body["available"] != false || body["reason"] != "pad ML service not configured" {
					t.Errorf("%s %s: status = %d body = %s", route.method, route.path, rec.Code, rec.Body.String())
				}
			}
		})
	}
}

func TestMLRoutesRequireSignIn(t *testing.T) {
	pad := newStubPadMLRaw()
	h := &Handler{auth: stubAuthEchoes{code: http.StatusUnauthorized, msg: "sign in required"}, padML: pad, repo: &fakeMLStore{}}
	mux := http.NewServeMux()
	h.Register(mux)
	for _, route := range []struct{ method, path string }{
		{http.MethodPost, "/api/learning/ml/insights/knowledge_trace"},
		{http.MethodPost, "/api/learning/ml/tools/codelang"},
		{http.MethodGet, "/api/learning/ml/staff/models"},
		{http.MethodPost, "/api/learning/ml/staff/predict/churn"},
		{http.MethodGet, "/api/learning/ml/staff/anomalies"},
	} {
		rec, _ := serveML(t, mux, route.method, route.path, `{}`)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s: status = %d, want 401", route.method, route.path, rec.Code)
		}
	}
	// An anonymous guest session is not a signed-in owner either.
	_, guestMux := mlGatewayMux(pad, &fakeMLStore{}, &identitykit.Profile{ID: "guest-1", IsAnonymous: true})
	if rec, _ := serveML(t, guestMux, http.MethodPost, "/api/learning/ml/tools/codelang", `{"code":"x"}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status = %d, want 401", rec.Code)
	}
	if len(pad.calls) != 0 {
		t.Fatalf("unauthenticated calls reached the model: %+v", pad.calls)
	}
}

func TestMLStaffRoutesRefuseNonStaff(t *testing.T) {
	adminRoutes := []struct{ method, path string }{
		{http.MethodGet, "/api/learning/ml/staff/models"},
		{http.MethodPost, "/api/learning/ml/staff/predict/neardup"},
	}
	ownerRoutes := []struct{ method, path string }{
		{http.MethodGet, "/api/learning/ml/staff/anomalies"},
	}
	editor := &identitykit.Profile{ID: "editor-1", AdminRole: identitykit.RoleEditor}
	for _, who := range []*identitykit.Profile{mlLearner, editor} {
		pad := newStubPadMLRaw()
		_, mux := mlGatewayMux(pad, &fakeMLStore{}, who)
		for _, route := range append(adminRoutes, ownerRoutes...) {
			if rec, _ := serveML(t, mux, route.method, route.path, `{"text":"x"}`); rec.Code != http.StatusForbidden {
				t.Errorf("%s: %s %s status = %d, want 403", who.ID, route.method, route.path, rec.Code)
			}
		}
		if len(pad.calls) != 0 {
			t.Fatalf("%s reached the model: %+v", who.ID, pad.calls)
		}
	}

	// A granted admin reaches the model console but not account rankings.
	adminContent := &identitykit.Profile{ID: "admin-1", AdminRole: identitykit.RoleAdmin, AdminModules: map[string]string{"content": "manage"}}
	_, mux := mlGatewayMux(newStubPadMLRaw(), &fakeMLStore{}, adminContent)
	for _, route := range adminRoutes {
		if rec, _ := serveML(t, mux, route.method, route.path, `{"text":"x"}`); rec.Code != http.StatusOK {
			t.Errorf("admin %s %s status = %d, want 200", route.method, route.path, rec.Code)
		}
	}
	for _, route := range ownerRoutes {
		if rec, _ := serveML(t, mux, route.method, route.path, ``); rec.Code != http.StatusForbidden {
			t.Errorf("admin %s %s status = %d, want 403", route.method, route.path, rec.Code)
		}
	}
}

func TestMLMeterExhaustionAnswersUnavailable(t *testing.T) {
	pad := newStubPadMLRaw()
	h, mux := mlGatewayMux(pad, &fakeMLStore{}, mlLearner)
	for i := 0; i < maxMLGatewayRequestsPerProfileDay; i++ {
		if !h.mlGatewayMeter.consumeUpTo(mlLearner.ID, maxMLGatewayRequestsPerProfileDay) {
			t.Fatalf("meter refused call %d", i)
		}
	}
	rec, body := serveML(t, mux, http.MethodPost, "/api/learning/ml/insights/plan_pacing", `{}`)
	if rec.Code != http.StatusOK || body["available"] != false || body["reason"] != "daily model budget reached" {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	if len(pad.calls) != 0 {
		t.Fatal("metered-out call reached the model")
	}
}

func TestMLPadErrorsBecomeReasons(t *testing.T) {
	for _, tc := range []struct {
		err    error
		reason string
	}{
		{&padml.StatusError{Path: "plan_pacing", Status: http.StatusUnprocessableEntity}, "model rejected the input"},
		{&padml.StatusError{Path: "plan_pacing", Status: http.StatusNotFound}, "model not deployed"},
		{&padml.StatusError{Path: "plan_pacing", Status: http.StatusConflict}, "model not trained yet"},
		{&padml.StatusError{Path: "plan_pacing", Status: http.StatusBadGateway}, "model unavailable"},
		{fmt.Errorf("%w: plan_pacing", padml.ErrOverloaded), "model service busy"},
		{context.DeadlineExceeded, "model timed out"},
	} {
		pad := newStubPadMLRaw()
		pad.respond = func(string, map[string]any) (json.RawMessage, error) { return nil, tc.err }
		_, mux := mlGatewayMux(pad, &fakeMLStore{}, mlLearner)
		rec, body := serveML(t, mux, http.MethodPost, "/api/learning/ml/insights/plan_pacing", `{}`)
		if rec.Code != http.StatusOK || body["available"] != false || body["reason"] != tc.reason {
			t.Errorf("%v: status = %d body = %s", tc.err, rec.Code, rec.Body.String())
		}
	}
}

func TestUntrainedModelIsNotAnIncident(t *testing.T) {
	if got := mlFailureLevel(&padml.StatusError{Path: "solve_time", Status: http.StatusConflict}); got != slog.LevelDebug {
		t.Fatalf("untrained model level = %v, want debug", got)
	}
	if got := mlFailureLevel(&padml.StatusError{Path: "solve_time", Status: http.StatusBadGateway}); got != slog.LevelWarn {
		t.Fatalf("upstream failure level = %v, want warning", got)
	}
}

func TestMLStaffPredictRelaysRawPayload(t *testing.T) {
	pad := newStubPadMLRaw()
	pad.respond = func(string, map[string]any) (json.RawMessage, error) {
		return json.RawMessage(`{"results":[{"id":"a","score":0.9}]}`), nil
	}
	_, mux := mlGatewayMux(pad, &fakeMLStore{}, mlAdmin)
	rec, body := serveML(t, mux, http.MethodPost, "/api/learning/ml/staff/predict/neardup",
		`{"title":"Bug","body":"this is broken","anything":{"nested":true}}`)
	if rec.Code != http.StatusOK || body["available"] != true || body["module"] != "neardup" {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	call := pad.onlyCall(t)
	if keys := sortedKeys(call.payload); !reflect.DeepEqual(keys, []string{"anything", "body", "title"}) {
		t.Fatalf("staff payload was filtered: %v", keys)
	}
	for _, bad := range []string{`[]`, `"text"`, ``} {
		if rec, _ := serveML(t, mux, http.MethodPost, "/api/learning/ml/staff/predict/neardup", bad); rec.Code != http.StatusBadRequest {
			t.Errorf("payload %q: status = %d, want 400", bad, rec.Code)
		}
	}
}

func TestMLStaffModelsRelaysInventory(t *testing.T) {
	pad := newStubPadMLRaw()
	pad.models = json.RawMessage(`{"modules":["churn","anomaly"]}`)
	_, mux := mlGatewayMux(pad, &fakeMLStore{}, mlAdmin)
	rec, body := serveML(t, mux, http.MethodGet, "/api/learning/ml/staff/models", ``)
	models, _ := body["models"].(map[string]any)
	if rec.Code != http.StatusOK || body["available"] != true || len(models["modules"].([]any)) != 2 {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
}

func TestMLStaffAnomaliesScoresEachMetric(t *testing.T) {
	daily := make([]mlDailyMetrics, 0, 30)
	for i := 0; i < 30; i++ {
		daily = append(daily, mlDailyMetrics{
			Day: time.Date(2026, 10, 1+i, 0, 0, 0, 0, time.UTC).Format(time.DateOnly),
			Values: map[string]float64{
				"signups": float64(i + 1), "attempts": 100, "submissions": 40,
				"active_learners": 12, "client_errors": 3, "feedback": 2,
			},
		})
	}
	store := &fakeMLStore{daily: daily}
	pad := newStubPadMLRaw()
	pad.respond = func(_ string, payload map[string]any) (json.RawMessage, error) {
		if payload["metric"] == "client_errors" {
			return nil, &padml.StatusError{Path: "anomaly", Status: http.StatusBadGateway}
		}
		return json.RawMessage(`{"points":[],"anomalies":[],"level_shift":null,"trend":"flat"}`), nil
	}
	_, mux := mlGatewayMux(pad, store, mlOwner)
	rec, body := serveML(t, mux, http.MethodGet, "/api/learning/ml/staff/anomalies?days=30", ``)
	if rec.Code != http.StatusOK || body["available"] != true {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	if span := store.dailyRange[1].Sub(store.dailyRange[0]); span != 29*24*time.Hour {
		t.Fatalf("window = %v..%v", store.dailyRange[0], store.dailyRange[1])
	}
	if !store.dailyRange[1].Before(time.Now().UTC().Truncate(24 * time.Hour)) {
		t.Fatal("window includes today's partial day")
	}

	if len(pad.calls) != len(mlAnomalyMetrics) {
		t.Fatalf("pad calls = %d, want one per metric", len(pad.calls))
	}
	byMetric := make(map[string]stubRawCall, len(pad.calls))
	for _, call := range pad.calls {
		if call.module != "anomaly" {
			t.Fatalf("call module = %s %v", call.module, call.payload["metric"])
		}
		name, _ := call.payload["metric"].(string)
		byMetric[name] = call
	}
	for _, metricName := range mlAnomalyMetrics {
		call, ok := byMetric[metricName]
		if !ok {
			t.Fatalf("missing anomaly call for metric %s", metricName)
		}
		series, _ := call.payload["series"].([]any)
		if len(series) != 30 {
			t.Fatalf("%s series = %d points", metricName, len(series))
		}
		point := series[0].(map[string]any)
		if point["date"] != "2026-10-01" {
			t.Fatalf("point = %v", point)
		}
	}
	if signups := byMetric["signups"].payload["series"].([]any); signups[29].(map[string]any)["value"] != float64(30) {
		t.Fatalf("signups series = %v", signups[29])
	}
	metrics, _ := body["metrics"].([]any)
	if len(metrics) != len(mlAnomalyMetrics)-1 {
		t.Fatalf("metrics = %d", len(metrics))
	}
	unavailable, _ := body["unavailable"].([]any)
	if len(unavailable) != 1 || unavailable[0].(map[string]any)["metric"] != "client_errors" {
		t.Fatalf("unavailable = %v", body["unavailable"])
	}
	if first := metrics[0].(map[string]any); first["metric"] != "signups" || first["result"] == nil {
		t.Fatalf("metric = %v", first)
	}
}

// client_error_reports are swept after 7 days by default, so a 90-day window is
// 83 zero days and then real counts. Scored raw, the detector flagged every
// remaining day as a spike plus a level shift; the trainer trims leading zero
// days, and so does the route. A series left shorter than the predictor's
// minimum is reported, not scored.
func TestMLAnomalyTrimsLeadingZeroDays(t *testing.T) {
	const days = 90
	daily := make([]mlDailyMetrics, 0, days)
	start := time.Date(2026, 8, 4, 0, 0, 0, 0, time.UTC)
	for i := 0; i < days; i++ {
		values := map[string]float64{
			"signups": 5, "attempts": 100, "submissions": 40, "active_learners": 12, "feedback": 0,
		}
		if i >= days-7 {
			values["client_errors"] = 6
		}
		if i >= days-20 {
			values["feedback"] = float64(i % 3) // 1, 2, 0, ...: zeros inside the series stay
		}
		daily = append(daily, mlDailyMetrics{Day: start.AddDate(0, 0, i).Format(time.DateOnly), Values: values})
	}
	store := &fakeMLStore{daily: daily}
	pad := newStubPadMLRaw()
	pad.respond = func(string, map[string]any) (json.RawMessage, error) {
		return json.RawMessage(`{"points":[],"anomalies":[],"level_shift":null,"trend":"flat"}`), nil
	}
	_, mux := mlGatewayMux(pad, store, mlOwner)
	rec, body := serveML(t, mux, http.MethodGet, "/api/learning/ml/staff/anomalies?days=90", ``)
	if rec.Code != http.StatusOK || body["available"] != true {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	lengths := map[string]int{}
	firsts := map[string]string{}
	for _, call := range pad.calls {
		series := call.payload["series"].([]any)
		metric := call.payload["metric"].(string)
		lengths[metric] = len(series)
		firsts[metric] = series[0].(map[string]any)["date"].(string)
	}
	if _, scored := lengths["client_errors"]; scored {
		t.Fatalf("7 days of client errors were scored as a %d-day series", lengths["client_errors"])
	}
	if lengths["signups"] != days || lengths["feedback"] != 20 {
		t.Fatalf("series lengths = %v, want signups %d and feedback 20 (from its first non-zero day)", lengths, days)
	}
	if want := start.AddDate(0, 0, days-20).Format(time.DateOnly); firsts["feedback"] != want {
		t.Fatalf("feedback starts %s, want %s", firsts["feedback"], want)
	}
	unavailable, _ := body["unavailable"].([]any)
	if len(unavailable) != 1 {
		t.Fatalf("unavailable = %v", body["unavailable"])
	}
	if entry := unavailable[0].(map[string]any); entry["metric"] != "client_errors" || entry["reason"] != "not enough history" {
		t.Fatalf("unavailable = %v", entry)
	}
}

func TestMLAnomalyDaysAreBounded(t *testing.T) {
	for query, want := range map[string]int{"": 90, "?days=3": 14, "?days=9999": 365, "?days=x": 90} {
		store := &fakeMLStore{}
		_, mux := mlGatewayMux(newStubPadMLRaw(), store, mlOwner)
		serveML(t, mux, http.MethodGet, "/api/learning/ml/staff/anomalies"+query, ``)
		if got := int(store.dailyRange[1].Sub(store.dailyRange[0])/(24*time.Hour)) + 1; got != want {
			t.Errorf("%q: days = %d, want %d", query, got, want)
		}
	}
}

// The rows query must emit every ACCOUNT_FEATURES name in the order Scan reads,
// and both cohorts must keep the trainers' account exclusions.
func TestMLAccountFeaturesSQLEmitsEveryFeature(t *testing.T) {
	names := []string{
		"tenure_days", "days_since_last_active", "active_days_7", "active_days_30",
		"attempts_7", "attempts_30", "correct_rate_30", "distinct_problems_30",
		"submissions_30", "feedback_90", "is_yearly", "cancel_at_period_end",
	}
	last := 0
	for _, name := range names {
		at := strings.Index(mlAccountRowsSQL, "f."+name)
		if at < 0 || at < last {
			t.Fatalf("rows query: feature %s missing or out of scan order", name)
		}
		last = at
		if !strings.Contains(mlAccountFeaturesCoreSQL, "as "+name) {
			t.Fatalf("features query does not compute %s", name)
		}
	}
	for _, cohort := range []mlAccountCohort{mlCohortPaying, mlCohortRecentFree} {
		query, err := mlAccountFeaturesSQL(cohort)
		if err != nil {
			t.Fatal(err)
		}
		for _, required := range []string{"not p.is_test", "not p.is_anonymous", "pr2.admin_role", "limit $2"} {
			if !strings.Contains(query, required) {
				t.Fatalf("%s cohort lost %q", cohort, required)
			}
		}
	}
	if _, err := mlAccountFeaturesSQL("everyone"); err == nil {
		t.Fatal("unknown cohort accepted")
	}

	// The named-account query: same exclusions, the shared cohort rules, and
	// its features in the order MLNamedAccountFeatures scans them.
	last = strings.Index(mlNamedAccountFeaturesSQL, "as cohort")
	if last < 0 {
		t.Fatal("named query lacks the cohort column")
	}
	for _, name := range names {
		at := strings.Index(mlNamedAccountFeaturesSQL[last:], "f."+name)
		if at < 0 {
			t.Fatalf("named query: feature %s missing or out of scan order", name)
		}
		last += at
	}
	for _, required := range []string{
		"not p.is_test", "not p.is_anonymous", "pr2.admin_role", "any($2::uuid[])",
		"when " + mlPayingStateSQL + " then 'paying'",
		"when " + mlRecentFreeStateSQL + " then 'recent_free'",
	} {
		if !strings.Contains(mlNamedAccountFeaturesSQL, required) {
			t.Fatalf("named query lost %q", required)
		}
	}
}

func normalizeSQL(sql string) string {
	sql = regexp.MustCompile(`--[^\n]*`).ReplaceAllString(sql, "")
	return strings.Join(strings.Fields(sql), " ")
}

// TestMLAccountFeaturesSQLContract verifies the cohort and recency SQL
// invariants after the Python training sources were retired.
func TestMLAccountFeaturesSQLContract(t *testing.T) {
	core := normalizeSQL(mlAccountFeaturesCoreSQL)
	if !strings.Contains(core, "least( 365,") {
		t.Fatalf("mlAccountFeaturesCoreSQL lost 365-day last-active cap: %s", core)
	}
	paying, err := mlAccountFeaturesSQL(mlCohortPaying)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(paying, "f.subscription_state in ('active', 'trialing', 'past_due', 'unpaid')") {
		t.Fatalf("churn cohort lost paying subscription_state filter: %s", paying)
	}
	free, err := mlAccountFeaturesSQL(mlCohortRecentFree)
	if err != nil {
		t.Fatal(err)
	}
	freeNorm := normalizeSQL(free)
	for _, want := range []string{
		"f.subscription_state not in ('active', 'trialing', 'comp', 'past_due', 'unpaid')",
		"(f.days_since_last_active < 30 or f.tenure_days < 30)",
	} {
		if !strings.Contains(freeNorm, want) {
			t.Fatalf("upgrade cohort lacks %s", want)
		}
	}
	// The prefilter window is 30*24 hours, never calendar days: '30 days' is
	// 719 or 721 hours across a DST change in a non-UTC session.
	const window = "$1::timestamptz - interval '720 hours'"
	if strings.Count(mlRecentPopulationSQL, window) != 4 || strings.Contains(mlRecentPopulationSQL, " days'") {
		t.Fatalf("upgrade prefilter must use %q for every source:\n%s", window, mlRecentPopulationSQL)
	}
}

// TestMLDailyMetricsSQLContract verifies each daily anomaly metric series reads
// the expected table, UTC day clock column, and row filter.
func TestMLDailyMetricsSQLContract(t *testing.T) {
	aliasFree := func(sql string) string {
		sql = strings.ToLower(normalizeSQL(sql))
		return regexp.MustCompile(`\b[a-z]{1,2}\.`).ReplaceAllString(sql, "")
	}
	goSQL := map[string]string{}
	cte := regexp.MustCompile(`(?ms)^(\w+) as \(\n(.*?)^\)`)
	for _, m := range cte.FindAllStringSubmatch(mlDailyMetricsSQL, -1) {
		goSQL[m[1]] = aliasFree(m[2])
	}
	goCTE := map[string]string{"active_learners": "active"}

	for _, tc := range []struct {
		metric  string
		require []string
		forbid  []string
	}{
		{"signups", []string{
			"from public.profiles", "(registered_at at time zone 'utc')::date", "not is_anonymous and not is_test",
		}, []string{"created_at"}},
		{"attempts", []string{
			"from public.problem_attempts", "(created_at at time zone 'utc')::date", "kind <> 'learning_event'",
		}, nil},
		{"submissions", []string{
			"from public.problem_submissions", "(ingested_at at time zone 'utc')::date",
		}, []string{"created_at"}},
		{"active_learners", []string{
			"from public.learning_activity_days", "count(distinct profile_id)",
		}, []string{"problem_attempts", "problem_submissions"}},
		{"client_errors", []string{
			"from public.client_error_reports", "(received_at at time zone 'utc')::date",
		}, []string{"occurred_at"}},
		{"feedback", []string{
			"from crm_ops.tickets", "ticket_origin = 'product_feedback'", "(created_at at time zone 'utc')::date",
		}, nil},
	} {
		name := tc.metric
		if alias, ok := goCTE[name]; ok {
			name = alias
		}
		live, inGo := goSQL[name]
		if !inGo {
			t.Fatalf("%s: CTE %q missing from mlDailyMetricsSQL", tc.metric, name)
		}
		for _, fragment := range tc.require {
			if !strings.Contains(live, fragment) {
				t.Errorf("%s: mlDailyMetricsSQL lacks %q: %s", tc.metric, fragment, live)
			}
		}
		for _, fragment := range tc.forbid {
			if strings.Contains(live, fragment) {
				t.Errorf("%s: %q appears in a series definition (%q)", tc.metric, fragment, live)
			}
		}
	}
	if len(mlAnomalyMetrics) != 6 {
		t.Fatalf("expected 6 anomaly metrics, got %d", len(mlAnomalyMetrics))
	}
}

// Runs the gateway SQL against a migrated database when TEST_DATABASE_URL is
// set (the integration lane); skipped otherwise like the other repository tests.
func TestMLGatewayRepositoryQueries(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var paying, free string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ('ML gateway paying', false) returning id::text`).Scan(&paying); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ('ML gateway free', false) returning id::text`).Scan(&free); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = any($1::uuid[])`, []string{paying, free})
	}()
	now := time.Now().UTC()
	// Subscription state and the billing features come from the event logs,
	// exactly as churn/features.py reads them.
	if _, err := pool.Exec(ctx, `
insert into billing.subscription_events (profile_id, status, previous_status, plan_id, previous_plan, created_at)
values ($1::uuid, 'active', 'none', 'pro', 'free', $2)`, paying, now.Add(-10*24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.subscription_events (profile_id, status, previous_status, plan_id, previous_plan, save_offer, created_at)
values ($1::uuid, 'cancel_intent', 'active', 'pro', 'pro', '', $2)`, paying, now.Add(-24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.checkout_starts (profile_id, plan_id, "interval", created_at)
values ($1::uuid, 'pro', 'year', $2)`, paying, now.Add(-11*24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	for i, owner := range []string{paying, free, free} {
		if _, err := pool.Exec(ctx, `
insert into public.problem_attempts (id, profile_id, problem_id, kind, correct, created_at)
values (gen_random_uuid(), $1::uuid, $2, 'quiz', $3, $4)`, owner, fmt.Sprintf("ml-gw-%d", i), i%2 == 0, now.Add(-time.Duration(i+1)*time.Second)); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := pool.Exec(ctx, `
insert into public.learning_activity_days (profile_id, day, kind, first_at) values ($1::uuid, $2::date, 'run', $3)`,
		free, now.Format(time.DateOnly), now.Add(-time.Second)); err != nil {
		t.Fatal(err)
	}
	// Submissions: created_at is client-stamped (one backdated 40 days), while
	// ingested_at is the server's insert time.
	for _, sub := range []struct {
		problem, verdict string
		at               time.Time
	}{
		{"ml-gw-sub-old", "wrong_answer", now.AddDate(0, 0, -40)},
		{"ml-gw-sub-new", "accepted", now.Add(-2 * time.Second)},
	} {
		if _, err := pool.Exec(ctx, `
insert into public.problem_submissions (id, profile_id, problem_id, verdict, created_at)
values (gen_random_uuid(), $1::uuid, $2, $3, $4)`, free, sub.problem, sub.verdict, sub.at); err != nil {
			t.Fatal(err)
		}
	}

	repo := NewRepository(database.NewDB(pool))
	submissions, err := repo.MLRecentSubmissions(ctx, free, 10)
	if err != nil || len(submissions) != 2 {
		t.Fatalf("submissions = %+v err = %v", submissions, err)
	}
	if s := submissions[0]; s.ProblemID != "ml-gw-sub-old" || s.Correct || s.Kind != mlSubmissionAttemptKind || s.Tag != "untagged" {
		t.Fatalf("oldest submission = %+v", s)
	}
	if s := submissions[1]; s.ProblemID != "ml-gw-sub-new" || !s.Correct || s.CreatedAt < submissions[0].CreatedAt {
		t.Fatalf("newest submission = %+v", s)
	}
	attempts, err := repo.MLRecentAttempts(ctx, free, 10)
	if err != nil || len(attempts) != 2 || attempts[0].CreatedAt > attempts[1].CreatedAt || attempts[0].Tag != "untagged" {
		t.Fatalf("attempts = %+v err = %v", attempts, err)
	}
	stamps, err := repo.MLStudyTimestamps(ctx, free, 2)
	if err != nil || len(stamps) != 2 || stamps[0] > stamps[1] {
		t.Fatalf("study stamps = %v err = %v", stamps, err)
	}
	days, err := repo.MLActiveDays(ctx, free, now.AddDate(0, 0, -1))
	if err != nil || len(days) != 1 || days[0] != now.Format(time.DateOnly) {
		t.Fatalf("days = %v err = %v", days, err)
	}
	payingRows, err := repo.MLAccountFeatures(ctx, mlCohortPaying, now, mlAccountPool)
	if err != nil {
		t.Fatal(err)
	}
	var payingRow *mlAccountFeatures
	for i := range payingRows {
		if payingRows[i].ProfileID == free {
			t.Fatal("free account in the paying cohort")
		}
		if payingRows[i].ProfileID == paying {
			payingRow = &payingRows[i]
		}
	}
	if payingRow == nil || payingRow.IsYearly != 1 || payingRow.CancelAtPeriodEnd != 1 || payingRow.Attempts30 != 1 || payingRow.CorrectRate30 != 1 {
		t.Fatalf("paying row = %+v", payingRow)
	}
	freeRows, err := repo.MLAccountFeatures(ctx, mlCohortRecentFree, now, mlAccountPool)
	if err != nil {
		t.Fatal(err)
	}
	var freeRow *mlAccountFeatures
	for i := range freeRows {
		if freeRows[i].ProfileID == paying {
			t.Fatal("paying account in the free cohort")
		}
		if freeRows[i].ProfileID == free {
			freeRow = &freeRows[i]
		}
	}
	if freeRow == nil || freeRow.Attempts30 != 2 || freeRow.ActiveDays30 != 1 || freeRow.DistinctProblems30 != 2 ||
		freeRow.DaysSinceLastActive > 1 || freeRow.CorrectRate30 != 0.5 {
		t.Fatalf("free row = %+v", freeRow)
	}
	named, err := repo.MLNamedAccountFeatures(ctx, []string{paying, free}, now)
	if err != nil || len(named) != 2 {
		t.Fatalf("named rows = %+v err = %v", named, err)
	}
	for _, row := range named {
		want := map[string]mlAccountCohort{paying: mlCohortPaying, free: mlCohortRecentFree}[row.ProfileID]
		if row.Cohort != want {
			t.Fatalf("named %s cohort = %q, want %q", row.ProfileID, row.Cohort, want)
		}
		if row.ProfileID == paying && (row.IsYearly != 1 || row.CancelAtPeriodEnd != 1) {
			t.Fatalf("named paying row = %+v", row)
		}
	}
	daily, err := repo.MLDailyMetrics(ctx, now.AddDate(0, 0, -13), now)
	if err != nil || len(daily) != 14 || daily[13].Day != now.Format(time.DateOnly) {
		t.Fatalf("daily = %d rows err = %v", len(daily), err)
	}
	if daily[13].Values["attempts"] < 1 || daily[13].Values["active_learners"] < 1 {
		t.Fatalf("today = %+v", daily[13])
	}
	// Both submissions count on the day the server ingested them, the backdated
	// one included (bucketed by ingested_at, not the client's created_at).
	if daily[13].Values["submissions"] < 2 {
		t.Fatalf("today's submissions = %v, want both ingested today", daily[13].Values["submissions"])
	}
}

func TestMLPopulationSQLFiltersStaffBeforeLimit(t *testing.T) {
	for name, sqlText := range map[string]string{
		"paying": mlPayingPopulationSQL,
		"recent": mlRecentPopulationSQL,
	} {
		limitIdx := strings.Index(sqlText, "limit ")
		staffIdx := strings.Index(sqlText, "not p.is_admin")
		if limitIdx < 0 || staffIdx < 0 || staffIdx > limitIdx {
			t.Fatalf("%s population SQL must exclude staff before LIMIT: staffIdx=%d limitIdx=%d", name, staffIdx, limitIdx)
		}
	}
}
