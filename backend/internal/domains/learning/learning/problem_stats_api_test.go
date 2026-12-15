package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type statsTestStore struct {
	*submissionTestStore
	mu           sync.Mutex
	rows         map[string]ProblemStatsRow
	askedFor     []string
	askedLang    string
	refreshCalls int
}

func newStatsTestStore() *statsTestStore {
	return &statsTestStore{
		submissionTestStore: &submissionTestStore{},
		rows:                map[string]ProblemStatsRow{},
	}
}

func (s *statsTestStore) ProblemStats(
	_ context.Context, problemIDs []string, language string,
) ([]ProblemStatsRow, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.askedFor = append([]string(nil), problemIDs...)
	s.askedLang = language
	out := make([]ProblemStatsRow, 0, len(problemIDs))
	for _, id := range problemIDs {
		if row, ok := s.rows[id+"|"+language]; ok {
			out = append(out, row)
		}
	}
	return out, nil
}

func (s *statsTestStore) RefreshProblemStats(context.Context) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.refreshCalls++
	return 0, nil
}

func (s *statsTestStore) refreshes() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.refreshCalls
}

func newStatsMux(store Store, p *identitykit.Profile) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: p})
	handler.SetProblemGate(openProblemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func getStats(t *testing.T, handler http.Handler, target string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
	return rec
}

// ladderOf builds the quantile ladder the way percentile_disc does in SQL:
// runtimeLadderPoints entries, index i being the i-th percentile of a sorted
// sample. Keeping the shape honest here is what makes the pure percentile tests
// mean anything about the real column.
func ladderOf(sorted []int) []int {
	out := make([]int, runtimeLadderPoints)
	n := len(sorted)
	for i := range out {
		idx := (i*n + 99) / 100
		if idx > 0 {
			idx--
		}
		if idx >= n {
			idx = n - 1
		}
		out[i] = sorted[idx]
	}
	return out
}

// evenLadder is 101 strictly increasing points, so ladder[i] == 100+i and a
// percentile is trivial to reason about by hand.
func evenLadder() []int {
	out := make([]int, runtimeLadderPoints)
	for i := range out {
		out[i] = 100 + i
	}
	return out
}

/* ------------------------------------------------- the percentile math */

func TestRuntimeBeatsPctReadsTheLadder(t *testing.T) {
	ladder := evenLadder()
	for _, tc := range []struct {
		name      string
		runtimeMs int
		want      int
	}{
		{"faster than every sample beats them all", 1, 100},
		{"the fastest sample still beats everything above it", 100, 100},
		{"the median beats half", 150, 50},
		{"a slow run beats a fifth", 180, 20},
		{"the slowest sample beats nothing", 200, 0},
		{"slower than the slowest sample beats nothing", 9000, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := runtimeBeatsPct(ladder, tc.runtimeMs); got != tc.want {
				t.Fatalf("beats=%d want %d", got, tc.want)
			}
		})
	}
}

func TestRuntimeBeatsPctHandlesADegenerateLadder(t *testing.T) {
	// Every accepted submission ran in the same number of milliseconds. The
	// answer must not claim to separate them.
	flat := ladderOf([]int{40, 40, 40, 40})
	if got := runtimeBeatsPct(flat, 40); got != 0 {
		t.Fatalf("beats=%d want 0 — a flat distribution separates nobody", got)
	}
	if got := runtimeBeatsPct(nil, 40); got != 0 {
		t.Fatalf("beats=%d want 0 for an empty ladder", got)
	}
}

func TestLadderResolutionIsReportedNotHidden(t *testing.T) {
	if got := ladderResolutionPct(evenLadder()); got != 1 {
		t.Fatalf("resolution=%d want 1 point per ladder step", got)
	}
	if got := ladderResolutionPct(nil); got != 100 {
		t.Fatalf("resolution=%d want the widest possible claim with no ladder", got)
	}
}

func TestBuildRuntimePercentileWithholdsWithAReason(t *testing.T) {
	full := &ProblemStatsRow{
		ProblemID: "two-sum", Language: "go", DistinctSolvers: 180,
		RuntimeSamples: 400, RuntimeLadderMs: evenLadder(),
		ComputedAt: time.Now().UTC(),
	}
	thin := &ProblemStatsRow{
		ProblemID: "two-sum", Language: "go", DistinctSolvers: 180,
		RuntimeSamples: minRuntimeSample - 1, RuntimeLadderMs: evenLadder(),
	}
	// Enough runs, but they are all one learner's: a ladder nobody else is on
	// cannot be reported as what the community did.
	lonely := &ProblemStatsRow{
		ProblemID: "two-sum", Language: "go", DistinctSolvers: 1,
		RuntimeSamples: 400, RuntimeLadderMs: evenLadder(),
	}
	runtime := 150
	for _, tc := range []struct {
		name       string
		runtimeMs  *int
		accepted   bool
		row        *ProblemStatsRow
		wantReason string
		wantBeats  *int
	}{
		{"a wrong answer is not ranked", &runtime, false, full, statsReasonNotAccepted, nil},
		{"no runtime, no percentile", nil, true, full, statsReasonNoRuntime, nil},
		{"no aggregate yet", &runtime, true, nil, statsReasonNoStats, nil},
		{"too few samples to mean anything", &runtime, true, thin, statsReasonSampleTooSmall, nil},
		{"one learner is not a distribution", &runtime, true, lonely, statsReasonSampleTooSmall, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			out := buildRuntimePercentile("two-sum", "go", tc.runtimeMs, tc.accepted, tc.row)
			if out.Reason != tc.wantReason {
				t.Fatalf("reason=%q want %q", out.Reason, tc.wantReason)
			}
			if out.BeatsPct != nil {
				t.Fatalf("beatsPct=%d — a withheld percentile must send no number",
					*out.BeatsPct)
			}
		})
	}

	ok := buildRuntimePercentile("two-sum", "go", &runtime, true, full)
	if ok.Reason != "" || ok.BeatsPct == nil {
		t.Fatalf("out=%+v want a percentile with no reason", ok)
	}
	if *ok.BeatsPct != 50 {
		t.Fatalf("beatsPct=%d want 50", *ok.BeatsPct)
	}
	if ok.ResolutionPct != 1 {
		t.Fatalf("resolutionPct=%d want the ladder's granularity on the wire",
			ok.ResolutionPct)
	}
}

/* ------------------------------------------------- the small-sample rule */

func TestPresentStatsSuppressesEverythingBelowTheFloor(t *testing.T) {
	thin := &ProblemStatsRow{
		ProblemID: "obscure", Attempts: 19, Accepted: 19,
		DistinctAttempters: minStatsSample - 1, DistinctSolvers: 3,
		ComputedAt: time.Now().UTC(),
	}
	out := presentStats("obscure", "", thin)
	if !out.SampleTooSmall {
		t.Fatal("sampleTooSmall must be true below the floor")
	}
	// Structural suppression: there is no number to render, not a number the
	// client is trusted to hide.
	if out.AcceptanceRate != nil || out.Attempts != nil || out.Accepted != nil ||
		out.DistinctAttempters != nil || out.DistinctSolvers != nil {
		t.Fatalf("out=%+v want no numbers at all below the floor", out)
	}
	if out.MinSample != minStatsSample {
		t.Fatalf("minSample=%d want the threshold on the wire", out.MinSample)
	}
}

func TestPresentStatsReportsTheRateOnceTheSampleIsBigEnough(t *testing.T) {
	row := &ProblemStatsRow{
		ProblemID: "two-sum", Attempts: 400, Accepted: 260,
		DistinctAttempters: 120, DistinctSolvers: 0,
		ComputedAt: time.Now().UTC(),
	}
	out := presentStats("two-sum", "", row)
	if out.SampleTooSmall {
		t.Fatal("a 120-learner sample is not too small")
	}
	if out.AcceptanceRate == nil || *out.AcceptanceRate < 0.649 || *out.AcceptanceRate > 0.651 {
		t.Fatalf("acceptanceRate=%v want ~0.65", out.AcceptanceRate)
	}
	// A real zero must survive: "nobody has solved it" is a signal, and dropping
	// it would read as "unknown".
	if out.DistinctSolvers == nil || *out.DistinctSolvers != 0 {
		t.Fatalf("distinctSolvers=%v want an explicit 0", out.DistinctSolvers)
	}
}

/* ------------------------------------------------- the routes */

func TestProblemStatsReadIsPublic(t *testing.T) {
	store := newStatsTestStore()
	store.rows["two-sum|"] = ProblemStatsRow{
		ProblemID: "two-sum", Attempts: 400, Accepted: 260,
		DistinctAttempters: 120, DistinctSolvers: 90, ComputedAt: time.Now().UTC(),
	}
	// An anonymous visitor comparing problems is exactly who this is for.
	mux := newStatsMux(store, &identitykit.Profile{ID: "guest", IsAnonymous: true})

	rec := getStats(t, mux, "/api/learning/problem-stats?problemIds=two-sum,unseen-problem")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Stats []ProblemStatsDTO `json:"stats"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	// One entry per requested id, in order: a problem with no rows answers
	// "sample too small" rather than going missing.
	if len(out.Stats) != 2 {
		t.Fatalf("stats=%d want one entry per requested problem", len(out.Stats))
	}
	if out.Stats[0].ProblemID != "two-sum" || out.Stats[0].SampleTooSmall {
		t.Fatalf("stats[0]=%+v want the populated problem first", out.Stats[0])
	}
	if out.Stats[1].ProblemID != "unseen-problem" || !out.Stats[1].SampleTooSmall {
		t.Fatalf("stats[1]=%+v want an explicit too-small answer", out.Stats[1])
	}
}

func TestProblemStatsRequiresAProblemAndCapsTheBatch(t *testing.T) {
	store := newStatsTestStore()
	mux := newStatsMux(store, signedInLearner())

	if rec := getStats(t, mux, "/api/learning/problem-stats"); rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 with no problemId", rec.Code)
	}

	target := "/api/learning/problem-stats?problemIds="
	for i := 0; i < maxStatsProblemIDs*2; i++ {
		if i > 0 {
			target += ","
		}
		target += "p" + string(rune('a'+i%26)) + string(rune('a'+i/26))
	}
	if rec := getStats(t, mux, target); rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if got := len(store.askedFor); got != maxStatsProblemIDs {
		t.Fatalf("asked for %d problems want the batch capped at %d",
			got, maxStatsProblemIDs)
	}
}

func TestRuntimePercentileRouteAnswersForANamedRuntime(t *testing.T) {
	store := newStatsTestStore()
	store.rows["two-sum|go"] = ProblemStatsRow{
		ProblemID: "two-sum", Language: "go", DistinctSolvers: 180,
		RuntimeSamples: 400, RuntimeLadderMs: evenLadder(),
		ComputedAt: time.Now().UTC(),
	}
	mux := newStatsMux(store, &identitykit.Profile{ID: "guest", IsAnonymous: true})

	rec := getStats(t, mux,
		"/api/learning/problem-stats/percentile?problemId=two-sum&language=GO&runtimeMs=180")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var out RuntimePercentileDTO
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if out.BeatsPct == nil || *out.BeatsPct != 20 {
		t.Fatalf("beatsPct=%v want 20", out.BeatsPct)
	}
	if store.askedLang != "go" {
		t.Fatalf("language=%q want it normalized before the lookup", store.askedLang)
	}

	if rec := getStats(t, mux,
		"/api/learning/problem-stats/percentile?problemId=two-sum&language=go&runtimeMs=nope",
	); rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 for a non-numeric runtime", rec.Code)
	}
}

func TestRuntimePercentileRefusesToRankAcrossLanguages(t *testing.T) {
	// The language='' row is a rollup over every language's runtimes. Ranking a
	// run against it would answer with a number that is mostly about a slower
	// language, so the route asks rather than guesses.
	store := newStatsTestStore()
	store.rows["two-sum|"] = ProblemStatsRow{
		ProblemID: "two-sum", DistinctSolvers: 900,
		RuntimeSamples: 4000, RuntimeLadderMs: evenLadder(),
		ComputedAt: time.Now().UTC(),
	}
	mux := newStatsMux(store, signedInLearner())

	rec := getStats(t, mux,
		"/api/learning/problem-stats/percentile?problemId=two-sum&runtimeMs=110")

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "beatsPct") {
		t.Fatalf("body=%s — a cross-language ranking must not be answered at all",
			rec.Body.String())
	}
}

func TestSubmissionPercentileUsesTheStoredVerdictAndRuntime(t *testing.T) {
	store := newStatsTestStore()
	store.rows["two-sum|go"] = ProblemStatsRow{
		ProblemID: "two-sum", Language: "go", DistinctSolvers: 180,
		RuntimeSamples: 400, RuntimeLadderMs: evenLadder(),
		ComputedAt: time.Now().UTC(),
	}
	runtime := 150
	store.submissionTestStore.rows = []SubmissionDTO{
		{ID: "accepted-run", ProblemID: "two-sum", Language: "go",
			Verdict: "accepted", RuntimeMs: &runtime},
		{ID: "failed-run", ProblemID: "two-sum", Language: "go",
			Verdict: "wrong_answer", RuntimeMs: &runtime},
	}
	mux := newStatsMux(store, signedInLearner())

	rec := getStats(t, mux, "/api/learning/submissions/accepted-run/percentile")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var out RuntimePercentileDTO
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if out.BeatsPct == nil || *out.BeatsPct != 50 {
		t.Fatalf("beatsPct=%v want 50", out.BeatsPct)
	}

	// A failing run is not ranked against the accepted distribution.
	out = RuntimePercentileDTO{}
	rec = getStats(t, mux, "/api/learning/submissions/failed-run/percentile")
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if out.Reason != statsReasonNotAccepted || out.BeatsPct != nil {
		t.Fatalf("out=%+v want a not_accepted refusal", out)
	}

	// Somebody else's submission is indistinguishable from a missing one.
	if rec := getStats(t, mux, "/api/learning/submissions/not-mine/percentile"); rec.Code != http.StatusNotFound {
		t.Fatalf("status=%d want 404", rec.Code)
	}
}

func TestSubmissionPercentileRequiresASignedInLearner(t *testing.T) {
	mux := newStatsMux(newStatsTestStore(), &identitykit.Profile{ID: "g", IsAnonymous: true})
	rec := getStats(t, mux, "/api/learning/submissions/anything/percentile")
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d want 401", rec.Code)
	}
}

func TestProblemStatsRoutesDegradeWithoutAStore(t *testing.T) {
	mux := newStatsMux(struct{ Store }{}, signedInLearner())
	rec := getStats(t, mux, "/api/learning/problem-stats?problemId=two-sum")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d want 503", rec.Code)
	}
}

/* ------------------------------------------------- the refresh throttle */

func TestPublicReadsDoNotTriggerAggregateRefresh(t *testing.T) {
	store := newStatsTestStore()
	mux := newStatsMux(store, signedInLearner())

	for i := 0; i < 20; i++ {
		getStats(t, mux, "/api/learning/problem-stats?problemId=two-sum")
	}
	// Public/stats reads used to nudge RefreshProblemStats; that was a DB
	// amplification vector. Refresh belongs to StartProblemStatsWorker only.
	time.Sleep(50 * time.Millisecond)
	if got := store.refreshes(); got != 0 {
		t.Fatalf("refreshes=%d want 0 — public reads must not start aggregates", got)
	}
}

func TestProblemStatsRefusesAnOverlongLanguageInsteadOfServingTheRollup(t *testing.T) {
	store := newStatsTestStore()
	store.askedLang = "untouched"
	mux := newStatsMux(store, nil)
	rec := getStats(t, mux, "/api/learning/problem-stats?problemId=two-sum&language="+
		strings.Repeat("x", maxSubmissionLanguage+1))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s; an unreadable language must not be answered with the all-language rollup",
			rec.Code, rec.Body.String())
	}
	if store.askedLang != "untouched" {
		t.Fatalf("store was asked for language %q", store.askedLang)
	}
}

// Query values arrive percent-decoded and may be invalid UTF-8, which Postgres
// refuses as text: the public read must answer 400, never reach the store.
func TestProblemStatsRefusesInvalidUTF8QueryValues(t *testing.T) {
	store := newStatsTestStore()
	store.askedLang = "untouched"
	mux := newStatsMux(store, nil)
	for _, target := range []string{
		"/api/learning/problem-stats?problemIds=%FF",
		"/api/learning/problem-stats?problemId=two-sum&language=%FF",
		"/api/learning/problem-stats/percentile?problemId=%FF&language=go&runtimeMs=5",
	} {
		if rec := getStats(t, mux, target); rec.Code != http.StatusBadRequest {
			t.Errorf("%s status=%d want 400 body=%s", target, rec.Code, rec.Body.String())
		}
	}
	if len(store.askedFor) != 0 || store.askedLang != "untouched" {
		t.Fatalf("store was asked for %v / %q", store.askedFor, store.askedLang)
	}
}
